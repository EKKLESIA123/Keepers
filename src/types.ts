/** ผลวิเคราะห์ใบหน้าของรูปหนึ่งใบ */
export interface FaceAnalysis {
  /** โมเดลทำงานสำเร็จหรือไม่ (false = โหลดโมเดลไม่ได้ ให้ถือว่าไม่มีข้อมูลใบหน้า) */
  analyzed: boolean;
  /** จำนวนใบหน้าที่เจอ */
  count: number;
  /** สัดส่วนคนที่ "ลืมตา" (0-1) — คิดจากทุกหน้าแยกกัน */
  eyesOpenRatio: number;
  /** สัดส่วนคนที่ "ยิ้ม" (0-1) */
  smileRatio: number;
  /** คะแนนหมวดใบหน้ารวม 0-1 (ไม่มีหน้า = 0.5 กลางๆ ไม่หักคะแนน) */
  score: number;
}

/** ข้อมูลรูปหนึ่งใบหลังวิเคราะห์ครบ */
export interface PhotoRecord {
  id: number;
  file: File;
  name: string;
  /** เลขเฟรมแบบฟิล์ม เช่น "001" */
  frame: string;
  /** object URL ของ thumbnail ที่ย่อแล้ว */
  thumbUrl: string;
  width: number;
  height: number;
  /** คะแนนย่อย 0-1 */
  sharpness: number;
  exposure: number;
  face: FaceAnalysis;
  /** คะแนนรวม 0-1 */
  composite: number;
  /** perceptual hash 64 บิต */
  hash: bigint;
  /** กลุ่มรูปคล้ายกัน (ชุดถ่ายรัว) */
  groupId: number;
  groupSize: number;
  /** เป็นตัวแทนที่คะแนนสูงสุดของกลุ่มหรือไม่ */
  isBest: boolean;
}

export interface AnalyzeProgress {
  done: number;
  total: number;
  /** ข้อความบอกสถานะ เช่น ชื่อไฟล์ที่กำลังทำ หรือ "กำลังโหลดโมเดลใบหน้า" */
  note: string;
}
