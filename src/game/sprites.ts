import { WOOD_COLOR_KEYS, WOOD_PALETTES } from './pieces';
import { WoodColorKey } from './types';

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/** Simple deterministic pseudo-random generator for organic wood grain */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface TileSpriteSet {
  size: number;
  dpr: number;
  pad: number;
  sprites: Record<WoodColorKey, HTMLCanvasElement>;
}

/**
 * Generates cached high-DPR carved 3D wooden block sprites with
 * multi-stop linear gradients, organic wood grain, glossy top bevel,
 * chamfered lower thickness lip, and rounded corners.
 */
export function buildTileSpriteSet(cellSize: number, dpr: number): TileSpriteSet {
  const size = Math.max(16, Math.round(cellSize));
  const gap = Math.max(2, size * 0.06);
  const blockSize = size - gap * 2;
  const pad = Math.ceil(size * 0.25); // Extra canvas margin for soft glow/bevel
  const totalCss = size + pad * 2;
  const totalPx = Math.ceil(totalCss * dpr);
  const radius = Math.max(4, Math.min(11, blockSize * 0.22));
  const lipHeight = Math.max(2.5, Math.min(5, blockSize * 0.095));

  const sprites = {} as Record<WoodColorKey, HTMLCanvasElement>;

  WOOD_COLOR_KEYS.forEach((key, colorIdx) => {
    const palette = WOOD_PALETTES[key];
    const canvas = document.createElement('canvas');
    canvas.width = totalPx;
    canvas.height = totalPx;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);

    const x = pad + gap;
    const y = pad + gap;
    const w = blockSize;
    const h = blockSize;

    // 1. Subtle contact drop shadow embedded lightly beneath the tile
    ctx.save();
    ctx.shadowColor = 'rgba(60, 45, 30, 0.25)';
    ctx.shadowBlur = Math.max(3, size * 0.12);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(1.5, size * 0.055);
    roundedRectPath(ctx, x, y, w, h, radius);
    ctx.fillStyle = palette.sideLip;
    ctx.fill();
    ctx.restore();

    // 2. Lower 3D thickness lip (carved solid side)
    const lipGrad = ctx.createLinearGradient(x, y + h - lipHeight * 2, x, y + h);
    lipGrad.addColorStop(0, palette.bottomDark);
    lipGrad.addColorStop(1, palette.sideLip);
    roundedRectPath(ctx, x, y, w, h, radius);
    ctx.fillStyle = lipGrad;
    ctx.fill();

    // 3. Top sculpted face
    const faceH = h - lipHeight * 0.72;
    const faceGrad = ctx.createLinearGradient(x, y, x + w * 0.25, y + faceH);
    faceGrad.addColorStop(0, palette.topLight);
    faceGrad.addColorStop(0.45, palette.midTone);
    faceGrad.addColorStop(1, palette.bottomDark);

    ctx.save();
    roundedRectPath(ctx, x, y, w, faceH, radius);
    ctx.fillStyle = faceGrad;
    ctx.fill();
    ctx.clip();

    // 4. Organic wood grain fibers
    const rand = mulberry32(4109 + colorIdx * 733);
    const grainLines = 9;
    for (let i = 0; i < grainLines; i++) {
      const gy = y + (faceH * (i + 0.3 + rand() * 0.4)) / grainLines;
      const amp = 1.2 + rand() * 2.2;
      const freq = 0.05 + rand() * 0.06;
      const phase = rand() * Math.PI * 2;
      ctx.beginPath();
      for (let px = -2; px <= w + 2; px += 4) {
        const yy = gy + Math.sin(px * freq + phase) * amp;
        if (px === -2) ctx.moveTo(x + px, yy);
        else ctx.lineTo(x + px, yy);
      }
      ctx.strokeStyle = i % 2 === 0 ? palette.grainDark : palette.grainLight;
      ctx.lineWidth = 0.8 + rand() * 1.1;
      ctx.stroke();
    }

    // 5. Soft diagonal specular sheen across upper face
    const sheenGrad = ctx.createLinearGradient(x, y, x + w, y + faceH * 0.85);
    sheenGrad.addColorStop(0, 'rgba(255, 250, 240, 0.26)');
    sheenGrad.addColorStop(0.38, 'rgba(255, 250, 240, 0.05)');
    sheenGrad.addColorStop(1, 'rgba(40, 22, 10, 0.08)');
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(x, y, w, faceH);

    // 6. Subtle recessed bevel panel inside top face (tactile wood toy finish)
    const inset = Math.max(3.5, w * 0.12);
    const innerR = Math.max(2, radius - inset * 0.65);
    roundedRectPath(ctx, x + inset, y + inset, w - inset * 2, faceH - inset * 2, innerR);
    ctx.strokeStyle = 'rgba(255, 248, 232, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 7. Glossy top-edge bevel highlight
    const topGloss = ctx.createLinearGradient(x, y, x, y + faceH * 0.24);
    topGloss.addColorStop(0, palette.bevelHighlight);
    topGloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
    roundedRectPath(ctx, x + 1, y + 1, w - 2, faceH * 0.34, Math.max(2, radius - 1));
    ctx.fillStyle = topGloss;
    ctx.fill();

    ctx.restore();

    // 8. Crisp fine rim stroke separating top face from edge
    roundedRectPath(ctx, x + 0.5, y + 0.5, w - 1, faceH - 1, radius);
    ctx.strokeStyle = 'rgba(255, 248, 236, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Outer subtle contour to anchor against light board
    roundedRectPath(ctx, x + 0.25, y + 0.25, w - 0.5, h - 0.5, radius);
    ctx.strokeStyle = 'rgba(55, 36, 20, 0.16)';
    ctx.lineWidth = 0.75;
    ctx.stroke();

    sprites[key] = canvas;
  });

  return { size, dpr, pad, sprites };
}

export { roundedRectPath };
