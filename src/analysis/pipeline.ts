import type { AnalyzeProgress, PhotoRecord } from '../types';
import type { WorkerRequest, WorkerResponse } from './analysis.worker';
import { ANALYSIS_MAX_SIDE, THUMB_MAX_SIDE, THUMB_QUALITY } from './constants';
import { analyzeFaces, getFaceLandmarker } from './faces';
import { phashFromGray32 } from './phash';
import { compositeScore, exposureScore, sharpnessScore, toGrayscale } from './quality';

/** yield กลับให้ UI ทุกๆ กี่รูป (เฉพาะเส้นทาง fallback แบบทีละใบ) */
const YIELD_EVERY = 2;

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|tiff?)$/i;

/** กรองเฉพาะไฟล์รูป (จากการเลือกโฟลเดอร์ mime type อาจว่าง เลยเช็คนามสกุลด้วย) */
export function filterImageFiles(files: File[]): File[] {
  return files.filter((f) => f.type.startsWith('image/') || IMAGE_EXT.test(f.name));
}

function nextTick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function decodeImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file);
  } catch {
    // fallback สำหรับเบราว์เซอร์/ไฟล์ที่ createImageBitmap ไม่รองรับ (เช่น Safari เก่า)
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function sourceSize(src: ImageBitmap | HTMLImageElement): { w: number; h: number } {
  return src instanceof HTMLImageElement
    ? { w: src.naturalWidth, h: src.naturalHeight }
    : { w: src.width, h: src.height };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas 2d context ไม่พร้อมใช้งาน');
  return [canvas, ctx];
}

function drawScaled(
  src: ImageBitmap | HTMLImageElement,
  maxSide: number,
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const { w, h } = sourceSize(src);
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const dw = Math.max(1, Math.round(w * scale));
  const dh = Math.max(1, Math.round(h * scale));
  const [canvas, ctx] = makeCanvas(dw, dh);
  ctx.drawImage(src, 0, 0, dw, dh);
  return [canvas, ctx];
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('toBlob ล้มเหลว'))),
      'image/jpeg',
      THUMB_QUALITY,
    );
  });
}

/** เส้นทาง fallback: วิเคราะห์ครบทุกขั้นบน main thread (เบราว์เซอร์ที่ไม่มี OffscreenCanvas) */
async function analyzeOne(file: File, id: number): Promise<PhotoRecord> {
  const src = await decodeImage(file);
  try {
    const { w, h } = sourceSize(src);

    const [analysisCanvas, analysisCtx] = drawScaled(src, ANALYSIS_MAX_SIDE);
    const imageData = analysisCtx.getImageData(0, 0, analysisCanvas.width, analysisCanvas.height);
    const gray = toGrayscale(imageData);

    const sharpness = sharpnessScore(gray, analysisCanvas.width, analysisCanvas.height);
    const exposure = exposureScore(gray);

    const [, hashCtx] = makeCanvas(32, 32);
    hashCtx.drawImage(analysisCanvas, 0, 0, 32, 32);
    const hash = phashFromGray32(toGrayscale(hashCtx.getImageData(0, 0, 32, 32)));

    const face = await analyzeFaces(analysisCanvas);
    const [thumbCanvas] = drawScaled(src, THUMB_MAX_SIDE);
    const thumbUrl = URL.createObjectURL(await canvasToBlob(thumbCanvas));

    return buildRecord(file, id, w, h, sharpness, exposure, hash, face, thumbUrl);
  } finally {
    if ('close' in src) src.close();
  }
}

function buildRecord(
  file: File,
  id: number,
  width: number,
  height: number,
  sharpness: number,
  exposure: number,
  hash: bigint,
  face: PhotoRecord['face'],
  thumbUrl: string,
): PhotoRecord {
  const hasFaces = face.analyzed && face.count > 0;
  return {
    id,
    file,
    name: file.name,
    frame: '', // ใส่ทีหลังตอนรู้จำนวนรวม
    thumbUrl,
    width,
    height,
    sharpness,
    exposure,
    face,
    composite: compositeScore(sharpness, exposure, face.score, hasFaces),
    hash,
    groupId: -1,
    groupSize: 1,
    isBest: true,
  };
}

export interface AnalyzeResult {
  photos: PhotoRecord[];
  /** จำนวนไฟล์ที่อ่าน/ถอดรหัสไม่ได้ (เช่น HEIC บนเบราว์เซอร์ที่ไม่รองรับ) */
  skipped: number;
}

