import bgMainUrl from '../assets/images/temple_bg_main_1798310479789.jpg';
import bgEmeraldUrl from '../assets/images/temple_bg_emerald_1798310481571.jpg';
import bgAmberUrl from '../assets/images/temple_bg_amber_1798310481823.jpg';
import spriteHakanUrl from '../assets/images/sprite_hakan_1798310482721.jpg';
import spritePillarUrl from '../assets/images/sprite_rune_pillar_1798310483216.jpg';
import spriteLeverUrl from '../assets/images/sprite_lever_1798310482703.jpg';
import type { LevelDef } from './types.ts';

export interface ProcessedSprite {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}

export interface GameAssets {
  bgMain: HTMLImageElement | null;
  bgEmerald: HTMLImageElement | null;
  bgAmber: HTMLImageElement | null;
  hakan: ProcessedSprite | null;
  pillar: ProcessedSprite | null;
  lever: ProcessedSprite | null;
  ready: boolean;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Removes solid chroma-green (#00FF00) background, performs clean green-spill despill
 * (preserving warm amber lantern glow on Hakan), and auto-crops tightly to content bounds.
 */
function chromaKeyAndCrop(img: HTMLImageElement, preserveWarmGlow: boolean): ProcessedSprite {
  const work = document.createElement('canvas');
  work.width = img.naturalWidth;
  work.height = img.naturalHeight;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { canvas: work, width: work.width, height: work.height };
  }

  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, work.width, work.height);
  const data = imageData.data;
  const w = work.width;
  const h = work.height;

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    const maxRB = Math.max(r, b);
    const greenExcess = g - maxRB;

    // Detect pure/near chroma green background pixels
    if (greenExcess > 22 && g > 70) {
      if (preserveWarmGlow && r > 155 && b < 115 && greenExcess < 95) {
        // Warm golden lantern glow halo blending into chroma green:
        // convert greenish-yellow haze back into soft warm amber glow!
        const alpha = Math.max(0, Math.min(1, (r - 135) / 110)) * Math.max(0, 1 - (greenExcess - 22) / 90);
        data[i] = Math.min(255, r + 18);
        data[i + 1] = Math.min(g, Math.round(r * 0.84));
        data[i + 2] = Math.min(b, 92);
        data[i + 3] = Math.round(alpha * 210);
      } else {
        // Smooth edge feathering for anti-aliased outlines
        const fade = Math.max(0, Math.min(1, 1 - (greenExcess - 22) / 60));
        // Aggressive despill on edge pixels so zero green halo leaks onto cloak/stone
        if (g > maxRB) {
          g = maxRB;
        }
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = Math.round(fade * fade * 255);
      }
    } else if (greenExcess > 4 && g > 55) {
      // Subtle despill on boundary fringe pixels while keeping solid opacity
      if (preserveWarmGlow && r > 150 && b < 110) {
        data[i + 1] = Math.min(g, Math.round(r * 0.86));
      } else {
        data[i + 1] = Math.min(g, maxRB + 3);
      }
    }

    if (data[i + 3] > 28) {
      const px = (i / 4) % w;
      const py = Math.floor(i / 4 / w);
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
  }

  ctx.putImageData(imageData, 0, 0);

  if (minX >= maxX || minY >= maxY) {
    return { canvas: work, width: work.width, height: work.height };
  }

  const pad = 6;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
  const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);

  const cropped = document.createElement('canvas');
  cropped.width = sw;
  cropped.height = sh;
  const cCtx = cropped.getContext('2d');
  if (cCtx) {
    cCtx.drawImage(work, sx, sy, sw, sh, 0, 0, sw, sh);
  }

  return { canvas: cropped, width: sw, height: sh };
}

let cachedPromise: Promise<GameAssets> | null = null;

export function loadGameAssets(): Promise<GameAssets> {
  if (cachedPromise) return cachedPromise;
  cachedPromise = Promise.all([
    loadImage(bgMainUrl),
    loadImage(bgEmeraldUrl),
    loadImage(bgAmberUrl),
    loadImage(spriteHakanUrl),
    loadImage(spritePillarUrl),
    loadImage(spriteLeverUrl),
  ]).then(([bgMain, bgEmerald, bgAmber, rawHakan, rawPillar, rawLever]) => ({
    bgMain,
    bgEmerald,
    bgAmber,
    hakan: chromaKeyAndCrop(rawHakan, true),
    pillar: chromaKeyAndCrop(rawPillar, false),
    lever: chromaKeyAndCrop(rawLever, false),
    ready: true,
  }));
  return cachedPromise;
}

export function getBackgroundForAtmosphere(
  assets: GameAssets,
  atmosphere: LevelDef['atmosphere']
): HTMLImageElement | null {
  if (!assets.ready) return null;
  if (atmosphere === 'emerald') return assets.bgEmerald ?? assets.bgMain;
  if (atmosphere === 'amber' || atmosphere === 'twilight' || atmosphere === 'sanctuary') {
    return assets.bgAmber ?? assets.bgMain;
  }
  return assets.bgMain;
}
