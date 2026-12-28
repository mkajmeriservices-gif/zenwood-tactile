import { useEffect, useRef, useState } from 'react';

interface AnimatedCounterProps {
  value: number;
  className?: string;
}

/**
 * Smooth eased integer counter for score updates with zero layout shift (tabular-nums).
 */
export function AnimatedCounter({ value, className = '' }: AnimatedCounterProps) {
  const [display, setDisplay] = useState(value);
  const displayRef = useRef(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const startVal = displayRef.current;
    const endVal = value;
    if (startVal === endVal) return;

    // Reset immediately on new game drop to 0
    if (endVal === 0 || endVal < startVal) {
      displayRef.current = endVal;
      setDisplay(endVal);
      return;
    }

    const diff = endVal - startVal;
    const duration = Math.min(520, Math.max(180, 140 + diff * 4));
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      // Smooth ease-out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startVal + diff * eased);
      displayRef.current = next;
      setDisplay(next);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        displayRef.current = endVal;
        setDisplay(endVal);
        rafRef.current = null;
      }
    };

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [value]);

  return <span className={`tabular-nums ${className}`}>{display.toLocaleString()}</span>;
}
