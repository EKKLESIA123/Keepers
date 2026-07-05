import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import type { FaceAnalysis } from '../types';
import { clamp01 } from './quality';

// ต้องตรงกับเวอร์ชันใน package.json เพื่อให้ WASM กับ JS เข้ากัน
const TASKS_VISION_VERSION = '0.10.14';
const WASM_CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VISION_VERSION}/wasm`;
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// เกณฑ์ตัดสินจาก blendshape score (0-1)
const BLINK_THRESHOLD = 0.45; // eyeBlink เกินนี้ = ตาข้างนั้นหลับ
const SMILE_THRESHOLD = 0.25; // mouthSmile เฉลี่ยเกินนี้ = ยิ้ม

let landmarkerPromise: Promise<FaceLandmarker | null> | null = null;

/**
 * โหลด MediaPipe Face Landmarker แบบ lazy (WASM + โมเดลจาก CDN)
 * ลอง GPU ก่อน ถ้าไม่ได้ตกลง CPU / ถ้าโหลดไม่ได้เลยคืน null
 * (แอปยังทำงานต่อได้ แค่ไม่มีคะแนนหมวดใบหน้า)
 */
export function getFaceLandmarker(): Promise<FaceLandmarker | null> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      try {
        const vision = await import('@mediapipe/tasks-vision');
        const fileset = await vision.FilesetResolver.forVisionTasks(WASM_CDN);
        const options = (delegate: 'GPU' | 'CPU') => ({
          baseOptions: { modelAssetPath: MODEL_URL, delegate },
          runningMode: 'IMAGE' as const,
          numFaces: 12,
          outputFaceBlendshapes: true,
        });
        try {
          return await vision.FaceLandmarker.createFromOptions(fileset, options('GPU'));
        } catch {
          return await vision.FaceLandmarker.createFromOptions(fileset, options('CPU'));
        }
      } catch (err) {
        console.warn('Keeper: โหลดโมเดลใบหน้าไม่สำเร็จ จะให้คะแนนแบบไม่มีข้อมูลใบหน้าแทน', err);
        return null;
      }
    })();
  }
  return landmarkerPromise;
}

const NO_FACE: FaceAnalysis = {
  analyzed: true,
  count: 0,
  eyesOpenRatio: 0,
  smileRatio: 0,
  score: 0.5, // รูปบรรยากาศไม่มีคน — คะแนนกลางๆ ไม่หัก
};

/**
 * วิเคราะห์ใบหน้าทุกหน้าในรูปแยกกัน:
 * - ตาเปิดไหม จาก blendshape eyeBlinkLeft/Right (ไม่ใช้ Haar cascade)
 * - ยิ้มไหม จาก mouthSmileLeft/Right
 * คะแนนรวม = สัดส่วนคนลืมตา 70% + สัดส่วนคนยิ้ม 30%
 */
export async function analyzeFaces(
  image: HTMLCanvasElement | ImageBitmap,
): Promise<FaceAnalysis> {
  const landmarker = await getFaceLandmarker();
  if (!landmarker) {
    return { analyzed: false, count: 0, eyesOpenRatio: 0, smileRatio: 0, score: 0.5 };
  }

  let result;
  try {
    result = landmarker.detect(image);
  } catch (err) {
    console.warn('Keeper: face detect ล้มเหลวสำหรับรูปนี้', err);
    return { analyzed: false, count: 0, eyesOpenRatio: 0, smileRatio: 0, score: 0.5 };
  }

  const faces = result.faceBlendshapes ?? [];
  if (faces.length === 0) return NO_FACE;

  let eyesOpen = 0;
  let smiling = 0;
  for (const face of faces) {
    const get = (name: string) =>
      face.categories.find((c) => c.categoryName === name)?.score ?? 0;
    const blink = Math.max(get('eyeBlinkLeft'), get('eyeBlinkRight'));
    if (blink < BLINK_THRESHOLD) eyesOpen++;
    const smile = (get('mouthSmileLeft') + get('mouthSmileRight')) / 2;
    if (smile > SMILE_THRESHOLD) smiling++;
  }

  const eyesOpenRatio = eyesOpen / faces.length;
  const smileRatio = smiling / faces.length;
  return {
    analyzed: true,
    count: faces.length,
    eyesOpenRatio,
    smileRatio,
    score: clamp01(0.7 * eyesOpenRatio + 0.3 * smileRatio),
  };
}
