import { CellCoord, PieceDef, WoodColorKey, WoodPalette } from './types';

export const GRID_SIZE = 9;
export const BOX_SIZE = 3;

export const WOOD_PALETTES: Record<WoodColorKey, WoodPalette> = {
  oak: {
    key: 'oak',
    label: 'Warm Oak',
    base: '#D98A4E',
    topLight: '#EAB07A',
    midTone: '#D98A4E',
    bottomDark: '#B86A31',
    sideLip: '#9A5322',
    bevelHighlight: 'rgba(255, 244, 226, 0.62)',
    grainDark: 'rgba(110, 56, 18, 0.17)',
    grainLight: 'rgba(255, 232, 198, 0.18)',
    ghostFill: 'rgba(217, 138, 78, 0.28)',
    ghostStroke: 'rgba(184, 106, 49, 0.58)',
    particleColors: ['#EAB07A', '#D98A4E', '#F3D299', '#FFE8B6'],
  },
  sage: {
    key: 'sage',
    label: 'Sage Green',
    base: '#6B9080',
    topLight: '#8CB0A0',
    midTone: '#6B9080',
    bottomDark: '#4F7162',
    sideLip: '#3E5B4E',
    bevelHighlight: 'rgba(236, 250, 242, 0.58)',
    grainDark: 'rgba(35, 62, 50, 0.17)',
    grainLight: 'rgba(215, 242, 228, 0.18)',
    ghostFill: 'rgba(107, 144, 128, 0.28)',
    ghostStroke: 'rgba(79, 113, 98, 0.58)',
    particleColors: ['#8CB0A0', '#6B9080', '#DCECE4', '#F0D58C'],
  },
  terracotta: {
    key: 'terracotta',
    label: 'Terracotta',
    base: '#C86D51',
    topLight: '#DC9076',
    midTone: '#C86D51',
    bottomDark: '#A34F36',
    sideLip: '#843C27',
    bevelHighlight: 'rgba(255, 238, 228, 0.58)',
    grainDark: 'rgba(98, 36, 22, 0.17)',
    grainLight: 'rgba(255, 222, 206, 0.18)',
    ghostFill: 'rgba(200, 109, 81, 0.28)',
    ghostStroke: 'rgba(163, 79, 54, 0.58)',
    particleColors: ['#DC9076', '#C86D51', '#F2C19A', '#FFE3B3'],
  },
  slate: {
    key: 'slate',
    label: 'Slate Blue',
    base: '#5C7AEA',
    topLight: '#839CF2',
    midTone: '#5C7AEA',
    bottomDark: '#425CC4',
    sideLip: '#3248A0',
    bevelHighlight: 'rgba(236, 242, 255, 0.60)',
    grainDark: 'rgba(30, 44, 112, 0.16)',
    grainLight: 'rgba(216, 228, 255, 0.18)',
    ghostFill: 'rgba(92, 122, 234, 0.26)',
    ghostStroke: 'rgba(66, 92, 196, 0.56)',
    particleColors: ['#839CF2', '#5C7AEA', '#CFD9FF', '#F2D58C'],
  },
  honey: {
    key: 'honey',
    label: 'Honey Gold',
    base: '#E0A938',
    topLight: '#F1CA6B',
    midTone: '#E0A938',
    bottomDark: '#BA851F',
    sideLip: '#966914',
    bevelHighlight: 'rgba(255, 250, 226, 0.68)',
    grainDark: 'rgba(122, 82, 12, 0.17)',
    grainLight: 'rgba(255, 244, 200, 0.22)',
    ghostFill: 'rgba(224, 169, 56, 0.30)',
    ghostStroke: 'rgba(186, 133, 31, 0.60)',
    particleColors: ['#F1CA6B', '#E0A938', '#FFF0B8', '#FFE184'],
  },
};

export const WOOD_COLOR_KEYS: WoodColorKey[] = ['oak', 'sage', 'terracotta', 'slate', 'honey'];

function definePiece(id: string, coords: [number, number][], weight: number, minScore = 0): PieceDef {
  let minR = Infinity;
  let minC = Infinity;
  for (const [r, c] of coords) {
    if (r < minR) minR = r;
    if (c < minC) minC = c;
  }
  const cells: CellCoord[] = coords.map(([r, c]) => ({ r: r - minR, c: c - minC }));
  let rows = 0;
  let cols = 0;
  for (const cell of cells) {
    if (cell.r + 1 > rows) rows = cell.r + 1;
    if (cell.c + 1 > cols) cols = cell.c + 1;
  }
  return { id, cells, rows, cols, weight, minScore };
}

