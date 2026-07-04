/**
 * คะแนนความคมชัด + แสง จาก ImageData (คำนวณบนภาพย่อ ~640px)
 * ทุกคะแนน normalize เป็น 0-1
 */

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** แปลง ImageData เป็น grayscale (luma Rec.601) ค่า 0-255 */
export function toGrayscale(img: ImageData): Float32Array {
  const { data, width, height } = img;
  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }
  return gray;
}

/** Laplacian variance — ค่ายิ่งสูงยิ่งคม */
export function laplacianVariance(gray: Float32Array, w: number, h: number): number {
  if (w < 3 || h < 3) return 0;
  let sum = 0;
  let sumSq = 0;
  const n = (w - 2) * (h - 2);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      const lap = gray[i - w] + gray[i + w] + gray[i - 1] + gray[i + 1] - 4 * gray[i];
      sum += lap;
      sumSq += lap * lap;
    }
  }
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

/**
 * คะแนนความคมชัด 0-1 — saturating curve: v/(v+K)
 * K จูนจากภาพย่อ 640px (ภาพเบลอ ~10-80, ภาพคม ~200-1500+)
 */
export function sharpnessScore(gray: Float32Array, w: number, h: number): number {
  const v = laplacianVariance(gray, w, h);
  return clamp01(v / (v + 250));
}

/**
 * คะแนนแสง 0-1:
 * - ความสว่างเฉลี่ยเทียบค่ากลาง 127/255 (ยอมให้เบี่ยงได้บ้าง ใช้ exponent 1.5)
 * - หักคะแนนตามสัดส่วนพิกเซล clip (overexpose ≥250, underexpose ≤4)
 */
export function exposureScore(gray: Float32Array): number {
  const n = gray.length;
  if (n === 0) return 0;
  let sum = 0;
  let over = 0;
  let under = 0;
  for (let i = 0; i < n; i++) {
    const g = gray[i];
    sum += g;
    if (g >= 250) over++;
    else if (g <= 4) under++;
  }
  const mean = sum / n;
  const deviation = Math.abs(mean - 127) / 127;
  const brightness = 1 - Math.pow(deviation, 1.5);
  // เผื่อ highlight/shadow เล็กน้อยโดยไม่หักคะแนน (แสงแดด, เงา คือเรื่องปกติ)
  const overFrac = Math.max(0, over / n - 0.02);
  const underFrac = Math.max(0, under / n - 0.05);
  const clipPenalty = Math.min(1, overFrac * 6 + underFrac * 4);
  return clamp01(0.55 * brightness + 0.45 * (1 - clipPenalty));
}

/**
 * รวมคะแนนเป็น composite 0-1
 * มีหน้าคน:    หน้า 45% / คม 35% / แสง 20%
 * ไม่มีหน้าคน: คม 55% / แสง 25% / หน้า(กลางๆ 0.5) 20%
 */
export function compositeScore(
  sharpness: number,
  exposure: number,
  faceScore: number,
  hasFaces: boolean,
): number {
  return hasFaces
    ? clamp01(0.45 * faceScore + 0.35 * sharpness + 0.2 * exposure)
    : clamp01(0.55 * sharpness + 0.25 * exposure + 0.2 * faceScore);
}