/** จำนวน worker: เว้น core ไว้ให้ UI + ตรวจใบหน้า 1 core, สูงสุด 4 */
function workerCount(): number {
  const cores = navigator.hardwareConcurrency || 4;
  return Math.min(4, Math.max(1, cores - 1));
}

function supportsParallel(): boolean {
  return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined';
}

/**
 * วิเคราะห์รูปทั้งหมด — เส้นทางหลักใช้ worker pool ถอดรหัส/ย่อ/คำนวณ
 * คมชัด+แสง+pHash ขนานกันหลาย core ส่วนตรวจใบหน้าต่อคิวทีละใบบน
 * main thread (landmarker ตัวเดียว) จึงยังไม่บล็อก UI และเร็วขึ้นหลายเท่า
 */
export async function analyzeAll(
  files: File[],
  onProgress: (p: AnalyzeProgress) => void,
): Promise<AnalyzeResult> {
  const total = files.length;
  onProgress({ done: 0, total, note: 'กำลังโหลดโมเดลวิเคราะห์ใบหน้า…' });
  // อุ่นโมเดลก่อนเริ่ม เพื่อให้เวลาที่เหลือเป็นของการวิเคราะห์ล้วนๆ
  await getFaceLandmarker();

  // เก็บผลตามลำดับไฟล์เดิม (งานขนานเสร็จไม่เรียงกัน)
  const slots: (PhotoRecord | null)[] = new Array(total).fill(null);
  let done = 0;
  let skipped = 0;
  const report = (name: string) => onProgress({ done, total, note: name });

  if (supportsParallel()) {
    await analyzeParallel(files, slots, (name, failed) => {
      done++;
      if (failed) skipped++;
      report(name);
    });
  } else {
    for (let i = 0; i < total; i++) {
      report(files[i].name);
      try {
        slots[i] = await analyzeOne(files[i], i);
      } catch (err) {
        console.warn(`Keeper: ข้ามไฟล์ ${files[i].name}`, err);
        skipped++;
      }
      done++;
      if (i % YIELD_EVERY === 0) await nextTick();
    }
  }

  onProgress({ done: total, total, note: 'กำลังจัดกลุ่มรูปคล้ายกัน…' });
  await nextTick();

  const photos = slots.filter((p): p is PhotoRecord => p !== null);
  // ใส่เลขเฟรมแบบฟิล์มตามลำดับไฟล์
  const pad = Math.max(3, String(photos.length).length);
  photos.forEach((p, idx) => {
    p.frame = String(idx + 1).padStart(pad, '0');
  });

  return { photos, skipped };
}

/** ส่งงานให้ worker หนึ่งตัวแล้วรอผล (แต่ละ worker ทำทีละงาน) */
function runInWorker(worker: Worker, req: WorkerRequest): Promise<WorkerResponse> {
  return new Promise((resolve) => {
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => resolve(e.data);
    worker.postMessage(req);
  });
}

async function analyzeParallel(
  files: File[],
  slots: (PhotoRecord | null)[],
  onDone: (name: string, failed: boolean) => void,
): Promise<void> {
  // ตรวจใบหน้าต้องต่อคิว: landmarker WASM มี instance เดียว
  let faceChain: Promise<unknown> = Promise.resolve();
  const enqueueFace = (bitmap: ImageBitmap) => {
    const run = faceChain.then(async () => {
      try {
        return await analyzeFaces(bitmap);
      } finally {
        bitmap.close();
      }
    });
    faceChain = run.catch(() => undefined);
    return run;
  };

  let next = 0;
  const lane = async (worker: Worker) => {
    for (;;) {
      const i = next++;
      if (i >= files.length) return;
      const file = files[i];
      let failed = false;
      try {
        const res = await runInWorker(worker, { id: i, file });
        if (res.ok) {
          const face = await enqueueFace(res.bitmap);
          const thumbUrl = URL.createObjectURL(res.thumb);
          slots[i] = buildRecord(
            file, i, res.width, res.height,
            res.sharpness, res.exposure, res.hash, face, thumbUrl,
          );
        } else {
          // worker ถอดรหัสไม่ได้ (เช่น HEIC) — ลองเส้นทาง <img> บน main thread
          slots[i] = await analyzeOne(file, i);
        }
      } catch (err) {
        console.warn(`Keeper: ข้ามไฟล์ ${file.name}`, err);
        failed = true;
      }
      onDone(file.name, failed);
    }
  };

  const workers = Array.from(
    { length: Math.min(workerCount(), Math.max(1, files.length)) },
    () => new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' }),
  );
  try {
    await Promise.all(workers.map(lane));
  } finally {
    workers.forEach((w) => w.terminate());
  }
}
