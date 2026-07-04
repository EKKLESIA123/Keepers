import type { AnalyzeProgress } from '../types';

export function Analyzing({ progress }: { progress: AnalyzeProgress }) {
  const { done, total, note } = progress;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  return (
    <main className="analyzing">
      <div className="analyzing-inner">
        <p className="analyzing-label">กำลังล้างฟิล์ม…</p>
        <p className="analyzing-count mono" aria-hidden="true">
          {String(done).padStart(String(total).length, '0')} / {total}
        </p>
        <div
          className="progress-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          aria-label="ความคืบหน้าการวิเคราะห์รูป"
        >
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <p className="analyzing-note mono">{note}</p>
        <p className="analyzing-privacy">
          รูปทั้งหมดถูกวิเคราะห์ในเบราว์เซอร์ของคุณ — ไม่มีอะไรถูกอัปโหลด
        </p>
      </div>
    </main>
  );
}
