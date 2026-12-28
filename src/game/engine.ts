import { audio } from './audio';
import { BOX_SIZE, GRID_SIZE, PIECE_CATALOG, WOOD_COLOR_KEYS, WOOD_PALETTES } from './pieces';
import { buildTileSpriteSet, roundedRectPath, TileSpriteSet } from './sprites';
import { BOARD_THEMES, BoardTheme } from './themes';
import {
  AmbientMote,
  CellCoord,
  DockPiece,
  FloatingPopup,
  GamePhase,
  GameSnapshot,
  GemType,
  Particle,
  PieceDef,
  PlacedCell,
  ThemeId,
  WoodColorKey,
} from './types';

interface BoardLayout {
  width: number;
  height: number;
  dpr: number;
  boardX: number;
  boardY: number;
  boardSize: number;
  framePad: number;
  cellSize: number;
  dockY: number;
  dockH: number;
  slotCentersX: [number, number, number];
  slotCenterY: number;
  dockCellScale: number;
}

interface SnapPreview {
  row: number;
  col: number;
  cells: CellCoord[];
  clearRows: number[];
  clearCols: number[];
  clearBoxes: number[]; // 0..8
  clearCellSet: Set<string>;
  bombBlastSet: Set<string>;
}

interface DragState {
  piece: DockPiece;
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  targetX: number;
  targetY: number;
  liftProgress: number;
  snap: SnapPreview | null;
  lastSnapKey: string;
}

const MAX_PARTICLES = 360;
const BEST_SCORE_KEY = 'zenwood_best_score';
const THEME_KEY = 'zenwood_theme';
const JADE_UNLOCK_KEY = 'zenwood_jade_unlocked';
const TOUCH_LIFT_PX = 60;
const STAR_BONUS_POINTS = 150;
const CONFETTI_COLORS = ['#E0A938', '#D98A4E', '#6B9080', '#C86D51', '#5C7AEA', '#F6E2A3', '#FFFFFF'];

