import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Flame, Lock, Pause, Play, RefreshCw, RotateCcw, Tv, Volume2, VolumeX } from 'lucide-react';
import { AnimatedCounter } from './components/AnimatedCounter';
import { CrownIcon, ZenWoodLogo } from './components/Icons';
import { RewardedAdModal } from './components/RewardedAdModal';
import { audio } from './game/audio';
import { ZenWoodEngine } from './game/engine';
import { THEME_LIST } from './game/themes';
import { AdPurpose, GameSnapshot, ThemeId } from './game/types';

const INITIAL_SNAPSHOT: GameSnapshot = {
  phase: 'TITLE_MENU',
  score: 0,
  bestScore: 0,
  isNewBest: false,
  combo: 0,
  maxCombo: 0,
  linesCleared: 0,
  level: 1,
  levelProgress: 0,
  levelGoal: 5,
  freeRefreshes: 1,
  secondChanceAvailable: true,
  muted: false,
  canRefresh: false,
  boardFillRatio: 0,
  theme: 'classic',
  jadeUnlocked: false,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ZenWoodEngine | null>(null);
  const [snap, setSnap] = useState<GameSnapshot>(INITIAL_SNAPSHOT);
  const [activeAd, setActiveAd] = useState<AdPurpose | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new ZenWoodEngine(canvas, (next) => {
      setSnap(next);
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleStartGame = useCallback(() => {
    setActiveAd(null);
    engineRef.current?.startNewGame();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleRefreshClick = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !snap.canRefresh || activeAd) return;
    audio.unlock();
    if (snap.freeRefreshes > 0) {
      engine.useFreeRefresh();
    } else {
      audio.playButton();
      setActiveAd('refresh');
    }
  }, [snap.canRefresh, snap.freeRefreshes, activeAd]);

  const handleSecondChanceClick = useCallback(() => {
    if (!snap.secondChanceAvailable || activeAd) return;
    audio.unlock();
    audio.playButton();
    setActiveAd('second_chance');
  }, [snap.secondChanceAvailable, activeAd]);

  const handleSelectTheme = useCallback(
    (id: ThemeId) => {
      const engine = engineRef.current;
      if (!engine || activeAd) return;
      audio.unlock();
      if (id === 'jade' && !snap.jadeUnlocked) {
        audio.playButton();
        setActiveAd('unlock_jade');
        return;
      }
      engine.setTheme(id);
    },
    [snap.jadeUnlocked, activeAd],
  );

  const handleAdComplete = useCallback(() => {
    const purpose = activeAd;
    setActiveAd(null);
    if (!purpose) return;
    if (purpose === 'refresh') {
      engineRef.current?.applyRewardedRefresh();
    } else if (purpose === 'second_chance') {
      engineRef.current?.applySecondChance();
    } else if (purpose === 'unlock_jade') {
      engineRef.current?.unlockAndApplyJadeTheme();
    }
  }, [activeAd]);

  const handleAdCancel = useCallback(() => {
    setActiveAd(null);
  }, []);

  const handlePauseToggle = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    audio.unlock();
    audio.playButton();
    engine.setPaused(snap.phase === 'PLAYING');
  }, [snap.phase]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeAd) return;
      if (snap.phase === 'TITLE_MENU' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleStartGame();
      } else if (e.key === 'Escape' && (snap.phase === 'PLAYING' || snap.phase === 'PAUSED')) {
        e.preventDefault();
        engineRef.current?.setPaused(snap.phase === 'PLAYING');
      } else if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey) {
        engineRef.current?.toggleMute();
      } else if ((e.key === 'r' || e.key === 'R') && snap.phase === 'PLAYING' && !e.metaKey && !e.ctrlKey) {
        handleRefreshClick();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [snap.phase, activeAd, handleStartGame, handleRefreshClick]);

  const isPlayingOrPaused =
    snap.phase === 'PLAYING' || snap.phase === 'PAUSED' || snap.phase === 'GAME_OVER';
  const levelPct = Math.min(100, Math.round((snap.levelProgress / Math.max(1, snap.levelGoal)) * 100));

  return (
    <div
      className={`linen-backdrop theme-${snap.theme} relative flex flex-col w-full h-[100dvh] overflow-hidden select-none`}
    >
      {/* Top Minimal HUD Bar */}
      <header
        className="relative z-20 shrink-0 w-full max-w-[540px] mx-auto px-4 pt-[max(12px,env(safe-area-inset-top))] pb-1.5 flex items-center justify-between gap-2"
        style={{ minHeight: '78px' }}
      >
        {/* Left: Best Score with minimalist gold crown */}
        <div className="flex items-center gap-1.5 min-w-[74px]">
          {isPlayingOrPaused ? (
            <div className="flex items-center gap-1.5" aria-label={`Best score ${snap.bestScore}`}>
              <CrownIcon className="w-[18px] h-[18px] shrink-0" />
              <div className="flex flex-col leading-tight">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--zw-text-muted)]">
                  Best
                </span>
                <span className="font-display text-[17px] font-bold text-[var(--zw-text)] tabular-nums">
                  {snap.bestScore.toLocaleString()}
                </span>
              </div>
            </div>
          ) : (
            <div className="w-10" aria-hidden="true" />
          )}
        </div>

        {/* Center: Score + Streak Fire Badge + Minimalist Level Progress Bar */}
        <div className="flex flex-col items-center justify-center flex-1 min-w-0">
          {isPlayingOrPaused && (
            <>
              <div className="relative inline-flex items-center justify-center">
                <AnimatedCounter
                  value={snap.score}
                  className="font-display text-[36px] sm:text-[42px] font-bold leading-none text-[var(--zw-text)] tracking-tight"
                />
                {snap.combo >= 2 && (
                  <span
                    key={`streak-${snap.combo}`}
                    className="streak-badge ml-2 px-2 py-0.5 rounded-full inline-flex items-center gap-0.5 font-display text-[13px] font-bold leading-none tabular-nums whitespace-nowrap shrink-0"
                    aria-label={`Streak ${snap.combo}x`}
                  >
                    <Flame className="w-3.5 h-3.5 fill-[#B83E14] text-[#8E2B0A]" />
                    <span>{snap.combo >= 4 ? `${snap.combo}×!` : `${snap.combo}×`}</span>
                  </span>
                )}
              </div>

              {/* Thin Level / Milestone Progress Bar */}
              <div
                className="mt-1.5 flex items-center gap-2 w-full max-w-[162px]"
                aria-label={`Level ${snap.level}, ${snap.levelProgress} of ${snap.levelGoal} clears`}
              >
                <span className="text-[10px] font-bold text-[var(--zw-text-muted)] tabular-nums whitespace-nowrap shrink-0">
                  Lv {snap.level}
                </span>
                <div
                  className="flex-1 h-[5px] rounded-full overflow-hidden"
                  style={{ backgroundColor: 'var(--zw-track-bg)' }}
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#D98A4E] via-[#E5B043] to-[#F4CA5E] transition-[width] duration-300 ease-out"
                    style={{ width: `${levelPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-semibold text-[var(--zw-text-muted)] tabular-nums whitespace-nowrap shrink-0">
                  {snap.levelProgress}/{snap.levelGoal}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Right: Refresh power-up pill + Pause + Sound toggle */}
        <div className="flex items-center justify-end gap-1.5 shrink-0">
          {snap.phase === 'PLAYING' && (
            <button
              type="button"
              onClick={handleRefreshClick}
              disabled={!snap.canRefresh}
              className="hud-pill h-9 px-2.5 sm:px-3 rounded-full flex items-center gap-1.5 text-xs font-semibold transition-[transform,opacity] duration-150 cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
              title={
                snap.freeRefreshes > 0
                  ? 'Refresh tray (1 free)'
                  : 'Watch short ad to refresh tray'
              }
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#6B9080]" />
              {snap.freeRefreshes > 0 ? (
                <span>{snap.freeRefreshes} Free</span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <span>Ad</span>
                  <Tv className="w-3 h-3 text-[#C86D51]" />
                </span>
              )}
            </button>
          )}

          {snap.phase === 'PLAYING' && (
            <button
              type="button"
              onClick={handlePauseToggle}
              className="hud-pill w-9 h-9 rounded-full flex items-center justify-center transition-[transform,opacity] duration-150 cursor-pointer shrink-0"
              aria-label="Pause game"
            >
              <Pause className="w-4 h-4 text-[var(--zw-text-soft)]" />
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleMute}
            className="hud-pill w-9 h-9 rounded-full flex items-center justify-center transition-[transform,opacity] duration-150 cursor-pointer shrink-0"
            aria-label={snap.muted ? 'Unmute audio' : 'Mute audio'}
          >
            {snap.muted ? (
              <VolumeX className="w-4 h-4 text-[var(--zw-text-muted)]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[var(--zw-text)]" />
            )}
          </button>
        </div>
      </header>

      {/* Isolated 60fps HTML5 Canvas Arena */}
      <main className="relative flex-1 min-h-0 w-full overflow-hidden">
        <canvas
          ref={canvasRef}
          className="block w-full h-full touch-none cursor-grab active:cursor-grabbing"
          aria-label="ZenWood 9 by 9 tactile block puzzle board"
        />

        {/* Title Screen Overlay staged softly over the live wooden board */}
        {snap.phase === 'TITLE_MENU' && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center px-6 bg-black/10">
            <div className="frosted-modal animate-modal-enter flex flex-col items-center text-center max-w-[344px] w-full rounded-[28px] px-7 py-8">
              <ZenWoodLogo />

              {snap.bestScore > 0 && (
                <div className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--zw-text-soft)] tabular-nums">
                  <CrownIcon className="w-4 h-4" />
                  <span>Best {snap.bestScore.toLocaleString()}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleStartGame}
                className="primary-cta mt-6 w-full h-13 rounded-2xl font-display text-[17px] font-semibold tracking-wide flex items-center justify-center gap-2 transition-transform duration-150 hover:scale-[1.02] active:scale-[0.97] cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Game</span>
              </button>

              <p className="mt-4 text-xs leading-relaxed text-[var(--zw-text-soft)]">
                Drag blocks onto the board · Match rows, columns, or 3×3 squares
              </p>
            </div>
          </div>
        )}

        {/* Pause Modal with Theme Switcher */}
        {snap.phase === 'PAUSED' && !activeAd && (
          <div className="absolute inset-0 z-20 flex items-center justify-center px-5 bg-black/22">
            <div className="frosted-modal animate-modal-enter w-full max-w-[336px] rounded-[28px] p-6 text-center">
              <h2 className="font-display text-2xl font-bold text-[var(--zw-text)]">Paused</h2>
              <p className="mt-1 text-xs font-medium text-[var(--zw-text-soft)] tabular-nums">
                Level {snap.level} · Score {snap.score.toLocaleString()} · {snap.linesCleared} Clears
              </p>

              {/* Selectable Board Theme Switcher */}
              <div className="mt-5 text-left">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--zw-text-muted)] mb-2.5 px-0.5">
                  Board Theme
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {THEME_LIST.map((item) => {
                    const isActive = snap.theme === item.id;
                    const isLocked = item.id === 'jade' && !snap.jadeUnlocked;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectTheme(item.id)}
                        className={`relative flex flex-col items-center p-2.5 rounded-2xl border transition-all duration-150 cursor-pointer active:scale-[0.96] ${
                          isActive
                            ? 'border-[#E0A938] ring-2 ring-[#E0A938]/35'
                            : 'border-[var(--zw-pill-border)] hover:border-[var(--zw-text-muted)]/40'
                        }`}
                        style={{ backgroundColor: 'var(--zw-pill-bg)' }}
                        aria-pressed={isActive}
                      >
                        <div
                          className="relative w-11 h-11 rounded-xl shadow-inner overflow-hidden flex items-center justify-center"
                          style={{
                            background: `linear-gradient(145deg, ${item.swatchTop} 0%, ${item.swatchBottom} 100%)`,
                          }}
                        >
                          <div
                            className="w-4 h-4 rounded-sm opacity-90"
                            style={{ backgroundColor: item.swatchAccent }}
                          />
                          {isActive && (
                            <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#E0A938] text-[#2C241E] flex items-center justify-center shadow-sm">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                          {isLocked && (
                            <span className="absolute inset-0 bg-black/28 flex items-center justify-center">
                              <Lock className="w-4 h-4 text-white drop-shadow" />
                            </span>
                          )}
                        </div>
                        <span className="mt-2 text-[11px] font-bold text-[var(--zw-text)] leading-tight whitespace-nowrap">
                          {item.name}
                        </span>
                        <span className="mt-0.5 text-[10px] font-medium text-[var(--zw-text-muted)] inline-flex items-center gap-0.5 whitespace-nowrap">
                          {isLocked ? (
                            <>
                              <Tv className="w-2.5 h-2.5 text-[#C86D51]" />
                              <span>Watch Ad</span>
                            </>
                          ) : (
                            item.subtitle
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handlePauseToggle}
                  className="primary-cta w-full h-12 rounded-2xl font-display text-[16px] font-semibold flex items-center justify-center gap-2 transition-transform duration-150 active:scale-[0.97] cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  onClick={handleStartGame}
                  className="w-full h-11 rounded-2xl font-display text-[15px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer text-[var(--zw-text)]"
                  style={{ backgroundColor: 'var(--zw-surface-soft)' }}
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Restart</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Frosted-Glass Game Over Modal */}
        {snap.phase === 'GAME_OVER' && !activeAd && (
          <div className="absolute inset-0 z-30 flex items-center justify-center px-6 bg-black/26">
            <div className="frosted-modal animate-modal-enter w-full max-w-[336px] rounded-[30px] p-7 text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--zw-text-muted)]">
                No Moves Left
              </p>

              <div className="mt-2 font-display text-[52px] font-bold leading-none text-[var(--zw-text)] tabular-nums">
                {snap.score.toLocaleString()}
              </div>

              <div className="mt-2.5 flex items-center justify-center gap-2 text-xs font-medium text-[var(--zw-text-soft)] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <CrownIcon className="w-3.5 h-3.5" />
                  <span>
                    {snap.isNewBest ? 'New Best' : `Best ${snap.bestScore.toLocaleString()}`}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span>Lv {snap.level}</span>
                <span aria-hidden="true">·</span>
                <span>{snap.linesCleared} Clears</span>
              </div>

              <div className="mt-6 flex flex-col gap-3">
                {snap.secondChanceAvailable && (
                  <button
                    type="button"
                    onClick={handleSecondChanceClick}
                    className="w-full h-13 px-4 rounded-2xl bg-gradient-to-b from-[#E5B447] to-[#D49724] text-[#2C241E] font-display text-[15px] font-bold shadow-[0_10px_22px_rgba(202,144,30,0.28),inset_0_1px_0_rgba(255,248,220,0.7)] flex items-center justify-center gap-2 transition-transform duration-150 hover:scale-[1.015] active:scale-[0.97] cursor-pointer whitespace-nowrap"
                  >
                    <Tv className="w-4 h-4 shrink-0" />
                    <span>Second Chance · Clear Center</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleStartGame}
                  className="primary-cta w-full h-12 rounded-2xl font-display text-[16px] font-semibold flex items-center justify-center gap-2 transition-transform duration-150 hover:scale-[1.015] active:scale-[0.97] cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>New Game</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Pinned Non-Intrusive 320x50 Banner Ad Slot */}
      <footer
        className="relative z-10 shrink-0 w-full flex items-center justify-center pb-[env(safe-area-inset-bottom)] border-t transition-colors duration-250"
        style={{
          backgroundColor: 'var(--zw-banner-bg)',
          borderColor: 'var(--zw-banner-border)',
        }}
      >
        <div
          id="admob-banner-slot"
          data-ad-slot="banner-320x50"
          className="w-[320px] max-w-full h-[50px] flex items-center justify-between px-3 text-[var(--zw-text-soft)]"
          aria-label="Advertisement banner slot 320 by 50"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--zw-banner-badge)' }}
            >
              <span className="text-[9px] font-bold tracking-tight text-[var(--zw-text-soft)]">
                AD
              </span>
            </span>
            <div className="flex flex-col leading-tight min-w-0">
              <span className="text-[11px] font-semibold text-[var(--zw-text)] truncate">
                AdMob Banner Slot
              </span>
              <span className="text-[10px] text-[var(--zw-text-muted)] tabular-nums">
                320×50 · Reserved placement
              </span>
            </div>
          </div>
          <span className="text-[10px] font-medium text-[var(--zw-text-muted)] shrink-0">Test</span>
        </div>
      </footer>

      {/* Simulated Rewarded Ad Flow Modal */}
      {activeAd && (
        <RewardedAdModal
          purpose={activeAd}
          onComplete={handleAdComplete}
          onCancel={handleAdCancel}
        />
      )}
    </div>
  );
}
