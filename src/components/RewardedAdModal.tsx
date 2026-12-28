import React, { useState, useEffect } from 'react';
import { Play, X, Sparkles } from 'lucide-react';

interface RewardedAdModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  onRewardEarned: () => void;
  onClose: () => void;
}

export const RewardedAdModal: React.FC<RewardedAdModalProps> = ({
  isOpen,
  title,
  description,
  onRewardEarned,
  onClose,
}) => {
  const [watching, setWatching] = useState(false);
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    if (!isOpen) {
      setWatching(false);
      setCountdown(3);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!watching) return;
    if (countdown <= 0) {
      setWatching(false);
      onRewardEarned();
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [watching, countdown, onRewardEarned]);

  if (!isOpen) return null;

  const handleWatchAd = () => {
    const win = window as any;
    if (win.AndroidAds && typeof win.AndroidAds.showRewardedAd === 'function') {
      win.onAdRewardedCallback = () => {
        setWatching(false);
        onRewardEarned();
      };
      win.AndroidAds.showRewardedAd();
    } else {
      setWatching(true);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-sm rounded-3xl bg-[#FBF8F1] p-6 shadow-2xl border border-[#E2D9C8] text-[#2C241E]">
        {!watching && (
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full text-[#8C7B6B] hover:bg-[#EFE9DC]"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className="flex flex-col items-center text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#E0A938]/20 flex items-center justify-center mb-4">
            <Sparkles className="w-7 h-7 text-[#C88A1E]" />
          </div>

          <h3 className="text-xl font-bold mb-2">{title}</h3>
          <p className="text-sm text-[#6E5D4F] mb-6">{description}</p>

          {watching ? (
            <div className="w-full py-4 rounded-2xl bg-[#2C241E] text-[#FBF8F1] font-semibold">
              Loading Reward... {countdown}s
            </div>
          ) : (
            <button
              onClick={handleWatchAd}
              className="w-full py-3.5 px-6 rounded-2xl bg-[#6B9080] hover:bg-[#5A7D6E] active:scale-95 transition text-white font-bold flex items-center justify-center gap-2 shadow-lg"
            >
              <Play className="w-5 h-5 fill-current" />
              Watch Short Video
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
