/**
 * Perceptual hash (pHash) แบบ DCT 64 บิต — เขียนเองไม่พึ่งไลบรารี
 * ขั้นตอน: ย่อภาพเป็น 32x32 grayscale → 2D DCT-II → เอาบล็อกความถี่ต่ำ 8x8
 * (ตัด DC ทิ้ง) → เทียบกับ median → ได้บิต 64 ตัว
 */

const N = 32;
const HASH_SIDE = 8;

/** ตาราง cos สำหรับ DCT: cosTable[u][x] = cos((2x+1)uπ/2N) */
const cosTable: Float64Array[] = (() => {
  const t: Float64Array[] = [];
  for (let u = 0; u < N; u++) {
    const row = new Float64Array(N);
    for (let x = 0; x < N; x++) {
      row[x] = Math.cos(((2 * x + 1) * u * Math.PI) / (2 * N));
    }
    t.push(row);
  }
  return t;
})();

/** DCT-II แบบแยกแกน (แถวก่อนแล้วคอลัมน์) บนบล็อก N×N */
function dct2d(input: Float64Array): Float64Array {
  const tmp = new Float64Array(N * N);
  // แถว
  for (let y = 0; y < N; y++) {
    for (let u = 0; u < N; u++) {
      let s = 0;
      const cu = cosTable[u];
      for (let x = 0; x < N; x++) s += input[y * N + x] * cu[x];
      tmp[y * N + u] = s;
    }
  }
  // คอลัมน์
  const out = new Float64Array(N * N);
  for (let u = 0; u < N; u++) {
    for (let v = 0; v < N; v++) {
      let s = 0;
      const cv = cosTable[v];
      for (let y = 0; y < N; y++) s += tmp[y * N + u] * cv[y];
      out[v * N + u] = s;
    }
  }
  return out;
}

/** คำนวณ pHash จาก grayscale 32x32 (ค่า 0-255) */
export function phashFromGray32(gray: Float32Array): bigint {
  const input = new Float64Array(N * N);
  for (let i = 0; i < N * N; i++) input[i] = gray[i];
  const dct = dct2d(input);

  // เก็บบล็อก 8x8 มุมซ้ายบน ข้าม DC (0,0)
  const coeffs: number[] = [];
  for (let v = 0; v < HASH_SIDE; v++) {
    for (let u = 0; u < HASH_SIDE; u++) {
      if (u === 0 && v === 0) continue;
      coeffs.push(dct[v * N + u]);
    }
  }
  const sorted = [...coeffs].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];

  let hash = 0n;
  for (let i = 0; i < coeffs.length; i++) {
    hash <<= 1n;
    if (coeffs[i] > median) hash |= 1n;
  }
  // 63 บิตจาก coefficients + เติมบิตท้ายจาก DC เพื่อครบ 64
  hash <<= 1n;
  return hash;
}

/** Hamming distance ระหว่าง hash 64 บิต */
export function hammingDistance(a: bigint, b: bigint): number {
  let x = a ^ b;
  let count = 0;
  while (x !== 0n) {
    x &= x - 1n;
    count++;
  }
  return count;
}
