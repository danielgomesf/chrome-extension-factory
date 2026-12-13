import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encodePng } from './png.mjs';

export const ICON_SIZES = [16, 32, 48, 128];

const hexToRgb = (hex) => {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Clean geometric icon: rounded square in `color` with a white ring + dot. Same drawing for SVG and PNG. */
export function iconSvg(color) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect x="4" y="4" width="120" height="120" rx="28" fill="${color}"/>
  <circle cx="64" cy="64" r="34" fill="none" stroke="#fff" stroke-width="12"/>
  <circle cx="64" cy="64" r="10" fill="#fff"/>
</svg>
`;
}

function coverage(x, y, size) {
  // Shape evaluated in a 128-unit space.
  const s = 128 / size;
  const px = x * s;
  const py = y * s;
  const inRoundedRect = (() => {
    const r = 28;
    const cx = Math.min(Math.max(px, 4 + r), 124 - r);
    const cy = Math.min(Math.max(py, 4 + r), 124 - r);
    return px >= 4 && px <= 124 && py >= 4 && py <= 124 && (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
  })();
  const d = Math.hypot(px - 64, py - 64);
  const white = Math.abs(d - 34) <= 6 || d <= 10;
  return { bg: inRoundedRect, white: inRoundedRect && white };
}

export function renderIconPng(size, color) {
  const [r, g, b] = hexToRgb(color);
  const rgba = new Uint8Array(size * size * 4);
  const SS = 4; // supersampling for anti-aliasing
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let bg = 0;
      let wh = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = coverage(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS, size);
          if (c.bg) bg++;
          if (c.white) wh++;
        }
      }
      const total = SS * SS;
      const alpha = bg / total;
      const whiteMix = bg ? wh / bg : 0;
      const i = (y * size + x) * 4;
      rgba[i] = Math.round(r + (255 - r) * whiteMix);
      rgba[i + 1] = Math.round(g + (255 - g) * whiteMix);
      rgba[i + 2] = Math.round(b + (255 - b) * whiteMix);
      rgba[i + 3] = Math.round(alpha * 255);
    }
  }
  return encodePng(size, size, rgba);
}

/** Writes icon.svg + 16/32/48/128.png into `dir` (WXT picks up public/icon/<size>.png automatically). */
export function writeIcons(dir, color = '#2752e0') {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'icon.svg'), iconSvg(color));
  for (const size of ICON_SIZES) writeFileSync(join(dir, `${size}.png`), renderIconPng(size, color));
}