export const PIECE_CATALOG: PieceDef[] = [
  // Single
  definePiece('dot', [[0, 0]], 1.4),

  // Dominos
  definePiece('dom-h', [[0, 0], [0, 1]], 1.8),
  definePiece('dom-v', [[0, 0], [1, 0]], 1.8),

  // Trominos
  definePiece('tri-h', [[0, 0], [0, 1], [0, 2]], 1.6),
  definePiece('tri-v', [[0, 0], [1, 0], [2, 0]], 1.6),
  definePiece('corner-1', [[0, 0], [1, 0], [1, 1]], 1.7),
  definePiece('corner-2', [[0, 1], [1, 0], [1, 1]], 1.7),
  definePiece('corner-3', [[0, 0], [0, 1], [1, 0]], 1.7),
  definePiece('corner-4', [[0, 0], [0, 1], [1, 1]], 1.7),

  // Diagonals
  definePiece('diag2-a', [[0, 0], [1, 1]], 0.9),
  definePiece('diag2-b', [[0, 1], [1, 0]], 0.9),
  definePiece('diag3-a', [[0, 0], [1, 1], [2, 2]], 0.55, 80),
  definePiece('diag3-b', [[0, 2], [1, 1], [2, 0]], 0.55, 80),

  // 2x2 Square
  definePiece('sq-2', [[0, 0], [0, 1], [1, 0], [1, 1]], 2.1),

  // Bars (4 & 5)
  definePiece('bar4-h', [[0, 0], [0, 1], [0, 2], [0, 3]], 1.15),
  definePiece('bar4-v', [[0, 0], [1, 0], [2, 0], [3, 0]], 1.15),
  definePiece('bar5-h', [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], 0.65, 120),
  definePiece('bar5-v', [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], 0.65, 120),

  // T-shapes
  definePiece('t-up', [[0, 1], [1, 0], [1, 1], [1, 2]], 1.15),
  definePiece('t-dn', [[0, 0], [0, 1], [0, 2], [1, 1]], 1.15),
  definePiece('t-lt', [[0, 1], [1, 0], [1, 1], [2, 1]], 1.15),
  definePiece('t-rt', [[0, 0], [1, 0], [1, 1], [2, 0]], 1.15),

  // L & J shapes (4-cell)
  definePiece('l4-1', [[0, 0], [1, 0], [2, 0], [2, 1]], 1.1),
  definePiece('l4-2', [[0, 1], [1, 1], [2, 1], [2, 0]], 1.1),
  definePiece('l4-3', [[0, 0], [0, 1], [0, 2], [1, 0]], 1.1),
  definePiece('l4-4', [[0, 0], [0, 1], [0, 2], [1, 2]], 1.1),

  // S & Z shapes
  definePiece('s-h', [[0, 1], [0, 2], [1, 0], [1, 1]], 0.95),
  definePiece('z-h', [[0, 0], [0, 1], [1, 1], [1, 2]], 0.95),
  definePiece('s-v', [[0, 0], [1, 0], [1, 1], [2, 1]], 0.95),
  definePiece('z-v', [[0, 1], [1, 0], [1, 1], [2, 0]], 0.95),

  // Big L corners (5-cell)
  definePiece('bigL-1', [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], 0.85, 60),
  definePiece('bigL-2', [[0, 2], [1, 2], [2, 0], [2, 1], [2, 2]], 0.85, 60),
  definePiece('bigL-3', [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]], 0.85, 60),
  definePiece('bigL-4', [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]], 0.85, 60),

  // 2x3 Blocks & Plus
  definePiece('plus', [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]], 0.65, 160),
  definePiece('rect-23', [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]], 0.45, 220),
  definePiece('rect-32', [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]], 0.45, 220),

  // 3x3 Solid Block
  definePiece('sq-3', [
    [0, 0], [0, 1], [0, 2],
    [1, 0], [1, 1], [1, 2],
    [2, 0], [2, 1], [2, 2],
  ], 0.42, 150),
];
