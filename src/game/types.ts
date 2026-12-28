export type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type WoodColorKey = 'oak' | 'sage' | 'terracotta' | 'slate' | 'honey';

export type ThemeId = 'classic' | 'walnut' | 'jade';

export type GemType = 'star' | 'bomb';

export interface WoodPalette {
  key: WoodColorKey;
  label: string;
  base: string;
  topLight: string;
  midTone: string;
  bottomDark: string;
  sideLip: string;
  bevelHighlight: string;
  grainDark: string;
  grainLight: string;
  ghostFill: string;
  ghostStroke: string;
  particleColors: string[];
}

export interface CellCoord {
  r: number;
  c: number;
}

export interface PieceDef {
  id: string;
  cells: CellCoord[]; // Normalized so min r = 0, min c = 0
  rows: number;
  cols: number;
  weight: number;
  minScore?: number;
}

export interface DockPiece {
  uid: number;
  def: PieceDef;
  color: WoodColorKey;
  slotIndex: number;
  /** Spawn / settle animation progress [0..1] */
  appearProgress: number;
  /** Current visual center X/Y in CSS px (interpolated for spring return) */
  x: number;
  y: number;
  /** Current visual scale relative to board cell size */
  scale: number;
  /** Whether the piece can currently fit somewhere on the board */
  canFit: boolean;
  /** Soft shake timer if invalid tap or unplayable */
  nudgeTimer: number;
  /** Optional bonus gem inlaid on one cell of this piece */
  gem?: GemType;
  /** Index inside def.cells holding the gem */
  gemCellIndex?: number;
}

export interface PlacedCell {
  color: WoodColorKey;
  /** Spring bounce elapsed time on placement */
  bounceTime: number;
  bounceDelay: number;
  /** Clearing state */
  clearing: boolean;
  clearDelay: number;
  clearProgress: number;
  clearFlash: number;
  /** Unique seed for subtle grain variation */
  variant: number;
  /** Optional bonus gem inlaid into this cell */
  gem?: GemType;
  /** Marks bomb/blast clear tint */
  blastCleared?: boolean;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'circle' | 'square' | 'shard' | 'spark' | 'confetti';
  gravity: number;
  drag: number;
  wobblePhase: number;
}

export interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  color: string;
  strokeColor?: string;
  scale: number;
  life: number;
  maxLife: number;
  isAccent: boolean;
}

export interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  phase: number;
}

export type AdPurpose = 'refresh' | 'second_chance' | 'unlock_jade';

export interface GameSnapshot {
  phase: GamePhase;
  score: number;
  bestScore: number;
  isNewBest: boolean;
  combo: number;
  maxCombo: number;
  linesCleared: number;
  level: number;
  levelProgress: number;
  levelGoal: number;
  freeRefreshes: number;
  secondChanceAvailable: boolean;
  muted: boolean;
  canRefresh: boolean;
  boardFillRatio: number;
  theme: ThemeId;
  jadeUnlocked: boolean;
}
