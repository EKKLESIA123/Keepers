import { useCallback, useMemo, useState } from 'react';
import type { PhotoRecord } from '../types';
import { exportSelectedZip } from '../exportZip';
import { PhotoCard } from './PhotoCard';
import { SwipeMode } from './SwipeMode';

interface ReviewProps {
  photos: PhotoRecord[];
  skipped: number;
  onRestart: () => void;
}

type KeepMode = 'count' | 'percent';

function autoPick(ranked: PhotoRecord[], keep: number): Set<number> {
  return new Set(ranked.slice(0, keep).map((p) => p.id));
}

export function Review({ photos, skipped, onRestart }: ReviewProps) {
  // ตัวแทนของแต่ละกลุ่ม เรียงคะแนนมาก → น้อย (รูปซ้ำในกลุ่มไม่ต้องแข่งอันดับ)
  const ranked = useMemo(
    () => photos.filter((p) => p.isBest).sort((a, b) => b.composite - a.composite),
    [photos],
  );
  const allRanked = useMemo(
    () => [...photos].sort((a, b) => b.composite - a.composite),
    [photos],
  );

  const [keepMode, setKeepMode] = useState<KeepMode>('percent');
  const [keepValue, setKeepValue] = useState(20);
  const [showDuplicates, setShowDuplicates] = useState(false);
  const [swipeOpen, setSwipeOpen] = useState(false);
  const [exportPct, setExportPct] = useState<number | null>(null);

  const keepTarget = useMemo(() => {
    const raw =
      keepMode === 'percent' ? Math.round((keepValue / 100) * ranked.length) : keepValue;
    return Math.max(1, Math.min(ranked.length, raw || 1));
  }, [keepMode, keepValue, ranked.length]);

  const [selected, setSelected] = useState<Set<number>>(() =>
    autoPick(ranked, Math.max(1, Math.round(ranked.length * 0.2))),
  );

  const toggle = useCallback((id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const applyAutoPick = useCallback(() => {
    setSelected(autoPick(ranked, keepTarget));
  }, [ranked, keepTarget]);

  const handleExport = useCallback(async () => {
    const chosen = photos.filter((p) => selected.has(p.id));
    if (chosen.length === 0 || exportPct !== null) return;
    setExportPct(0);
    try {
      await exportSelectedZip(chosen, (pct) => setExportPct(pct));
    } finally {
      setExportPct(null);
    }
  }, [photos, selected, exportPct]);

  const visible = showDuplicates ? allRanked : ranked;
  const duplicateCount = photos.length - ranked.length;

  return (
    <main className="review">
      <header className="review-header">
        <div className="review-title">
          <span className="wordmark wordmark-small">KEEPER</span>
          <span className="review-stats mono">
            {photos.length} FRAMES · {ranked.length} UNIQUE · {duplicateCount} DUP
            {skipped > 0 ? ` · ${skipped} SKIP` : ''}
          </span>
        </div>
        <p className="review-hint">
          คะแนนเป็นแค่ตัวช่วยกรอง — แตะรูปเพื่อเลือก/ไม่เลือกเองได้ทุกใบก่อนส่งออก
        </p>
      </header>

      <div className="toolbar" role="toolbar" aria-label="ตัวควบคุมการคัดรูป">
        <div className="toolbar-group">
          <label className="toolbar-label" htmlFor="keep-value">
            เก็บ
          </label>
          <input
            id="keep-value"
            className="keep-input mono"
            type="number"
            min={1}
            max={keepMode === 'percent' ? 100 : ranked.length}
            value={keepValue}
            onChange={(e) => setKeepValue(Number(e.target.value))}
          />
          <select
            className="keep-select"
            aria-label="หน่วยของจำนวนที่เก็บ"
            value={keepMode}
            onChange={(e) => setKeepMode(e.target.value as KeepMode)}
          >
            <option value="percent">%</option>
            <option value="count">ใบ</option>
          </select>
          <button type="button" className="btn" onClick={applyAutoPick}>
            เลือกให้อัตโนมัติ ({keepTarget} ใบ)
          </button>
        </div>

        <div className="toolbar-group">
          <label className="check">
            <input
              type="checkbox"
              checked={showDuplicates}
              onChange={(e) => setShowDuplicates(e.target.checked)}
            />
            แสดงรูปซ้ำในชุดเดียวกัน
          </label>
          <button type="button" className="btn" onClick={() => setSwipeOpen(true)}>
            รีวิวแบบสไวป์
          </button>
        </div>

        <div className="toolbar-group toolbar-right">
          <button type="button" className="btn btn-ghost" onClick={onRestart}>
            เริ่มใหม่
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleExport}
            disabled={selected.size === 0 || exportPct !== null}
          >
            {exportPct !== null
              ? `กำลังรวมไฟล์… ${Math.round(exportPct)}%`
              : `ส่งออก ZIP (${selected.size} ใบ)`}
          </button>
        </div>
      </div>

      <section className="sheet" aria-label="contact sheet">
        <div className="grid">
          {visible.map((p) => (
            <PhotoCard
              key={p.id}
              photo={p}
              selected={selected.has(p.id)}
              onToggle={toggle}
            />
          ))}
        </div>
      </section>

      {swipeOpen && (
        <SwipeMode
          photos={ranked}
          selected={selected}
          onKeep={(id) => setSelected((prev) => new Set(prev).add(id))}
          onDrop={(id) =>
            setSelected((prev) => {
              const next = new Set(prev);
              next.delete(id);
              return next;
            })
          }
          onClose={() => setSwipeOpen(false)}
        />
      )}
    </main>
  );
}
