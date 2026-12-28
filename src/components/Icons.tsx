import React from 'react';

export function CrownIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M3.5 17.5L2.5 7.5L7.6 11.4L12 5L16.4 11.4L21.5 7.5L20.5 17.5H3.5Z"
        fill="#E0A938"
        stroke="#B8821B"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <rect x="4" y="18.6" width="16" height="2.2" rx="1.1" fill="#C99226" />
    </svg>
  );
}

/** Bespoke carved wood emblem + wordmark lockup for the ZenWood title screen */
export function ZenWoodLogo() {
  return (
    <div className="flex flex-col items-center select-none">
      <svg
        viewBox="0 0 72 72"
        className="w-16 h-16 sm:w-[74px] sm:h-[74px] drop-shadow-[0_10px_18px_rgba(60,45,30,0.20)] mb-3"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="zw-frame" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EFE8DA" />
            <stop offset="100%" stopColor="#D3C6AF" />
          </linearGradient>
          <linearGradient id="zw-oak" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#EAB07A" />
            <stop offset="100%" stopColor="#BD6E34" />
          </linearGradient>
          <linearGradient id="zw-sage" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8EB2A2" />
            <stop offset="100%" stopColor="#527465" />
          </linearGradient>
          <linearGradient id="zw-terra" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#DE9278" />
            <stop offset="100%" stopColor="#A95339" />
          </linearGradient>
          <linearGradient id="zw-honey" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F3CE72" />
            <stop offset="100%" stopColor="#C18B20" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="64" height="64" rx="18" fill="url(#zw-frame)" stroke="#C8B9A0" strokeWidth="1.5" />
        <rect x="11" y="11" width="50" height="50" rx="12" fill="#D5C8B3" />
        {/* 2x2 carved miniature wooden tiles */}
        <rect x="14" y="14" width="21" height="21" rx="6" fill="url(#zw-oak)" />
        <rect x="15.5" y="15.2" width="18" height="4.2" rx="2.1" fill="rgba(255,246,228,0.45)" />
        <rect x="37" y="14" width="21" height="21" rx="6" fill="url(#zw-sage)" />
        <rect x="38.5" y="15.2" width="18" height="4.2" rx="2.1" fill="rgba(240,252,245,0.42)" />
        <rect x="14" y="37" width="21" height="21" rx="6" fill="url(#zw-honey)" />
        <rect x="15.5" y="38.2" width="18" height="4.2" rx="2.1" fill="rgba(255,250,224,0.52)" />
        <rect x="37" y="37" width="21" height="21" rx="6" fill="url(#zw-terra)" />
        <rect x="38.5" y="38.2" width="18" height="4.2" rx="2.1" fill="rgba(255,238,228,0.42)" />
      </svg>
      <h1
        className="font-display font-bold tracking-tight text-[var(--zw-text)] leading-none"
        style={{ fontSize: 'clamp(2.4rem, 6vw, 3.2rem)' }}
      >
        ZenWood
      </h1>
      <p className="mt-1.5 text-sm font-medium text-[var(--zw-text-soft)] tracking-wide">
        Tactile Block Puzzle
      </p>
    </div>
  );
}
