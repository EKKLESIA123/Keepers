/**
 * Worker วิเคราะห์รูปหนึ่งใบ: ถอดรหัส → ย่อ → คมชัด/แสง/pHash → thumbnail
 * ส่ง ImageBitmap ขนาดวิเคราะห์กลับไปให้ main thread ใช้ตรวจใบหน้าต่อ
 * (MediaPipe landmarker มีตัวเดียว เลยต้องตรวจหน้าบน main thread)
 */
import { ANALYSIS_MAX_SIDE, THUMB_MAX_SIDE, THUMB_QUALITY } from './constants';
import { phashFromGray32 } from './phash';
import { exposureScore, sharpnessScore, toGrayscale } from './quality';

export interface WorkerRequest {
  id: number;
  file: File;
}

export type WorkerResponse =
  | {
      id: number;
      ok: true;
      width: number;
      height: number;
      sharpness: number;
      exposure: number;
      hash: bigint;
      thumb: Blob;
      bitmap: ImageBitmap;
    }
  | { id: number; ok: false; error: string };

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(msg: WorkerResponse, transfer?: Transferable[]): void;
};

function drawScaled(src: ImageBitmap, maxSide: number): OffscreenCanvas {
  const scale = Math.min(1, maxSide / Math.max(src.width, src.height));
  const w = Math.max(1, Math.round(src.width * scale));
  const h = Math.max(1, Math.round(src.height * scale));
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(src, 0, 0, w, h);
  return canvas;
}

scope.onmessage = async (e) => {
  const { id, file } = e.data;
  try {
    const bmp = await createImageBitmap(file);
    const width = bmp.width;
    const height = bmp.height;

    const analysis = drawScaled(bmp, ANALYSIS_MAX_SIDE);
    const actx = analysis.getContext('2d', { willReadFrequently: true })!;
    const gray = toGrayscale(actx.getImageData(0, 0, analysis.width, analysis.height));
    const sharpness = sharpnessScore(gray, analysis.width, analysis.height);
    const exposure = exposureScore(gray);

    const hashCanvas = new OffscreenCanvas(32, 32);
    const hctx = hashCanvas.getContext('2d', { willReadFrequently: true })!;
    hctx.drawImage(analysis, 0, 0, 32, 32);
    const hash = phashFromGray32(toGrayscale(hctx.getImageData(0, 0, 32, 32)));

    const thumb = await drawScaled(bmp, THUMB_MAX_SIDE).convertToBlob({
      type: 'image/jpeg',
      quality: THUMB_QUALITY,
    });
    bmp.close();

    // โอน backing ของ canvas วิเคราะห์เป็น ImageBitmap ส่งกลับแบบ zero-copy
    const bitmap = analysis.transferToImageBitmap();
    scope.postMessage(
      { id, ok: true, width, height, sharpness, exposure, hash, thumb, bitmap },
      [bitmap],
    );
  } catch (err) {
    scope.postMessage({ id, ok: false, error: String(err) });
  }
};
