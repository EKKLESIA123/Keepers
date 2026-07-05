import { useCallback, useEffect, useRef, useState } from 'react';
import type { PhotoRecord } from '../types';
import { GreaseCircle } from './GreaseMark';

interface SwipeModeProps {
  /** รายการที่จะรีวิว (ตัวแทนกลุ่ม เรียงตามคะแนน) */
  photos: PhotoRecord[];
  selected: Set<number>;
  onKeep: (id: number) => void;
  onDrop: (id: number) => void;
  onClose: () => void;
}

const SWIPE_THRESHOLD = 80;

/** โหมดรีวิวเร็ว: สไวป์ขวา = เก็บ / ซ้าย = ไม่เอา (หรือใช้ปุ่ม/ลูกศร) */
export function SwipeMode({ photos, selected, onKeep, onDrop, onClose }: SwipeModeProps) {
  const [idx, setIdx] = useState(0);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startX = useRef(0);
  const animTimer = useRef<number | null>(null);
  const reducedMotion = useRef(
    typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  const photo: PhotoRecord | undefined = photos[idx];

  const advance = useCallback(() => {
    setDx(0);
    setIdx((i) => i + 1);
  }, []);

  const decide = useCallback(
    (keep: boolean) => {
      if (!photo || animTimer.current !== null) return;
      if (keep) onKeep(photo.id);
      else onDrop(photo.id);
      if (reducedMotion.current) {
        advance();
      } else {
        setDragging(false);
        setDx(keep ? window.innerWidth : -window.innerWidth);
        animTimer.current = window.setTimeout(() => {
          animTimer.current = null;
          advance();
        }, 180);
      }
    },
    [photo, onKeep, onDrop, advance],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') decide(true);
      else if (e.key === 'ArrowLeft') decide(false);
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [decide, onClose]);

  useEffect(
    () => () => {
      if (animTimer.current !== null) window.clearTimeout(animTimer.current);
    },
    [],
  );

  const onPointerDown = (e: React.PointerEvent) => {
    if (animTimer.current !== null) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    startX.current = e.clientX;
    setDragging(true);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    setDx(e.clientX - startX.current);
  };
  const onPointerUp = () => {
    if (!dragging) return;
    setDragging(false);
    if (dx > SWIPE_THRESHOLD) decide(true);
    else if (dx < -SWIPE_THRESHOLD) decide(false);
    else setDx(0);
  };

  const done = idx >= photos.length;

  return (
    <div className="swipe-overlay" role="dialog" aria-modal="true" aria-label="โหมดรีวิวแบบสไวป์">
      <div className="swipe-top">
        <span className="mono">
          {done ? photos.length : idx + 1} / {photos.length}
        </span>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          ปิด (Esc)
        </button>
      </div>

      {done || !photo ? (
        <div className="swipe-done">
          <p>รีวิวครบทุกใบแล้ว</p>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            กลับไปที่ contact sheet
          </button>
        </div>
      ) : (
        <>
          <div
            className={`swipe-card${dragging ? ' is-dragging' : ''}`}
            style={{ transform: `translateX(${dx}px) rotate(${dx / 30}deg)` }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <span className="card-photo">
              <img src={photo.thumbUrl} alt={photo.name} draggable={false} />
            </span>
            <div className="swipe-meta mono">
              {/* รูปที่เลือกไว้ = วงดินสอไขรอบเลขเฟรม แบบวงบน contact sheet จริง */}
              <span className="swipe-frame">
                FR {photo.frame}
                {selected.has(photo.id) && <GreaseCircle className="swipe-frame-mark" tilt={-5} />}
              </span>
              <span>SCORE {Math.round(photo.composite * 100)}</span>
              {photo.groupSize > 1 && <span>STACK ×{photo.groupSize}</span>}
            </div>
            <div className="swipe-sub mono">
              SHRP {Math.round(photo.sharpness * 100)} · EXPO {Math.round(photo.exposure * 100)}
              {photo.face.analyzed && photo.face.count > 0
                ? ` · FACE ${Math.round(photo.face.score * 100)} (${photo.face.count} หน้า)`
                : ' · ไม่พบใบหน้า'}
            </div>
            {dx > SWIPE_THRESHOLD && <span className="swipe-verdict keep mono">KEEP</span>}
            {dx < -SWIPE_THRESHOLD && <span className="swipe-verdict drop mono">DROP</span>}
          </div>

          <div className="swipe-actions">
            <button type="button" className="btn" onClick={() => decide(false)}>
              ← ไม่เอา
            </button>
            <button type="button" className="btn btn-primary" onClick={() => decide(true)}>
              เก็บ →
            </button>
          </div>
        </>
      )}
    </div>
  );
}
