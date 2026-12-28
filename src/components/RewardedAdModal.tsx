import { useEffect, useState } from 'react';
import { Play, Sparkles, X } from 'lucide-react';
import { AdPurpose } from '../game/types';

interface RewardedAdModalProps {
  purpose: AdPurpose;
  onComplete: () => void;
  onCancel: () => void;
}

const AD_DURATION_MS = 2800;

export function RewardedAdModal({ purpose, onComplete, onCancel }: RewardedAdModalProps) {
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    let finishTimer = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(1, elapsed / AD_DURATION_MS);
      setProgress(pct);
      if (pct < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDone(true);
        finishTimer = window.setTimeout(() => {
          onComplete();
        }, 420);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(finishTimer);
    };
  }, [onComplete]);

  const title =
    purpose === 'second_chance'
      ? 'Clearing Center 3×3'
      : purpose === 'unlock_jade'
        ? 'Unlocking Emerald Jade'
        : 'Refreshing Tray';
  const rewardLabel =
    purpose === 'second_chance'
      ? 'Second chance ready'
      : purpose === 'unlock_jade'
        ? 'Emerald Jade theme unlocked'
        : 'Fresh wooden blocks ready';
  const remainingSec = Math.max(0, Math.ceil(((1 - progress) * AD_DURATION_MS) / 1000));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-black/42"
      role="dialog"
      aria-modal="true"
      aria-label="Rewarded sponsor clip"
    >
      <div className="frosted-modal animate-modal-enter w-full max-w-[332px] rounded-3xl p-6 text-center relative">
        <button
          type="button"
          onClick={onCancel}
          className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full flex items-center justify-center text-[var(--zw-text-soft)] hover:bg-black/10 transition-colors cursor-pointer"
          aria-label="Close ad"
        >
          <X className="w-4 h-4" />
        </button>

        <div
          className="mx-auto w-14 h-14 rounded-2xl flex items-center justify-center shadow-inner mb-4"
          style={{
            backgroundColor: purpose === 'unlock_jade' ? 'rgba(62, 118, 96, 0.2)' : 'var(--zw-surface-soft)',
          }}
        >
          {purpose === 'unlock_jade' ? (
            <Sparkles className="w-6 h-6 text-[#4A8A6E]" />
          ) : (
            <Play className="w-6 h-6 text-[#C4821A] fill-[#E0A938]" />
          )}
        </div>

        <p className="text-xs font-medium text-[var(--zw-text-muted)] mb-1">
          Rewarded Ad · {done ? 'Reward unlocked' : `${remainingSec}s remaining`}
        </p>
        <h2 className="font-display text-xl font-bold text-[var(--zw-text)]">{title}</h2>

        <div
          className="mt-5 w-full h-2.5 rounded-full overflow-hidden shadow-inner"
          style={{ backgroundColor: 'var(--zw-track-bg)' }}
        >
          <div
            className={`h-full rounded-full transition-[width] duration-75 ${
              purpose === 'unlock_jade'
                ? 'bg-gradient-to-r from-[#4A7C6A] to-[#E0B556]'
                : 'bg-gradient-to-r from-[#D98A4E] to-[#E0A938]'
            }`}
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>

        <p className="mt-4 text-xs text-[var(--zw-text-soft)]">
          {done ? rewardLabel : 'Simulated AdMob rewarded video slot'}
        </p>
      </div>
    </div>
  );
}
