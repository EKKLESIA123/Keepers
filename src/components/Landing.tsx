import { useCallback, useRef, useState } from 'react';
import { GreaseEllipse } from './GreaseMark';

interface LandingProps {
  onFiles: (files: File[]) => void;
}

/** ดึงไฟล์จาก drop event รองรับทั้งไฟล์เดี่ยวและลากทั้งโฟลเดอร์ */
async function filesFromDrop(dt: DataTransfer): Promise<File[]> {
  const items = Array.from(dt.items);
  const entries = items
    .map((it) => (typeof it.webkitGetAsEntry === 'function' ? it.webkitGetAsEntry() : null))
    .filter((e): e is FileSystemEntry => e !== null);

  if (entries.length === 0) return Array.from(dt.files);

  const out: File[] = [];
  async function walk(entry: FileSystemEntry): Promise<void> {
    if (entry.isFile) {
      const file = await new Promise<File | null>((resolve) =>
        (entry as FileSystemFileEntry).file(resolve, () => resolve(null)),
      );
      if (file) out.push(file);
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      // readEntries คืนทีละ batch ต้องเรียกซ้ำจนว่าง
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((resolve) =>
          reader.readEntries(resolve, () => resolve([])),
        );
        if (batch.length === 0) break;
        for (const child of batch) await walk(child);
      }
    }
  }
  for (const entry of entries) await walk(entry);
  return out;
}

export function Landing({ onFiles }: LandingProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files ? Array.from(e.target.files) : [];
      e.target.value = '';
      if (files.length > 0) onFiles(files);
    },
    [onFiles],
  );

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const files = await filesFromDrop(e.dataTransfer);
      if (files.length > 0) onFiles(files);
    },
    [onFiles],
  );

  return (
    <main className="landing">
      <header className="landing-brand">
        <div className="wordmark-wrap">
          <h1 className="wordmark">KEEPER</h1>
          <GreaseEllipse className="wordmark-circle" tilt={-3} />
        </div>
        <p className="tagline">
          คัดรูปที่ใช่ จากกองรูปเป็นพัน — เหมือนวงดินสอไขบน contact sheet
        </p>
      </header>

      <div
        className={`dropzone${dragOver ? ' is-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        <p className="dropzone-hint">ลากรูปหรือทั้งโฟลเดอร์มาวางตรงนี้</p>
        <div className="dropzone-actions">
          <button type="button" className="btn btn-primary" onClick={() => fileInput.current?.click()}>
            เลือกรูปหลายไฟล์
          </button>
          <button type="button" className="btn" onClick={() => folderInput.current?.click()}>
            เลือกทั้งโฟลเดอร์
          </button>
        </div>
        <p className="dropzone-note">
          รองรับไฟล์จากเครื่อง, iCloud, Google Drive ฯลฯ ผ่านตัวเลือกไฟล์ของอุปกรณ์
        </p>
      </div>

      <section className="landing-facts" aria-label="วิธีการทำงาน">
        <div className="fact">
          <span className="fact-num">01</span>
          <p>
            <strong>รูปไม่ออกจากเครื่องคุณ</strong> — วิเคราะห์ทั้งหมดในเบราว์เซอร์
            ไม่มีการอัปโหลดขึ้นเซิร์ฟเวอร์
          </p>
        </div>
        <div className="fact">
          <span className="fact-num">02</span>
          <p>
            ให้คะแนนจาก <strong>ความคมชัด แสง ตาเปิด และรอยยิ้ม</strong>{' '}
            แล้วจับกลุ่มรูปถ่ายรัวที่ซ้ำกันให้อัตโนมัติ
          </p>
        </div>
        <div className="fact">
          <span className="fact-num">03</span>
          <p>
            ระบบแค่ช่วยกรองให้เร็วขึ้น — <strong>คุณเป็นคนตัดสินใจสุดท้าย</strong>{' '}
            ปรับเลือกได้ทุกรูปก่อนส่งออกเป็น ZIP
          </p>
        </div>
      </section>

      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={handleInput}
      />
      <input
        ref={folderInput}
        type="file"
        multiple
        hidden
        onChange={handleInput}
        // webkitdirectory ไม่มีใน React types — ใส่ผ่าน spread
        {...{ webkitdirectory: '', directory: '' }}
      />
    </main>
  );
}