export class ZenWoodEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onSnapshot: (snap: GameSnapshot) => void;

  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;

  private layout: BoardLayout = {
    width: 390,
    height: 680,
    dpr: 1,
    boardX: 20,
    boardY: 20,
    boardSize: 350,
    framePad: 10,
    cellSize: 36,
    dockY: 400,
    dockH: 130,
    slotCentersX: [80, 195, 310],
    slotCenterY: 465,
    dockCellScale: 0.52,
  };

  private boardCache: HTMLCanvasElement | null = null;
  private spriteSet: TileSpriteSet | null = null;

  // Theme state
  private themeId: ThemeId = 'classic';
  private jadeUnlocked = false;

  // Game state
  private phase: GamePhase = 'TITLE_MENU';
  private grid: (PlacedCell | null)[][] = [];
  private dock: (DockPiece | null)[] = [null, null, null];
  private nextUid = 1;
  private score = 0;
  private bestScore = 0;
  private isNewBest = false;
  private combo = 0;
  private maxCombo = 0;
  private linesCleared = 0;
  private level = 1;
  private levelProgress = 0;
  private freeRefreshes = 1;
  private secondChanceAvailable = true;
  private traysDealt = 0;

  // Juice & animation state
  private drag: DragState | null = null;
  private hitStopTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private pendingClearFinish = false;
  private particles: Particle[] = [];
  private popups: FloatingPopup[] = [];
  private motes: AmbientMote[] = [];
  private reducedMotion = false;

  // Shockwave rings on big clears / bombs / second chance
  private shockwaves: { x: number; y: number; r: number; maxR: number; life: number; maxLife: number; color: string }[] = [];

  private lastSnapshotHash = '';

  constructor(canvas: HTMLCanvasElement, onSnapshot: (snap: GameSnapshot) => void) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
    this.onSnapshot = onSnapshot;

    try {
      const savedBest = parseInt(localStorage.getItem(BEST_SCORE_KEY) || '0', 10);
      if (Number.isFinite(savedBest) && savedBest > 0) this.bestScore = savedBest;

      const savedJade = localStorage.getItem(JADE_UNLOCK_KEY) === '1';
      this.jadeUnlocked = savedJade;

      const savedTheme = localStorage.getItem(THEME_KEY) as ThemeId | null;
      if (savedTheme === 'classic' || savedTheme === 'walnut' || (savedTheme === 'jade' && savedJade)) {
        this.themeId = savedTheme;
      }
    } catch {
      // Ignore storage failures
    }

    if (typeof window !== 'undefined' && window.matchMedia) {
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    // Pre-allocate pooled particles
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        rotation: 0,
        vRot: 0,
        life: 0,
        maxLife: 1,
        color: '#E0A938',
        shape: 'circle',
        gravity: 220,
        drag: 0.18,
        wobblePhase: 0,
      });
    }

    this.initEmptyGrid();
    this.populateShowcaseBoard();
    this.initAmbientMotes();
    this.bindEvents();
    this.resize();
    this.emitSnapshot(true);
    this.startLoop();
  }

  private get theme(): BoardTheme {
    return BOARD_THEMES[this.themeId];
  }

  private getLevelGoal(lv = this.level): number {
    return 4 + lv;
  }

  public setTheme(id: ThemeId): boolean {
    if (id === 'jade' && !this.jadeUnlocked) return false;
    if (this.themeId === id) return true;
    this.themeId = id;
    try {
      localStorage.setItem(THEME_KEY, id);
    } catch {
      // Ignore storage errors
    }
    this.buildBoardCache();
    audio.playButton();
    this.emitSnapshot(true);
    return true;
  }

  public unlockAndApplyJadeTheme(): void {
    this.jadeUnlocked = true;
    this.themeId = 'jade';
    try {
      localStorage.setItem(JADE_UNLOCK_KEY, '1');
      localStorage.setItem(THEME_KEY, 'jade');
    } catch {
      // Ignore storage errors
    }
    this.buildBoardCache();
    audio.playThemeUnlock();
    this.spawnConfettiBurst(38);
    this.emitSnapshot(true);
  }

  private initEmptyGrid(): void {
    this.grid = Array.from({ length: GRID_SIZE }, () =>
      Array.from({ length: GRID_SIZE }, () => null),
    );
  }

  /** Serene Scandinavian pattern with showcase gems for the live Title Screen board */
  private populateShowcaseBoard(): void {
    this.initEmptyGrid();
    const pattern: [number, number, WoodColorKey, GemType?][] = [
      [1, 1, 'oak'], [1, 2, 'oak'], [2, 1, 'oak'],
      [1, 6, 'sage'], [1, 7, 'sage'], [2, 7, 'sage'],
      [3, 3, 'honey'], [3, 4, 'honey', 'star'], [4, 3, 'honey'], [4, 4, 'honey'],
      [4, 5, 'terracotta'], [5, 5, 'terracotta', 'bomb'], [5, 6, 'terracotta'],
      [6, 2, 'slate'], [6, 3, 'slate'], [7, 2, 'slate'], [7, 3, 'slate'],
      [2, 4, 'sage'], [5, 2, 'oak'], [7, 6, 'honey'], [7, 7, 'honey'],
    ];
    for (const [r, c, color, gem] of pattern) {
      this.grid[r][c] = {
        color,
        bounceTime: 1,
        bounceDelay: 0,
        clearing: false,
        clearDelay: 0,
        clearProgress: 0,
        clearFlash: 0,
        variant: (r * 9 + c) % 5,
        gem,
      };
    }

    this.dock = [
      this.createDockPiece(PIECE_CATALOG[13], 'terracotta', 0, true), // 2x2
      this.createDockPiece(PIECE_CATALOG[18], 'slate', 1, true),      // T-shape
      this.createDockPiece(PIECE_CATALOG[5], 'oak', 2, true),         // corner
    ];
    this.snapDockPiecesToHome();
  }

  private initAmbientMotes(): void {
    this.motes = [];
    for (let i = 0; i < 18; i++) {
      this.motes.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.012,
        vy: -0.008 - Math.random() * 0.012,
        r: 1.5 + Math.random() * 2.5,
        alpha: 0.14 + Math.random() * 0.22,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private createDockPiece(
    def: PieceDef,
    color: WoodColorKey,
    slotIndex: number,
    instant = false,
    gem?: GemType,
  ): DockPiece {
    const cx = this.layout.slotCentersX[slotIndex];
    const cy = this.layout.slotCenterY;
    const gemCellIndex = gem ? Math.floor(def.cells.length / 2) : undefined;
    return {
      uid: this.nextUid++,
      def,
      color,
      slotIndex,
      appearProgress: instant ? 1 : 0,
      x: cx,
      y: instant ? cy : cy + 28,
      scale: instant ? this.layout.dockCellScale : this.layout.dockCellScale * 0.72,
      canFit: true,
      nudgeTimer: 0,
      gem,
      gemCellIndex,
    };
  }

  private snapDockPiecesToHome(): void {
    for (let i = 0; i < 3; i++) {
      const p = this.dock[i];
      if (!p) continue;
      if (this.drag && this.drag.piece === p) continue;
      p.x = this.layout.slotCentersX[i];
      p.y = this.layout.slotCenterY;
      p.scale = this.layout.dockCellScale;
    }
  }

  public startNewGame(): void {
    audio.unlock();
    audio.playShuffle();
    this.phase = 'PLAYING';
    this.score = 0;
    this.isNewBest = false;
    this.combo = 0;
    this.maxCombo = 0;
    this.linesCleared = 0;
    this.level = 1;
    this.levelProgress = 0;
    this.freeRefreshes = 1;
    this.secondChanceAvailable = true;
    this.traysDealt = 0;
    this.drag = null;
    this.hitStopTimer = 0;
    this.shakeTimer = 0;
    this.pendingClearFinish = false;
    this.popups = [];
    this.shockwaves = [];
    this.initEmptyGrid();
    for (const p of this.particles) p.active = false;
    this.dealFreshTray(false);
    this.emitSnapshot(true);
  }

  public setPaused(paused: boolean): void {
    if (paused && this.phase === 'PLAYING') {
      this.drag = null;
      this.phase = 'PAUSED';
      this.emitSnapshot(true);
    } else if (!paused && this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.lastTime = performance.now();
      this.emitSnapshot(true);
    }
  }

  public toggleMute(): boolean {
    const muted = audio.toggleMute();
    this.emitSnapshot(true);
    return muted;
  }

  public useFreeRefresh(): boolean {
    if (this.phase !== 'PLAYING' || this.pendingClearFinish || this.freeRefreshes <= 0) {
      return false;
    }
    this.freeRefreshes -= 1;
    this.performRefresh();
    return true;
  }

  public applyRewardedRefresh(): void {
    if (this.phase !== 'PLAYING') return;
    this.performRefresh();
  }

  private performRefresh(): void {
    audio.playShuffle();
    this.drag = null;
    this.dealFreshTray(true);
    this.spawnFloatingPopup(
      this.layout.boardX + this.layout.boardSize / 2,
      this.layout.dockY + 12,
      'Refreshed!',
      undefined,
      '#6B9080',
      false,
    );
    this.emitSnapshot(true);
  }

  /** Rewarded Ad Second Chance: blasts away the center 3x3 square and resumes gameplay */
  public applySecondChance(): void {
    if (!this.secondChanceAvailable) return;
    this.secondChanceAvailable = false;
    this.phase = 'PLAYING';
    this.drag = null;
    this.pendingClearFinish = false;

    const centerR = 4;
    const centerC = 4;
    const centerX = this.layout.boardX + this.layout.framePad + (centerC + 0.5) * this.layout.cellSize;
    const centerY = this.layout.boardY + this.layout.framePad + (centerR + 0.5) * this.layout.cellSize;

    let clearedAny = 0;
    for (let r = 3; r <= 5; r++) {
      for (let c = 3; c <= 5; c++) {
        const cell = this.grid[r][c];
        if (cell) {
          this.spawnCellBurst(r, c, cell.color, 10, true);
          this.grid[r][c] = null;
          clearedAny++;
        }
      }
    }

    if (clearedAny < 4) {
      for (let r = 2; r <= 6; r++) {
        for (let c = 2; c <= 6; c++) {
          if (Math.abs(r - 4) + Math.abs(c - 4) <= 3 && this.grid[r][c]) {
            const cell = this.grid[r][c]!;
            this.spawnCellBurst(r, c, cell.color, 8, true);
            this.grid[r][c] = null;
            clearedAny++;
          }
        }
      }
    }

    this.updatePiecePlayability();
    const anyFits = this.dock.some((p) => p !== null && p.canFit);
    if (!anyFits) {
      this.dealFreshTray(true);
    }

    audio.playSecondChance();
    this.triggerShake(7, 0.28);
    this.shockwaves.push({
      x: centerX,
      y: centerY,
      r: this.layout.cellSize * 0.4,
      maxR: this.layout.cellSize * 4.4,
      life: 0,
      maxLife: 0.55,
      color: '#E0A938',
    });
    this.spawnFloatingPopup(centerX, centerY, 'Second Chance!', 'Center cleared', this.theme.popupAccentColor, true);
    this.emitSnapshot(true);
  }

  private dealFreshTray(guaranteePlayable: boolean): void {
    this.traysDealt++;
    const pool = PIECE_CATALOG.filter((d) => (d.minScore ?? 0) <= this.score);
    const earlyGame = this.traysDealt <= 2;

    const chosen: PieceDef[] = [];
    for (let i = 0; i < 3; i++) {
      const available = pool.filter((d) => {
        if (chosen.some((c) => c.id === d.id)) return false;
        if (earlyGame && d.cells.length > 5) return false;
        return true;
      });
      const src = available.length > 0 ? available : pool;
      chosen.push(this.weightedPick(src));
    }

    if (guaranteePlayable || this.traysDealt <= 4) {
      const fitsAny = chosen.some((def) => this.canPieceFitAnywhere(def));
      if (!fitsAny) {
        const fitting = PIECE_CATALOG.filter((d) => this.canPieceFitAnywhere(d));
        if (fitting.length > 0) {
          fitting.sort((a, b) => Math.abs(a.cells.length - 3) - Math.abs(b.cells.length - 3));
          const pickPool = fitting.slice(0, Math.min(5, fitting.length));
          chosen[1] = pickPool[Math.floor(Math.random() * pickPool.length)];
        }
      }
    }

    // Decide whether to inlay a Special Bonus Gem (Gold Star or Bomb) on one piece in this tray
    let existingGems = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (this.grid[r][c]?.gem) existingGems++;
      }
    }

    const gems: (GemType | undefined)[] = [undefined, undefined, undefined];
    const shouldSpawnGem =
      existingGems < 3 && (this.traysDealt === 2 ? Math.random() < 0.72 : Math.random() < 0.36);

    if (shouldSpawnGem) {
      const candidateSlots = [0, 1, 2].filter((idx) => chosen[idx].cells.length >= 2);
      const pickSlots = candidateSlots.length > 0 ? candidateSlots : [0, 1, 2];
      const slot = pickSlots[Math.floor(Math.random() * pickSlots.length)];
      gems[slot] = Math.random() < 0.56 ? 'star' : 'bomb';
    }

    const colorDeck = [...WOOD_COLOR_KEYS].sort(() => Math.random() - 0.5);
    this.dock = chosen.map((def, i) =>
      this.createDockPiece(def, colorDeck[i % colorDeck.length], i, false, gems[i]),
    );
    this.updatePiecePlayability();
  }

  private weightedPick(list: PieceDef[]): PieceDef {
    let total = 0;
    for (const item of list) total += item.weight;
    let r = Math.random() * total;
    for (const item of list) {
      r -= item.weight;
      if (r <= 0) return item;
    }
    return list[list.length - 1];
  }

  private canPlaceAt(def: PieceDef, row: number, col: number): boolean {
    for (const cell of def.cells) {
      const rr = row + cell.r;
      const cc = col + cell.c;
      if (rr < 0 || rr >= GRID_SIZE || cc < 0 || cc >= GRID_SIZE) return false;
      const existing = this.grid[rr][cc];
      if (existing && !existing.clearing) return false;
    }
    return true;
  }

  private canPieceFitAnywhere(def: PieceDef): boolean {
    for (let r = 0; r <= GRID_SIZE - def.rows; r++) {
      for (let c = 0; c <= GRID_SIZE - def.cols; c++) {
        if (this.canPlaceAt(def, r, c)) return true;
      }
    }
    return false;
  }

  private updatePiecePlayability(): void {
    for (const p of this.dock) {
      if (!p) continue;
      p.canFit = this.canPieceFitAnywhere(p.def);
    }
  }

  private checkGameOver(): void {
    if (this.phase !== 'PLAYING' || this.pendingClearFinish) return;
    this.updatePiecePlayability();
    const remaining = this.dock.filter((p): p is DockPiece => p !== null);
    if (remaining.length === 0) return;
    const anyFits = remaining.some((p) => p.canFit);
    if (!anyFits) {
      this.phase = 'GAME_OVER';
      this.drag = null;
      audio.playGameOver();
      this.emitSnapshot(true);
    }
  }

  private computeClearsWithHypothetical(
    hypoCells: CellCoord[],
    hypoGem?: { r: number; c: number; gem: GemType },
  ): {
    clearRows: number[];
    clearCols: number[];
    clearBoxes: number[];
    clearCellSet: Set<string>;
    bombBlastSet: Set<string>;
  } {
    const hypoSet = new Set<string>();
    for (const cell of hypoCells) {
      hypoSet.add(`${cell.r},${cell.c}`);
    }
    const isFilled = (r: number, c: number) => {
      if (hypoSet.has(`${r},${c}`)) return true;
      const g = this.grid[r][c];
      return g !== null && !g.clearing;
    };

    const clearRows: number[] = [];
    const clearCols: number[] = [];
    const clearBoxes: number[] = [];
    const clearCellSet = new Set<string>();

    for (let r = 0; r < GRID_SIZE; r++) {
      let full = true;
      for (let c = 0; c < GRID_SIZE; c++) {
        if (!isFilled(r, c)) {
          full = false;
          break;
        }
      }
      if (full) {
        clearRows.push(r);
        for (let c = 0; c < GRID_SIZE; c++) clearCellSet.add(`${r},${c}`);
      }
    }

    for (let c = 0; c < GRID_SIZE; c++) {
      let full = true;
      for (let r = 0; r < GRID_SIZE; r++) {
        if (!isFilled(r, c)) {
          full = false;
          break;
        }
      }
      if (full) {
        clearCols.push(c);
        for (let r = 0; r < GRID_SIZE; r++) clearCellSet.add(`${r},${c}`);
      }
    }

    for (let b = 0; b < 9; b++) {
      const br = Math.floor(b / 3) * BOX_SIZE;
      const bc = (b % 3) * BOX_SIZE;
      let full = true;
      for (let r = br; r < br + BOX_SIZE; r++) {
        for (let c = bc; c < bc + BOX_SIZE; c++) {
          if (!isFilled(r, c)) {
            full = false;
            break;
          }
        }
        if (!full) break;
      }
      if (full) {
        clearBoxes.push(b);
        for (let r = br; r < br + BOX_SIZE; r++) {
          for (let c = bc; c < bc + BOX_SIZE; c++) {
            clearCellSet.add(`${r},${c}`);
          }
        }
      }
    }

    // Preview 3x3 blast radii if any bomb sits inside a completing clear
    const bombBlastSet = new Set<string>();
    const visitedBombs = new Set<string>();
    const queue = Array.from(clearCellSet);
    while (queue.length > 0) {
      const key = queue.shift()!;
      if (visitedBombs.has(key)) continue;
      const [rStr, cStr] = key.split(',');
      const r = Number(rStr);
      const c = Number(cStr);
      const isHypoBomb = hypoGem && hypoGem.r === r && hypoGem.c === c && hypoGem.gem === 'bomb';
      const cellGem = this.grid[r]?.[c]?.gem;
      if (isHypoBomb || cellGem === 'bomb') {
        visitedBombs.add(key);
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
            const nKey = `${nr},${nc}`;
            bombBlastSet.add(nKey);
            if (!clearCellSet.has(nKey) && this.grid[nr][nc]?.gem === 'bomb') {
              queue.push(nKey);
            }
          }
        }
      }
    }

    return { clearRows, clearCols, clearBoxes, clearCellSet, bombBlastSet };
  }

  private placePiece(piece: DockPiece, row: number, col: number): void {
    const { def, color, gem, gemCellIndex } = piece;

    def.cells.forEach((cell, idx) => {
      const rr = row + cell.r;
      const cc = col + cell.c;
      this.grid[rr][cc] = {
        color,
        bounceTime: 0,
        bounceDelay: idx * 0.018,
        clearing: false,
        clearDelay: 0,
        clearProgress: 0,
        clearFlash: 0,
        variant: (rr * 7 + cc * 3) % 5,
        gem: gem && idx === gemCellIndex ? gem : undefined,
      };
      this.spawnPlacementDust(rr, cc, color);
    });

    this.dock[piece.slotIndex] = null;

    audio.playDrop(def.cells.length);
    this.addScore(def.cells.length);

    // Check line / column / 3x3 box clears + chain gem triggers
    const { clearRows, clearCols, clearBoxes, clearCellSet } = this.computeClearsWithHypothetical([]);
    const clearedGroups = clearRows.length + clearCols.length + clearBoxes.length;

    if (clearedGroups > 0) {
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.linesCleared += clearedGroups;

      // Expand clears using BFS for Bomb 3x3 blasts and collect Star bonuses!
      const finalClearMap = new Map<string, { r: number; c: number; isBlast: boolean }>();
      const queue: { r: number; c: number; isBlast: boolean }[] = [];

      clearCellSet.forEach((key) => {
        const [rStr, cStr] = key.split(',');
        const r = Number(rStr);
        const c = Number(cStr);
        finalClearMap.set(key, { r, c, isBlast: false });
        queue.push({ r, c, isBlast: false });
      });

      const starPositions: CellCoord[] = [];
      const bombPositions: CellCoord[] = [];
      const processedGems = new Set<string>();
      let blastDestroyedExtra = 0;

      while (queue.length > 0) {
        const item = queue.shift()!;
        const key = `${item.r},${item.c}`;
        const cell = this.grid[item.r][item.c];
        if (!cell || !cell.gem || processedGems.has(key)) continue;

        processedGems.add(key);
        if (cell.gem === 'star') {
          starPositions.push({ r: item.r, c: item.c });
        } else if (cell.gem === 'bomb') {
          bombPositions.push({ r: item.r, c: item.c });
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = item.r + dr;
              const nc = item.c + dc;
              if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
              const target = this.grid[nr][nc];
              if (!target) continue;
              const nKey = `${nr},${nc}`;
              if (!finalClearMap.has(nKey)) {
                finalClearMap.set(nKey, { r: nr, c: nc, isBlast: true });
                queue.push({ r: nr, c: nc, isBlast: true });
                blastDestroyedExtra++;
              }
            }
          }
        }
      }

      const coords = Array.from(finalClearMap.values());
      let sumX = 0;
      let sumY = 0;
      for (const entry of coords) {
        sumX += this.layout.boardX + this.layout.framePad + (entry.c + 0.5) * this.layout.cellSize;
        sumY += this.layout.boardY + this.layout.framePad + (entry.r + 0.5) * this.layout.cellSize;
      }
      const avgX = sumX / coords.length;
      const avgY = sumY / coords.length;

      coords.sort((a, b) => {
        const ax = this.layout.boardX + this.layout.framePad + (a.c + 0.5) * this.layout.cellSize;
        const ay = this.layout.boardY + this.layout.framePad + (a.r + 0.5) * this.layout.cellSize;
        const bx = this.layout.boardX + this.layout.framePad + (b.c + 0.5) * this.layout.cellSize;
        const by = this.layout.boardY + this.layout.framePad + (b.r + 0.5) * this.layout.cellSize;
        return Math.hypot(ax - avgX, ay - avgY) - Math.hypot(bx - avgX, by - avgY);
      });

      const highStreak = this.combo >= 2;
      coords.forEach((entry, idx) => {
        const cell = this.grid[entry.r][entry.c];
        if (!cell) return;
        cell.clearing = true;
        cell.blastCleared = entry.isBlast;
        cell.clearDelay = Math.min(0.16, idx * 0.011);
        cell.clearProgress = 0;
        cell.clearFlash = 1;
        this.spawnCellBurst(
          entry.r,
          entry.c,
          cell.color,
          entry.isBlast ? 10 : highStreak ? 10 : 6,
          highStreak || entry.isBlast,
          entry.isBlast,
        );
      });

      // Score formula
      const uniqueCount = coords.length;
      const multiBonus = clearedGroups > 1 ? (clearedGroups - 1) * 24 : 0;
      const comboMult = this.combo >= 2 ? 1 + (this.combo - 1) * 0.45 : 1;
      const bombExtraPoints = blastDestroyedExtra * 12;
      const clearPoints = Math.round(
        (uniqueCount * 3 + clearedGroups * 12 + multiBonus + bombExtraPoints) * comboMult,
      );
      this.addScore(clearPoints);

      // Slow-motion 80ms hit-stop + gentle board shake + shockwave
      this.hitStopTimer = this.reducedMotion ? 0 : 0.08;
      this.pendingClearFinish = true;

      const shakeStrength = Math.min(
        11,
        3.2 + clearedGroups * 1.6 + (this.combo - 1) * 1.15 + bombPositions.length * 3.0,
      );
      this.triggerShake(shakeStrength, 0.24 + clearedGroups * 0.04 + (bombPositions.length > 0 ? 0.08 : 0));

      this.shockwaves.push({
        x: avgX,
        y: avgY,
        r: this.layout.cellSize * 0.35,
        maxR: this.layout.cellSize * (2.2 + clearedGroups * 0.65),
        life: 0,
        maxLife: 0.46,
        color: this.combo >= 2 ? '#E8B647' : '#D98A4E',
      });

      audio.playClear(clearedGroups, this.combo);

      // Trigger Gold Star Bonus popups & chimes
      if (starPositions.length > 0) {
        const totalStarBonus = starPositions.length * STAR_BONUS_POINTS;
        this.addScore(totalStarBonus);
        audio.playStarBonus();
        for (const sp of starPositions) {
          const sx = this.layout.boardX + this.layout.framePad + (sp.c + 0.5) * this.layout.cellSize;
          const sy = this.layout.boardY + this.layout.framePad + (sp.r + 0.5) * this.layout.cellSize;
          this.spawnCellBurst(sp.r, sp.c, 'honey', 14, true, false);
          this.shockwaves.push({
            x: sx,
            y: sy,
            r: this.layout.cellSize * 0.2,
            maxR: this.layout.cellSize * 2.1,
            life: 0,
            maxLife: 0.5,
            color: '#F5C453',
          });
          this.spawnFloatingPopup(sx, sy - 18, 'Star Bonus!', `+${STAR_BONUS_POINTS}`, '#E89B14', true);
        }
      }

      // Trigger Bomb Blast popups, shockwaves & audio
      if (bombPositions.length > 0) {
        audio.playBombBlast();
        for (const bp of bombPositions) {
          const bx = this.layout.boardX + this.layout.framePad + (bp.c + 0.5) * this.layout.cellSize;
          const by = this.layout.boardY + this.layout.framePad + (bp.r + 0.5) * this.layout.cellSize;
          this.shockwaves.push({
            x: bx,
            y: by,
            r: this.layout.cellSize * 0.25,
            maxR: this.layout.cellSize * 2.85,
            life: 0,
            maxLife: 0.5,
            color: '#E06E3A',
          });
          this.spawnFloatingPopup(bx, by - 14, 'Boom!', '3×3 Blast', '#D65A31', true);
        }
      }

      // Primary clear / streak popup
      let label = 'Great!';
      if (this.combo >= 4) label = `Streak ${this.combo}×!`;
      else if (this.combo === 3) label = 'Combo 3×!';
      else if (this.combo === 2) label = 'Combo 2×!';
      else if (clearedGroups >= 3) label = 'Brilliant!';
      else if (clearedGroups === 2) label = 'Wonderful!';
      else if (clearBoxes.length > 0 && clearRows.length === 0 && clearCols.length === 0) label = 'Clean Box!';

      // Offset main popup slightly if star or bomb already drew at the center
      const yOffset = starPositions.length > 0 || bombPositions.length > 0 ? -44 : -10;
      this.spawnFloatingPopup(
        avgX,
        Math.max(this.layout.boardY + 46, Math.min(this.layout.boardY + this.layout.boardSize - 32, avgY + yOffset)),
        label,
        `+${clearPoints}`,
        this.combo >= 2 || clearedGroups >= 2 ? this.theme.popupAccentColor : this.theme.popupDefaultColor,
        this.combo >= 2 || clearedGroups >= 2,
      );

      // Advance Level / Milestone progress bar
      this.advanceLevel(clearedGroups);
    } else {
      this.combo = 0;

      if (def.cells.length >= 4) {
        const cx = this.layout.boardX + this.layout.framePad + (col + def.cols / 2) * this.layout.cellSize;
        const cy = this.layout.boardY + this.layout.framePad + (row + def.rows / 2) * this.layout.cellSize;
        this.spawnFloatingPopup(cx, cy, `+${def.cells.length}`, undefined, this.theme.popupDefaultColor, false);
      }

      this.afterMoveCheck();
    }

    this.emitSnapshot(true);
  }

  private advanceLevel(clearedLines: number): void {
    this.levelProgress += clearedLines;
    let leveledUp = false;
    while (this.levelProgress >= this.getLevelGoal(this.level)) {
      this.levelProgress -= this.getLevelGoal(this.level);
      this.level += 1;
      leveledUp = true;
      const bonus = 50 * this.level;
      this.addScore(bonus);
      this.spawnFloatingPopup(
        this.layout.boardX + this.layout.boardSize / 2,
        this.layout.boardY + 62,
        `Level ${this.level}!`,
        `Milestone +${bonus}`,
        this.theme.popupAccentColor,
        true,
      );
    }
    if (leveledUp) {
      audio.playLevelUp();
      this.spawnConfettiBurst(64);
    }
  }

  private afterMoveCheck(): void {
    const emptyDock = this.dock.every((p) => p === null);
    if (emptyDock) {
      this.dealFreshTray(false);
      audio.playShuffle();
    } else {
      this.updatePiecePlayability();
    }

    let remainingBlocks = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (this.grid[r][c]) remainingBlocks++;
      }
    }
    if (remainingBlocks === 0 && this.linesCleared > 0) {
      this.addScore(180);
      audio.playSecondChance();
      this.spawnConfettiBurst(48);
      this.spawnFloatingPopup(
        this.layout.boardX + this.layout.boardSize / 2,
        this.layout.boardY + this.layout.boardSize / 2,
        'Pure Zen!',
        '+180',
        this.theme.popupAccentColor,
        true,
      );
    }

    this.checkGameOver();
    this.emitSnapshot(true);
  }

  private addScore(delta: number): void {
    this.score += delta;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.isNewBest = true;
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
      } catch {
        // Ignore storage error
      }
    }
  }

  private triggerShake(intensity: number, duration: number): void {
    if (this.reducedMotion) return;
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private spawnParticle(p: Partial<Particle> & { x: number; y: number }): void {
    for (let i = 0; i < this.particles.length; i++) {
      const slot = this.particles[i];
      if (!slot.active) {
        slot.active = true;
        slot.x = p.x;
        slot.y = p.y;
        slot.vx = p.vx ?? 0;
        slot.vy = p.vy ?? 0;
        slot.size = p.size ?? 4;
        slot.rotation = p.rotation ?? Math.random() * Math.PI * 2;
        slot.vRot = p.vRot ?? (Math.random() - 0.5) * 8;
        slot.life = 0;
        slot.maxLife = p.maxLife ?? 0.55;
        slot.color = p.color ?? '#E0A938';
        slot.shape = p.shape ?? 'circle';
        slot.gravity = p.gravity ?? 260;
        slot.drag = p.drag ?? 0.18;
        slot.wobblePhase = p.wobblePhase ?? Math.random() * Math.PI * 2;
        return;
      }
    }
  }

  /** Celebratory fluttering confetti burst on Level Up / Theme Unlock */
  private spawnConfettiBurst(count: number): void {
    if (this.reducedMotion) return;
    const cx = this.layout.boardX + this.layout.boardSize / 2;
    const cy = this.layout.boardY + this.layout.boardSize * 0.25;
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
      const spd = 140 + Math.random() * 260;
      this.spawnParticle({
        x: cx + (Math.random() - 0.5) * this.layout.boardSize * 0.65,
        y: cy + (Math.random() - 0.5) * 40,
        vx: Math.cos(ang) * spd + (Math.random() - 0.5) * 80,
        vy: Math.sin(ang) * spd - 60,
        size: 6 + Math.random() * 5,
        maxLife: 1.45 + Math.random() * 0.85,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        shape: 'confetti',
        gravity: 210,
        drag: 0.45,
        vRot: (Math.random() - 0.5) * 14,
      });
    }
  }

  private spawnPlacementDust(row: number, col: number, color: WoodColorKey): void {
    if (this.reducedMotion) return;
    const cx = this.layout.boardX + this.layout.framePad + (col + 0.5) * this.layout.cellSize;
    const cy = this.layout.boardY + this.layout.framePad + (row + 0.5) * this.layout.cellSize;
    const pal = WOOD_PALETTES[color];
    for (let i = 0; i < 3; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 28 + Math.random() * 52;
      this.spawnParticle({
        x: cx + (Math.random() - 0.5) * this.layout.cellSize * 0.65,
        y: cy + (Math.random() - 0.5) * this.layout.cellSize * 0.65,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 12,
        size: 2.2 + Math.random() * 2.4,
        maxLife: 0.28 + Math.random() * 0.16,
        color: i === 0 ? '#FFF6E0' : pal.topLight,
        shape: 'circle',
        gravity: 90,
      });
    }
  }

  private spawnCellBurst(
    row: number,
    col: number,
    color: WoodColorKey,
    count: number,
    goldenBoost: boolean,
    isBlast = false,
  ): void {
    if (this.reducedMotion) return;
    const cx = this.layout.boardX + this.layout.framePad + (col + 0.5) * this.layout.cellSize;
    const cy = this.layout.boardY + this.layout.framePad + (row + 0.5) * this.layout.cellSize;
    const pal = WOOD_PALETTES[color];
    const goldPalette = ['#F4C95D', '#FFE8A3', '#E0A938', '#FFF7DF'];
    const blastPalette = ['#F28C38', '#E05A38', '#FFD06B', '#6E5042'];

    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (isBlast ? 115 : 75) + Math.random() * (isBlast ? 235 : 195);
      const colors = isBlast
        ? blastPalette
        : goldenBoost && Math.random() < 0.72
          ? goldPalette
          : Math.random() < 0.52
            ? goldPalette
            : pal.particleColors;
      const shapeRoll = Math.random();
      const shape: Particle['shape'] =
        shapeRoll < 0.35 ? 'spark' : shapeRoll < 0.68 ? 'square' : shapeRoll < 0.88 ? 'circle' : 'shard';

      this.spawnParticle({
        x: cx + (Math.random() - 0.5) * this.layout.cellSize * 0.5,
        y: cy + (Math.random() - 0.5) * this.layout.cellSize * 0.5,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 85 - Math.random() * 45,
        size: shape === 'spark' ? 4 + Math.random() * 4.5 : 3.2 + Math.random() * 4.2,
        maxLife: 0.48 + Math.random() * 0.42,
        color: colors[Math.floor(Math.random() * colors.length)],
        shape,
        gravity: shape === 'spark' ? 160 : 340,
      });
    }
  }

  private spawnFloatingPopup(
    x: number,
    y: number,
    text: string,
    subtext: string | undefined,
    color: string,
    isAccent: boolean,
  ): void {
    const clampedX = Math.max(82, Math.min(this.layout.width - 82, x));
    this.popups.push({
      x: clampedX,
      y,
      vy: isAccent ? -48 : -38,
      text,
      subtext,
      color,
      strokeColor: this.theme.popupStroke,
      scale: 0.5,
      life: 0,
      maxLife: isAccent ? 1.18 : 0.78,
      isAccent,
    });
  }

  // ===== Resize & Offscreen Board Caching =====

  public resize = (): void => {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const width = Math.max(260, Math.floor(rect.width));
    const height = Math.max(360, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;

    const sideMargin = Math.max(12, Math.min(28, width * 0.04));
    const topMargin = Math.max(6, Math.min(18, height * 0.015));
    const bottomMargin = Math.max(8, Math.min(16, height * 0.018));

    const targetDockH = Math.max(106, Math.min(166, height * 0.225));
    const midGap = Math.max(12, Math.min(26, height * 0.028));

    const maxBoardW = width - sideMargin * 2;
    const maxBoardH = height - topMargin - targetDockH - midGap - bottomMargin;
    const maxStudioBoard = 510;
    const boardSize = Math.floor(Math.max(230, Math.min(maxBoardW, maxBoardH, maxStudioBoard)));

    const framePad = Math.max(8, Math.round(boardSize * 0.028));
    const innerSize = boardSize - framePad * 2;
    const cellSize = innerSize / GRID_SIZE;
    const exactBoardSize = cellSize * GRID_SIZE + framePad * 2;

    const totalStackH = exactBoardSize + midGap + targetDockH;
    const stackTop = Math.max(topMargin, Math.round((height - totalStackH) / 2));

    const boardX = Math.round((width - exactBoardSize) / 2);
    const boardY = stackTop;
    const dockY = boardY + exactBoardSize + midGap;
    const dockW = exactBoardSize;
    const slotW = dockW / 3;
    const slotCentersX: [number, number, number] = [
      boardX + slotW * 0.5,
      boardX + slotW * 1.5,
      boardX + slotW * 2.5,
    ];
    const slotCenterY = dockY + targetDockH * 0.5;
    const dockCellScale = Math.max(0.42, Math.min(0.62, (Math.min(slotW * 0.8, targetDockH * 0.82) / 5) / cellSize));

    this.layout = {
      width,
      height,
      dpr,
      boardX,
      boardY,
      boardSize: exactBoardSize,
      framePad,
      cellSize,
      dockY,
      dockH: targetDockH,
      slotCentersX,
      slotCenterY,
      dockCellScale,
    };

    this.spriteSet = buildTileSpriteSet(cellSize, dpr);
    this.buildBoardCache();
    this.snapDockPiecesToHome();
  };

  /** Pre-render the carved recessed wood board using the active theme */
  private buildBoardCache(): void {
    const { boardSize, framePad, cellSize, dpr } = this.layout;
    const t = this.theme;
    const margin = 26;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil((boardSize + margin * 2) * dpr);
    canvas.height = Math.ceil((boardSize + margin * 2) * dpr);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);

    const bx = margin;
    const by = margin;
    const outerRadius = Math.max(16, Math.round(framePad * 1.75));

    // Elevated tray shadow
    ctx.save();
    ctx.shadowColor = t.frameShadow;
    ctx.shadowBlur = 24;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 12;
    roundedRectPath(ctx, bx, by, boardSize, boardSize, outerRadius);
    ctx.fillStyle = t.frameShadowFill;
    ctx.fill();
    ctx.restore();

    // Outer solid wood chamfer frame
    const frameGrad = ctx.createLinearGradient(bx, by, bx, by + boardSize);
    frameGrad.addColorStop(0, t.frameGradTop);
    frameGrad.addColorStop(0.5, t.frameGradMid);
    frameGrad.addColorStop(1, t.frameGradBot);
    ctx.save();
    roundedRectPath(ctx, bx, by, boardSize, boardSize, outerRadius);
    ctx.fillStyle = frameGrad;
    ctx.fill();
    ctx.clip();

    // Organic wood grain along outer timber frame
    for (let i = 0; i < 16; i++) {
      const gy = by + (boardSize * (i + 0.5)) / 16;
      ctx.beginPath();
      for (let px = 0; px <= boardSize; px += 12) {
        const wave = Math.sin(px * 0.025 + i * 1.7) * 2.2;
        if (px === 0) ctx.moveTo(bx + px, gy + wave);
        else ctx.lineTo(bx + px, gy + wave);
      }
      ctx.strokeStyle = i % 2 === 0 ? t.frameGrainDark : t.frameGrainLight;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.restore();

    // Crisp rim highlights
    roundedRectPath(ctx, bx + 0.75, by + 0.75, boardSize - 1.5, boardSize - 1.5, outerRadius - 0.5);
    ctx.strokeStyle = t.frameHighlight;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    roundedRectPath(ctx, bx + 0.25, by + 0.25, boardSize - 0.5, boardSize - 0.5, outerRadius);
    ctx.strokeStyle = t.frameBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Recessed inner playfield well
    const innerX = bx + framePad;
    const innerY = by + framePad;
    const innerSize = cellSize * GRID_SIZE;
    const innerRadius = Math.max(10, outerRadius - framePad * 0.55);

    ctx.save();
    roundedRectPath(ctx, innerX, innerY, innerSize, innerSize, innerRadius);
    ctx.fillStyle = t.wellBase;
    ctx.fill();
    ctx.clip();

    const gap = Math.max(1.5, cellSize * 0.055);
    const cw = cellSize - gap * 2;
    const ch = cellSize - gap * 2;
    const cellR = Math.max(4, Math.min(9, cw * 0.19));

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const boxRow = Math.floor(r / BOX_SIZE);
        const boxCol = Math.floor(c / BOX_SIZE);
        const isDarkBox = (boxRow + boxCol) % 2 === 1;

        const cx = innerX + c * cellSize + gap;
        const cy = innerY + r * cellSize + gap;

        const cellGrad = ctx.createLinearGradient(cx, cy, cx, cy + ch);
        if (isDarkBox) {
          cellGrad.addColorStop(0, t.cellDarkTop);
          cellGrad.addColorStop(0.55, t.cellDarkMid);
          cellGrad.addColorStop(1, t.cellDarkBot);
        } else {
          cellGrad.addColorStop(0, t.cellLightTop);
          cellGrad.addColorStop(0.55, t.cellLightMid);
          cellGrad.addColorStop(1, t.cellLightBot);
        }
        roundedRectPath(ctx, cx, cy, cw, ch, cellR);
        ctx.fillStyle = cellGrad;
        ctx.fill();

        ctx.save();
        roundedRectPath(ctx, cx, cy, cw, ch, cellR);
        ctx.clip();
        ctx.strokeStyle = t.cellInnerShadow;
        ctx.lineWidth = 2.2;
        roundedRectPath(ctx, cx + 0.5, cy + 1.0, cw, ch, cellR);
        ctx.stroke();

        ctx.strokeStyle = t.cellCatchlight;
        ctx.lineWidth = 1.4;
        roundedRectPath(ctx, cx - 0.5, cy - 0.75, cw, ch, cellR);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Subtle 3x3 quadrant hairline boundaries
    ctx.strokeStyle = t.boxLine;
    ctx.lineWidth = 1.2;
    for (let i = 1; i < 3; i++) {
      const lx = innerX + i * BOX_SIZE * cellSize;
      ctx.beginPath();
      ctx.moveTo(lx, innerY);
      ctx.lineTo(lx, innerY + innerSize);
      ctx.stroke();

      const ly = innerY + i * BOX_SIZE * cellSize;
      ctx.beginPath();
      ctx.moveTo(innerX, ly);
      ctx.lineTo(innerX + innerSize, ly);
      ctx.stroke();
    }

    roundedRectPath(ctx, innerX, innerY, innerSize, innerSize, innerRadius);
    ctx.strokeStyle = t.wellLipShadow;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    this.boardCache = canvas;
  }

  // ===== Pointer Events (Touch & Mouse Drag with 60px Finger Offset) =====

  private getCanvasPoint(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  private getDragTargetCoords(x: number, y: number, pointerType: string, piece: DockPiece): { tx: number; ty: number } {
    if (pointerType === 'touch') {
      const extraHalf = piece.def.rows * this.layout.cellSize * 0.25;
      return { tx: x, ty: y - TOUCH_LIFT_PX - extraHalf };
    }
    return { tx: x, ty: y - 8 };
  }

  private computeSnapPreview(piece: DockPiece, centerX: number, centerY: number): SnapPreview | null {
    const { boardX, boardY, framePad, cellSize } = this.layout;
    const innerX = boardX + framePad;
    const innerY = boardY + framePad;

    const pieceW = piece.def.cols * cellSize;
    const pieceH = piece.def.rows * cellSize;
    const topLeftX = centerX - pieceW / 2;
    const topLeftY = centerY - pieceH / 2;

    const col = Math.round((topLeftX - innerX) / cellSize);
    const row = Math.round((topLeftY - innerY) / cellSize);

    if (
      col < -1 ||
      row < -1 ||
      col > GRID_SIZE - piece.def.cols + 1 ||
      row > GRID_SIZE - piece.def.rows + 1
    ) {
      return null;
    }

    if (!this.canPlaceAt(piece.def, row, col)) return null;

    const cells: CellCoord[] = piece.def.cells.map((c) => ({ r: row + c.r, c: col + c.c }));
    const hypoGem =
      piece.gem && piece.gemCellIndex !== undefined
        ? {
            r: row + piece.def.cells[piece.gemCellIndex].r,
            c: col + piece.def.cells[piece.gemCellIndex].c,
            gem: piece.gem,
          }
        : undefined;
    const { clearRows, clearCols, clearBoxes, clearCellSet, bombBlastSet } =
      this.computeClearsWithHypothetical(cells, hypoGem);
    return { row, col, cells, clearRows, clearCols, clearBoxes, clearCellSet, bombBlastSet };
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'PLAYING' || this.pendingClearFinish || this.drag) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    audio.unlock();
    const { x, y } = this.getCanvasPoint(e);

    const slotW = this.layout.boardSize / 3;
    const hitTop = this.layout.dockY - 18;
    const hitBottom = this.layout.dockY + this.layout.dockH + 22;
    if (y < hitTop || y > hitBottom) return;

    let bestSlot = -1;
    let bestDist = Infinity;
    for (let i = 0; i < 3; i++) {
      const piece = this.dock[i];
      if (!piece) continue;
      const dx = Math.abs(x - this.layout.slotCentersX[i]);
      if (dx <= slotW * 0.6 && dx < bestDist) {
        bestDist = dx;
        bestSlot = i;
      }
    }

    if (bestSlot === -1) return;
    const piece = this.dock[bestSlot];
    if (!piece) return;

    if (!piece.canFit) {
      piece.nudgeTimer = 0.28;
      audio.playInvalid();
      return;
    }

    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    const { tx, ty } = this.getDragTargetCoords(x, y, e.pointerType, piece);
    this.drag = {
      piece,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: x,
      startY: y,
      currentX: piece.x,
      currentY: piece.y,
      targetX: tx,
      targetY: ty,
      liftProgress: 0,
      snap: null,
      lastSnapKey: '',
    };

    audio.playPickup();
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.drag || this.drag.pointerId !== e.pointerId) return;
    const { x, y } = this.getCanvasPoint(e);
    const { tx, ty } = this.getDragTargetCoords(x, y, this.drag.pointerType, this.drag.piece);
    this.drag.targetX = tx;
    this.drag.targetY = ty;
    this.drag.snap = this.computeSnapPreview(this.drag.piece, tx, ty);

    const snapKey = this.drag.snap ? `${this.drag.snap.row},${this.drag.snap.col}` : '';
    if (snapKey !== this.drag.lastSnapKey) {
      this.drag.lastSnapKey = snapKey;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.drag || this.drag.pointerId !== e.pointerId) return;
    const drag = this.drag;
    this.drag = null;

    try {
      if (this.canvas.hasPointerCapture(e.pointerId)) {
        this.canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    const snap = this.computeSnapPreview(drag.piece, drag.targetX, drag.targetY);
    if (snap) {
      this.placePiece(drag.piece, snap.row, snap.col);
    } else {
      drag.piece.x = drag.currentX;
      drag.piece.y = drag.currentY;
      drag.piece.scale = 1.04;
      audio.playInvalid();
    }
  };

  private onWindowBlur = (): void => {
    if (!this.drag) return;
    const d = this.drag;
    this.drag = null;
    d.piece.x = d.currentX;
    d.piece.y = d.currentY;
    d.piece.scale = 1.02;
  };

  private bindEvents(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('resize', this.resize);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('resize', this.resize);
  }

  // ===== Simulation Loop =====

  private startLoop(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    this.elapsed += dt;

    for (const m of this.motes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.y < -0.04) {
        m.y = 1.04;
        m.x = Math.random();
      }
      if (m.x < -0.04) m.x = 1.04;
      if (m.x > 1.04) m.x = -0.04;
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt * 0.4);
      return;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }

    let stillClearing = false;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const cell = this.grid[r][c];
        if (!cell) continue;

        if (cell.bounceDelay > 0) {
          cell.bounceDelay = Math.max(0, cell.bounceDelay - dt);
        } else if (cell.bounceTime < 1) {
          cell.bounceTime = Math.min(1, cell.bounceTime + dt * 4.2);
        }

        if (cell.clearing) {
          stillClearing = true;
          cell.clearFlash = Math.max(0, cell.clearFlash - dt * 3.8);
          if (cell.clearDelay > 0) {
            cell.clearDelay = Math.max(0, cell.clearDelay - dt);
          } else {
            cell.clearProgress += dt * 4.8;
            if (cell.clearProgress >= 1) {
              this.grid[r][c] = null;
            }
          }
        }
      }
    }

    if (this.pendingClearFinish && !stillClearing) {
      this.pendingClearFinish = false;
      this.afterMoveCheck();
    }

    for (let i = 0; i < 3; i++) {
      const p = this.dock[i];
      if (!p) continue;
      if (p.nudgeTimer > 0) p.nudgeTimer = Math.max(0, p.nudgeTimer - dt);
      if (this.drag && this.drag.piece === p) continue;

      if (p.appearProgress < 1) {
        p.appearProgress = Math.min(1, p.appearProgress + dt * 3.6);
      }

      const homeX = this.layout.slotCentersX[i];
      const homeY = this.layout.slotCenterY;
      const targetScale = this.layout.dockCellScale * (p.appearProgress < 1 ? this.easeOutBack(p.appearProgress) : 1);
      const lerpFactor = 1 - Math.exp(-16 * dt);
      p.x += (homeX - p.x) * lerpFactor;
      p.y += (homeY - p.y) * lerpFactor;
      p.scale += (targetScale - p.scale) * lerpFactor;
    }

    if (this.drag) {
      const d = this.drag;
      d.liftProgress = Math.min(1, d.liftProgress + dt * 11);
      const followRate = 1 - Math.exp(-26 * dt);
      d.currentX += (d.targetX - d.currentX) * followRate;
      d.currentY += (d.targetY - d.currentY) * followRate;
      d.piece.x = d.currentX;
      d.piece.y = d.currentY;
      const targetScale = 1.08;
      d.piece.scale += (targetScale - d.piece.scale) * followRate;
      d.snap = this.computeSnapPreview(d.piece, d.targetX, d.targetY);
    }

    // Update particles (including fluttering confetti)
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      if (p.shape === 'confetti') {
        p.vx += Math.sin(this.elapsed * 7 + p.wobblePhase) * 32 * dt;
      }
      p.vy += p.gravity * dt;
      p.vx *= Math.pow(p.drag, dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.shockwaves.splice(i, 1);
      } else {
        const t = s.life / s.maxLife;
        s.r = s.maxR * (1 - Math.pow(1 - t, 3));
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life += dt;
      if (pop.life >= pop.maxLife) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= Math.pow(0.24, dt);
      const t = Math.min(1, pop.life / 0.22);
      pop.scale = this.easeOutBack(t);
    }
  }

  private easeOutBack(t: number): number {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  // ===== Rendering =====

  private render(): void {
    const ctx = this.ctx;
    const { width, height, dpr, boardX, boardY, framePad, cellSize } = this.layout;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    this.renderAmbientMotes(ctx);

    let sx = 0;
    let sy = 0;
    if (this.shakeTimer > 0) {
      const decay = this.shakeTimer / 0.28;
      sx = (Math.random() - 0.5) * 2 * this.shakeIntensity * Math.min(1, decay);
      sy = (Math.random() - 0.5) * 2 * this.shakeIntensity * Math.min(1, decay);
    }

    ctx.save();
    ctx.translate(sx, sy);

    if (this.boardCache) {
      const margin = 26;
      ctx.drawImage(
        this.boardCache,
        boardX - margin,
        boardY - margin,
        this.layout.boardSize + margin * 2,
        this.layout.boardSize + margin * 2,
      );
    }

    const activeSnap = this.drag?.snap ?? null;
    if (activeSnap && (activeSnap.clearCellSet.size > 0 || activeSnap.bombBlastSet.size > 0)) {
      this.renderClearPreviewGlow(ctx, activeSnap);
    }

    this.renderGridBlocks(ctx, activeSnap);

    if (activeSnap && this.drag) {
      this.renderGhostSnap(ctx, activeSnap, this.drag.piece.color);
    }

    for (const s of this.shockwaves) {
      const t = s.life / s.maxLife;
      ctx.save();
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = (1 - t) * 0.62;
      ctx.lineWidth = Math.max(1.5, 6.5 * (1 - t));
      ctx.stroke();
      ctx.restore();
    }

    this.renderParticles(ctx, false);

    ctx.restore();

    this.renderDockTrays(ctx);
    this.renderDockPieces(ctx);

    if (this.drag) {
      this.renderDraggedPiece(ctx, this.drag);
    }

    // Celebratory confetti floats over dock & board
    this.renderParticles(ctx, true);

    this.renderPopups(ctx);

    if (this.phase === 'TITLE_MENU') {
      const shimmer = 0.07 + 0.04 * Math.sin(this.elapsed * 1.4);
      ctx.save();
      const grad = ctx.createRadialGradient(
        boardX + framePad + cellSize * 4.5,
        boardY + framePad + cellSize * 4.5,
        cellSize * 0.5,
        boardX + framePad + cellSize * 4.5,
        boardY + framePad + cellSize * 4.5,
        cellSize * 5.2,
      );
      grad.addColorStop(0, `rgba(255, 246, 214, ${shimmer})`);
      grad.addColorStop(1, 'rgba(255, 246, 214, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(boardX, boardY, this.layout.boardSize, this.layout.boardSize);
      ctx.restore();
    }

    ctx.restore();
  }

  private renderAmbientMotes(ctx: CanvasRenderingContext2D): void {
    const { width, height } = this.layout;
    for (const m of this.motes) {
      const pulse = 0.65 + 0.35 * Math.sin(this.elapsed * 1.1 + m.phase);
      ctx.save();
      ctx.globalAlpha = m.alpha * pulse;
      ctx.fillStyle = this.theme.moteColor;
      ctx.beginPath();
      ctx.arc(m.x * width, m.y * height, m.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderClearPreviewGlow(ctx: CanvasRenderingContext2D, snap: SnapPreview): void {
    const { boardX, boardY, framePad, cellSize } = this.layout;
    const innerX = boardX + framePad;
    const innerY = boardY + framePad;
    const pulse = 0.78 + 0.22 * Math.sin(this.elapsed * 9);

    ctx.save();
    for (const r of snap.clearRows) {
      roundedRectPath(ctx, innerX + 1, innerY + r * cellSize + 1, cellSize * GRID_SIZE - 2, cellSize - 2, 7);
      ctx.fillStyle = this.theme.clearPreviewFill;
      ctx.globalAlpha = pulse;
      ctx.fill();
    }
    for (const c of snap.clearCols) {
      roundedRectPath(ctx, innerX + c * cellSize + 1, innerY + 1, cellSize - 2, cellSize * GRID_SIZE - 2, 7);
      ctx.fillStyle = this.theme.clearPreviewFill;
      ctx.globalAlpha = pulse;
      ctx.fill();
    }
    for (const b of snap.clearBoxes) {
      const br = Math.floor(b / 3) * BOX_SIZE;
      const bc = (b % 3) * BOX_SIZE;
      roundedRectPath(
        ctx,
        innerX + bc * cellSize + 1,
        innerY + br * cellSize + 1,
        cellSize * BOX_SIZE - 2,
        cellSize * BOX_SIZE - 2,
        9,
      );
      ctx.fillStyle = this.theme.clearPreviewFill;
      ctx.globalAlpha = pulse;
      ctx.fill();
    }
    // Warm amber highlight on 3x3 bomb blast radius preview
    snap.bombBlastSet.forEach((key) => {
      const [rStr, cStr] = key.split(',');
      const r = Number(rStr);
      const c = Number(cStr);
      roundedRectPath(ctx, innerX + c * cellSize + 2, innerY + r * cellSize + 2, cellSize - 4, cellSize - 4, 7);
      ctx.fillStyle = 'rgba(224, 96, 56, 0.26)';
      ctx.globalAlpha = pulse;
      ctx.fill();
    });
    ctx.restore();
  }

  /** Renders sculpted Gold Star or cast-iron Bomb gem inlaid inside a wooden block cell */
  private drawGemIcon(
    ctx: CanvasRenderingContext2D,
    gem: GemType,
    cx: number,
    cy: number,
    unit: number,
  ): void {
    const r = unit * 0.28;
    const pulse = 0.85 + 0.15 * Math.sin(this.elapsed * 4.5);

    ctx.save();
    ctx.translate(cx, cy);

    if (gem === 'star') {
      // Soft pulsing golden aura
      const aura = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.45);
      aura.addColorStop(0, `rgba(255, 240, 168, ${0.72 * pulse})`);
      aura.addColorStop(1, 'rgba(255, 210, 88, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Subtle dark backing medallion for crisp contrast on Honey Gold blocks too
      ctx.fillStyle = 'rgba(64, 42, 14, 0.34)';
      ctx.beginPath();
      ctx.arc(0, unit * 0.02, r * 0.96, 0, Math.PI * 2);
      ctx.fill();

      // 5-point sculpted Gold Star
      ctx.beginPath();
      const spikes = 5;
      const outerR = r * 0.95 * (0.96 + 0.04 * pulse);
      const innerR = outerR * 0.46;
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? outerR : innerR;
        const ang = (i * Math.PI) / spikes - Math.PI / 2;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      const starGrad = ctx.createLinearGradient(0, -outerR, 0, outerR);
      starGrad.addColorStop(0, '#FFF6C8');
      starGrad.addColorStop(0.45, '#F5C442');
      starGrad.addColorStop(1, '#C98512');
      ctx.fillStyle = starGrad;
      ctx.fill();
      ctx.strokeStyle = '#7F5008';
      ctx.lineWidth = Math.max(0.8, unit * 0.028);
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Specular sparkle dot
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(-outerR * 0.16, -outerR * 0.22, Math.max(1, unit * 0.045), 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Bomb gem: subtle warm ember glow
      const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.45);
      glow.addColorStop(0, `rgba(240, 118, 62, ${0.46 * pulse})`);
      glow.addColorStop(1, 'rgba(240, 118, 62, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Metallic cap / fuse stem
      ctx.fillStyle = '#5E534B';
      roundedRectPath(ctx, -r * 0.22, -r * 0.92, r * 0.44, r * 0.34, r * 0.08);
      ctx.fill();

      // Curved fuse cord
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.88);
      ctx.quadraticCurveTo(r * 0.45, -r * 1.28, r * 0.68, -r * 0.92);
      ctx.strokeStyle = '#C9A87A';
      ctx.lineWidth = Math.max(1.2, unit * 0.042);
      ctx.lineCap = 'round';
      ctx.stroke();

      // Flickering ember spark at fuse tip
      const sparkR = r * (0.26 + 0.08 * Math.sin(this.elapsed * 18));
      ctx.fillStyle = '#FFB443';
      ctx.beginPath();
      ctx.arc(r * 0.68, -r * 0.92, sparkR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF5C4';
      ctx.beginPath();
      ctx.arc(r * 0.68, -r * 0.92, sparkR * 0.48, 0, Math.PI * 2);
      ctx.fill();

      // Cast-iron bomb sphere
      const bodyGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.16, r * 0.1, 0, r * 0.1, r * 0.88);
      bodyGrad.addColorStop(0, '#6B625C');
      bodyGrad.addColorStop(0.45, '#342D28');
      bodyGrad.addColorStop(1, '#1A1512');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.arc(0, r * 0.1, r * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 232, 200, 0.28)';
      ctx.lineWidth = Math.max(0.7, unit * 0.022);
      ctx.stroke();

      // Glossy rim highlight
      ctx.fillStyle = 'rgba(255, 248, 238, 0.55)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.24, -r * 0.16, r * 0.16, r * 0.1, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private renderGridBlocks(ctx: CanvasRenderingContext2D, activeSnap: SnapPreview | null): void {
    if (!this.spriteSet) return;
    const { boardX, boardY, framePad, cellSize } = this.layout;
    const innerX = boardX + framePad;
    const innerY = boardY + framePad;
    const { pad, sprites } = this.spriteSet;
    const spriteCssSize = cellSize + pad * 2;

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const cell = this.grid[r][c];
        if (!cell) continue;

        const cx = innerX + (c + 0.5) * cellSize;
        const cy = innerY + (r + 0.5) * cellSize;
        let scale = 1;
        let alpha = 1;

        if (cell.bounceTime < 1 && cell.bounceDelay <= 0) {
          const t = cell.bounceTime;
          scale = 1 - Math.exp(-9 * t) * Math.cos(14 * t) * 0.28;
        } else if (cell.bounceDelay > 0) {
          scale = 0.72;
        }

        if (cell.clearing) {
          if (cell.clearDelay > 0) {
            scale = 1.06 + Math.sin(this.elapsed * 28) * 0.025;
          } else {
            const p = Math.min(1, cell.clearProgress);
            scale = p < 0.25 ? 1 + p * 0.45 : Math.max(0.05, 1.11 * (1 - (p - 0.25) / 0.75));
            alpha = Math.max(0, 1 - Math.pow(p, 1.6));
          }
        }

        const sprite = sprites[cell.color];
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);
        ctx.drawImage(sprite, -spriteCssSize / 2, -spriteCssSize / 2, spriteCssSize, spriteCssSize);

        if (cell.gem && (!cell.clearing || cell.clearProgress < 0.35)) {
          this.drawGemIcon(ctx, cell.gem, 0, -cellSize * 0.02, cellSize);
        }

        const key = `${r},${c}`;
        const willClearPreview = activeSnap ? activeSnap.clearCellSet.has(key) : false;
        const willBlastPreview = activeSnap ? activeSnap.bombBlastSet.has(key) : false;

        if (cell.clearing && cell.clearFlash > 0) {
          const gap = Math.max(2, cellSize * 0.06);
          const bs = cellSize - gap * 2;
          roundedRectPath(ctx, -bs / 2, -bs / 2, bs, bs, Math.max(4, Math.min(10, bs * 0.22)));
          ctx.fillStyle = cell.blastCleared
            ? `rgba(255, 174, 112, ${0.72 * cell.clearFlash})`
            : `rgba(255, 244, 198, ${0.72 * cell.clearFlash})`;
          ctx.fill();
        } else if (willBlastPreview) {
          const gap = Math.max(2, cellSize * 0.06);
          const bs = cellSize - gap * 2;
          roundedRectPath(ctx, -bs / 2, -bs / 2, bs, bs, Math.max(4, Math.min(10, bs * 0.22)));
          ctx.fillStyle = 'rgba(235, 114, 62, 0.34)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(224, 92, 42, 0.9)';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        } else if (willClearPreview) {
          const gap = Math.max(2, cellSize * 0.06);
          const bs = cellSize - gap * 2;
          roundedRectPath(ctx, -bs / 2, -bs / 2, bs, bs, Math.max(4, Math.min(10, bs * 0.22)));
          ctx.fillStyle = 'rgba(255, 232, 148, 0.38)';
          ctx.fill();
          ctx.strokeStyle = this.theme.clearPreviewStroke;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        ctx.restore();
      }
    }
  }

  private renderGhostSnap(ctx: CanvasRenderingContext2D, snap: SnapPreview, color: WoodColorKey): void {
    const { boardX, boardY, framePad, cellSize } = this.layout;
    const innerX = boardX + framePad;
    const innerY = boardY + framePad;
    const pal = WOOD_PALETTES[color];
    const gap = Math.max(2, cellSize * 0.06);
    const bs = cellSize - gap * 2;
    const r = Math.max(4, Math.min(10, bs * 0.22));
    const willClear = snap.clearCellSet.size > 0;

    ctx.save();
    for (const cell of snap.cells) {
      const x = innerX + cell.c * cellSize + gap;
      const y = innerY + cell.r * cellSize + gap;
      roundedRectPath(ctx, x, y, bs, bs, r);
      ctx.fillStyle = willClear ? 'rgba(241, 196, 83, 0.42)' : pal.ghostFill;
      ctx.fill();
      ctx.strokeStyle = willClear ? this.theme.clearPreviewStroke : pal.ghostStroke;
      ctx.lineWidth = willClear ? 1.8 : 1.3;
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderDockTrays(ctx: CanvasRenderingContext2D): void {
    const { boardX, boardSize, dockY, dockH } = this.layout;
    ctx.save();
    roundedRectPath(ctx, boardX, dockY, boardSize, dockH, 20);
    ctx.fillStyle = this.theme.dockFill;
    ctx.fill();
    ctx.strokeStyle = this.theme.dockStroke;
    ctx.lineWidth = 1;
    ctx.stroke();

    const slotW = boardSize / 3;
    ctx.strokeStyle = this.theme.dockDivider;
    ctx.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      const lx = boardX + i * slotW;
      ctx.beginPath();
      ctx.moveTo(lx, dockY + 20);
      ctx.lineTo(lx, dockY + dockH - 20);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderDockPieces(ctx: CanvasRenderingContext2D): void {
    if (!this.spriteSet) return;
    for (let i = 0; i < 3; i++) {
      const p = this.dock[i];
      if (!p) continue;
      if (this.drag && this.drag.piece === p) continue;

      const nudgeX = p.nudgeTimer > 0 ? Math.sin(p.nudgeTimer * 48) * 5 * (p.nudgeTimer / 0.28) : 0;
      const alpha = p.canFit ? 1 : 0.42;
      this.drawPieceShape(
        ctx,
        p.def,
        p.color,
        p.x + nudgeX,
        p.y,
        p.scale,
        alpha,
        false,
        p.gem,
        p.gemCellIndex,
      );
    }
  }

  private renderDraggedPiece(ctx: CanvasRenderingContext2D, drag: DragState): void {
    this.drawPieceShape(
      ctx,
      drag.piece.def,
      drag.piece.color,
      drag.piece.x,
      drag.piece.y,
      drag.piece.scale,
      0.97,
      true,
      drag.piece.gem,
      drag.piece.gemCellIndex,
    );
  }

  private drawPieceShape(
    ctx: CanvasRenderingContext2D,
    def: PieceDef,
    color: WoodColorKey,
    centerX: number,
    centerY: number,
    scale: number,
    alpha: number,
    elevated: boolean,
    gem?: GemType,
    gemCellIndex?: number,
  ): void {
    if (!this.spriteSet) return;
    const { cellSize } = this.layout;
    const { pad, sprites } = this.spriteSet;
    const sprite = sprites[color];
    const unit = cellSize * scale;
    const drawSize = (cellSize + pad * 2) * scale;
    const originX = centerX - (def.cols * unit) / 2;
    const originY = centerY - (def.rows * unit) / 2;

    ctx.save();
    ctx.globalAlpha = alpha;

    if (elevated) {
      const gap = Math.max(2, unit * 0.06);
      const bs = unit - gap * 2;
      const r = Math.max(4, Math.min(11, bs * 0.22));
      ctx.save();
      ctx.shadowColor = this.theme.isDark ? 'rgba(0, 0, 0, 0.5)' : 'rgba(48, 34, 20, 0.28)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 14;
      ctx.fillStyle = 'rgba(40, 28, 16, 0.16)';
      for (const cell of def.cells) {
        const bx = originX + cell.c * unit + gap;
        const by = originY + cell.r * unit + gap;
        roundedRectPath(ctx, bx, by, bs, bs, r);
        ctx.fill();
      }
      ctx.restore();
    }

    def.cells.forEach((cell, idx) => {
      const cx = originX + (cell.c + 0.5) * unit;
      const cy = originY + (cell.r + 0.5) * unit;
      ctx.drawImage(sprite, cx - drawSize / 2, cy - drawSize / 2, drawSize, drawSize);
      if (gem && idx === gemCellIndex) {
        this.drawGemIcon(ctx, gem, cx, cy - unit * 0.02, unit);
      }
    });

    ctx.restore();
  }

  private renderParticles(ctx: CanvasRenderingContext2D, confettiOnly: boolean): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const isConfetti = p.shape === 'confetti';
      if (isConfetti !== confettiOnly) continue;

      const t = p.life / p.maxLife;
      const alpha = Math.max(0, isConfetti ? 1 - Math.pow(t, 2.2) : 1 - Math.pow(t, 1.4));
      const size = isConfetti ? p.size : p.size * (1 - t * 0.35);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;

      if (p.shape === 'confetti') {
        const flipY = Math.cos(this.elapsed * 9 + p.wobblePhase);
        ctx.scale(1, Math.max(0.25, Math.abs(flipY)));
        ctx.fillRect(-size * 0.6, -size * 0.28, size * 1.2, size * 0.56);
      } else if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'square') {
        roundedRectPath(ctx, -size / 2, -size / 2, size, size, size * 0.22);
        ctx.fill();
      } else if (p.shape === 'shard') {
        ctx.beginPath();
        ctx.moveTo(0, -size * 0.75);
        ctx.lineTo(size * 0.45, 0);
        ctx.lineTo(0, size * 0.75);
        ctx.lineTo(-size * 0.45, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        const s = size * 0.85;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.quadraticCurveTo(s * 0.16, -s * 0.16, s, 0);
        ctx.quadraticCurveTo(s * 0.16, s * 0.16, 0, s);
        ctx.quadraticCurveTo(-s * 0.16, s * 0.16, -s, 0);
        ctx.quadraticCurveTo(-s * 0.16, -s * 0.16, 0, -s);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderPopups(ctx: CanvasRenderingContext2D): void {
    for (const pop of this.popups) {
      const t = pop.life / pop.maxLife;
      const alpha = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
      const stroke = pop.strokeColor ?? this.theme.popupStroke;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pop.x, pop.y);
      ctx.scale(pop.scale, pop.scale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const mainSize = pop.isAccent ? 28 : 20;
      ctx.font = `700 ${mainSize}px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif`;

      ctx.lineWidth = pop.isAccent ? 5 : 4;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = stroke;
      ctx.strokeText(pop.text, 0, pop.subtext ? -9 : 0);

      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, pop.subtext ? -9 : 0);

      if (pop.subtext) {
        ctx.font = `700 16px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = stroke;
        ctx.strokeText(pop.subtext, 0, 16);
        ctx.fillStyle = this.theme.popupSubtextColor;
        ctx.fillText(pop.subtext, 0, 16);
      }
      ctx.restore();
    }
  }

  // ===== Snapshot Sync =====

  private getSnapshot(): GameSnapshot {
    let filled = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (this.grid[r][c]) filled++;
      }
    }
    return {
      phase: this.phase,
      score: this.score,
      bestScore: this.bestScore,
      isNewBest: this.isNewBest,
      combo: this.combo,
      maxCombo: this.maxCombo,
      linesCleared: this.linesCleared,
      level: this.level,
      levelProgress: this.levelProgress,
      levelGoal: this.getLevelGoal(this.level),
      freeRefreshes: this.freeRefreshes,
      secondChanceAvailable: this.secondChanceAvailable,
      muted: audio.isMuted(),
      canRefresh: this.phase === 'PLAYING' && !this.pendingClearFinish,
      boardFillRatio: filled / (GRID_SIZE * GRID_SIZE),
      theme: this.themeId,
      jadeUnlocked: this.jadeUnlocked,
    };
  }

  private emitSnapshot(force = false): void {
    const snap = this.getSnapshot();
    const hash = [
      snap.phase,
      snap.score,
      snap.bestScore,
      snap.combo,
      snap.linesCleared,
      snap.level,
      snap.levelProgress,
      snap.freeRefreshes,
      snap.secondChanceAvailable,
      snap.muted,
      snap.canRefresh,
      snap.theme,
      snap.jadeUnlocked,
    ].join('|');
    if (force || hash !== this.lastSnapshotHash) {
      this.lastSnapshotHash = hash;
      this.onSnapshot(snap);
    }
  }
}
