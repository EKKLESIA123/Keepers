import { useCallback, useRef, useState } from 'react';
import { Analyzing } from './components/Analyzing';
import { Landing } from './components/Landing';
import { Review } from './components/Review';
import { assignGroups } from './analysis/groups';
import { analyzeAll, filterImageFiles } from './analysis/pipeline';
import type { AnalyzeProgress, PhotoRecord } from './types';

type Stage =
  | { phase: 'pick'; error?: string }
  | { phase: 'analyzing'; progress: AnalyzeProgress }
  | { phase: 'review'; photos: PhotoRecord[]; skipped: number };

export default function App() {
  const [stage, setStage] = useState<Stage>({ phase: 'pick' });
  const busy = useRef(false);

  const start = useCallback(async (files: File[]) => {
    if (busy.current) return;
    const images = filterImageFiles(files);
    if (images.length === 0) {
      setStage({ phase: 'pick', error: 'ไม่พบไฟล์รูปในสิ่งที่เลือกมา ลองใหม่อีกครั้ง' });
      return;
    }
    busy.current = true;
    try {
      setStage({
        phase: 'analyzing',
        progress: { done: 0, total: images.length, note: 'เริ่มต้น…' },
      });
      const { photos, skipped } = await analyzeAll(images, (progress) =>
        setStage({ phase: 'analyzing', progress }),
      );
      if (photos.length === 0) {
        setStage({
          phase: 'pick',
          error: 'อ่านไฟล์รูปไม่ได้เลยสักใบ (เบราว์เซอร์นี้อาจไม่รองรับฟอร์แมต เช่น HEIC)',
        });
        return;
      }
      assignGroups(photos);
      setStage({ phase: 'review', photos, skipped });
    } finally {
      busy.current = false;
    }
  }, []);

  const restart = useCallback(() => {
    setStage((prev) => {
      if (prev.phase === 'review') {
        for (const p of prev.photos) URL.revokeObjectURL(p.thumbUrl);
      }
      return { phase: 'pick' };
    });
  }, []);

  switch (stage.phase) {
    case 'pick':
      return (
        <>
          {stage.error && (
            <p className="app-error" role="alert">
              {stage.error}
            </p>
          )}
          <Landing onFiles={start} />
        </>
      );
    case 'analyzing':
      return <Analyzing progress={stage.progress} />;
    case 'review':
      return <Review photos={stage.photos} skipped={stage.skipped} onRestart={restart} />;
  }
}
