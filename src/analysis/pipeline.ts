import type { AnalyzeProgress, PhotoRecord } from '../types';
import { analyzeFaces, getFaceLandmarker } from './faces';
import { phashFromGray32 } from './phash';
import { compositeScore, exposureScore, sharpnessScore, toGrayscale } from './quality';

/** ขนาดภาพย่อสำหรับวิเคราะห์ (คมชัด/แสง/ใบหน้า) */
const ANALYSIS_MAX_SIDE = 640;
/** ขนาด thumbnail สำหรับแสดงในกริด */
const THUMB_MAX_SIDE = 360;
/** yield กลับให้ UI ทุกๆ กี่รูป */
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
      0.78,
    );
  });
}

async function analyzeOne(file: File, id: number): Promise<PhotoRecord> {
  const src = await decodeImage(file);
  try {
    const { w, h } = sourceSize(src);

    // ภาพย่อสำหรับวิเคราะห์ทุกอย่าง
    const [analysisCanvas, analysisCtx] = drawScaled(src, ANALYSIS_MAX_SIDE);
    const imageData = analysisCtx.getImageData(0, 0, analysisCanvas.width, analysisCanvas.height);
    const gray = toGrayscale(imageData);

    const sharpness = sharpnessScore(gray, analysisCanvas.width, analysisCanvas.height);
    const exposure = exposureScore(gray);

    // pHash จากภาพ 32x32
    const [, hashCtx] = makeCanvas(32, 32);
    hashCtx.drawImage(analysisCanvas, 0, 0, 32, 32);
    const hashGray = toGrayscale(hashCtx.getImageData(0, 0, 32, 32));
    const hash = phashFromGray32(hashGray);

    const face = await analyzeFaces(analysisCanvas);
    const hasFaces = face.analyzed && face.count > 0;
    const composite = compositeScore(sharpness, exposure, face.score, hasFaces);

    const [thumbCanvas] = drawScaled(src, THUMB_MAX_SIDE);
    const thumbUrl = URL.createObjectURL(await canvasToBlob(thumbCanvas));

    return {
      id,
      file,
      name: file.name,
      frame: '', // ใส่ทีหลังตอนรู้จำนวนรวม
      thumbUrl,
      width: w,
      height: h,
      sharpness,
      exposure,
      face,
      composite,
      hash,
      groupId: -1,
      groupSize: 1,
      isBest: true,
    };
  } finally {
    if ('close' in src) src.close();
  }
}

export interface AnalyzeResult {
  photos: PhotoRecord[];
  /** จำนวนไฟล์ที่อ่าน/ถอดรหัสไม่ได้ (เช่น HEIC บนเบราว์เซอร์ที่ไม่รองรับ) */
  skipped: number;
}

/**
 * วิเคราะห์รูปทั้งหมดทีละใบแบบ chunk — yield คืน event loop เป็นระยะ
 * เพื่อให้ progress bar อัปเดตและ UI ไม่ค้าง แม้รูปเป็นพันใบ
 */
export async function analyzeAll(
  files: File[],
  onProgress: (p: AnalyzeProgress) => void,
): Promise<AnalyzeResult> {
  const total = files.length;
  onProgress({ done: 0, total, note: 'กำลังโหลดโมเดลวิเคราะห์ใบหน้า…' });
  // อุ่นโมเดลก่อนเริ่ม เพื่อให้เวลาที่เหลือเป็นของการวิเคราะห์ล้วนๆ
  await getFaceLandmarker();

  const photos: PhotoRecord[] = [];
  let skipped = 0;
  for (let i = 0; i < total; i++) {
    const file = files[i];
    onProgress({ done: i, total, note: file.name });
    try {
      photos.push(await analyzeOne(file, i));
    } catch (err) {
      console.warn(`Keeper: ข้ามไฟล์ ${file.name}`, err);
      skipped++;
    }
    if (i % YIELD_EVERY === 0) await nextTick();
  }
  onProgress({ done: total, total, note: 'กำลังจัดกลุ่มรูปคล้ายกัน…' });
  await nextTick();

  // ใส่เลขเฟรมแบบฟิล์มตามลำดับไฟล์
  const pad = Math.max(3, String(photos.length).length);
  photos.forEach((p, idx) => {
    p.frame = String(idx + 1).padStart(pad, '0');
  });

  return { photos, skipped };
}
