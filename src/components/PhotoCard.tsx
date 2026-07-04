import { memo } from 'react';
import type { PhotoRecord } from '../types';
import { GreaseCircle } from './GreaseMark';

interface PhotoCardProps {
  photo: PhotoRecord;
  selected: boolean;
  onToggle: (id: number) => void;
}

/** การ์ดหนึ่งเฟรมบน contact sheet — กระดาษสีครีม + เลขเฟรม mono + วงดินสอไขตอนเลือก */
export const PhotoCard = memo(function PhotoCard({ photo, selected, onToggle }: PhotoCardProps) {
  // ให้แต่ละวงเอียงไม่ซ้ำกัน (ตายตัวต่อรูป ไม่สุ่มใหม่ทุก render)
  const tilt = ((photo.id * 47) % 17) - 8;

  return (
    <button
      type="button"
      className={`card${selected ? ' is-selected' : ''}${photo.isBest ? '' : ' is-dup'}`}
      aria-pressed={selected}
      aria-label={`Frame ${photo.frame} — ${photo.name} คะแนน ${Math.round(photo.composite * 100)}${
        selected ? ' (เลือกแล้ว)' : ''
      }`}
      onClick={() => onToggle(photo.id)}
    >
      <span className="card-photo">
        <img src={photo.thumbUrl} alt="" loading="lazy" draggable={false} />
      </span>
      <span className="card-caption mono">
        <span className="card-frame">FR {photo.frame}</span>
        <span className="card-score">{Math.round(photo.composite * 100)}</span>
      </span>
      <span className="card-tags mono">
        {photo.groupSize > 1 && (
          <span className="tag tag-stack" title={`มีรูปคล้ายกัน ${photo.groupSize} ใบในชุดนี้`}>
            ×{photo.groupSize}
          </span>
        )}
        {photo.face.analyzed && photo.face.count > 0 && (
          <span className="tag" title={`เจอ ${photo.face.count} หน้า`}>
            ☺{photo.face.count}
          </span>
        )}
        {!photo.isBest && <span className="tag tag-dup">DUP</span>}
      </span>
      {selected && <GreaseCircle className="card-mark" tilt={tilt} />}
    </button>
  );
});
