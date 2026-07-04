import JSZip from 'jszip';
import type { PhotoRecord } from './types';

/**
 * รวมรูปที่เลือกเป็น ZIP ในเบราว์เซอร์ (ไม่ผ่านเซิร์ฟเวอร์) แล้วดาวน์โหลด
 * ใช้ STORE (ไม่บีบอัด) เพราะ JPEG บีบซ้ำไม่ได้ผลและช้ามากกับรูปเป็นพัน
 */
export async function exportSelectedZip(
  photos: PhotoRecord[],
  onProgress?: (percent: number) => void,
): Promise<void> {
  const zip = new JSZip();
  const used = new Set<string>();
  for (const p of photos) {
    let name = `${p.frame}_${p.name}`;
    while (used.has(name)) name = `_${name}`;
    used.add(name);
    zip.file(name, p.file);
  }

  const blob = await zip.generateAsync(
    { type: 'blob', compression: 'STORE' },
    (meta) => onProgress?.(meta.percent),
  );

  const stamp = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `keeper-selects-${stamp}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
