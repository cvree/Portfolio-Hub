/* ===========================================================================
   The home page's background photograph, in the sizes a screen needs
   ---------------------------------------------------------------------------
   Source: ISS075-E-0227352, city lights from the Midwest to the East Coast,
   Oct. 18, 2026. Image credit: CSA/Joshua Kutryk. The 8000 px original is
   not committed; pass its path to rebuild the derivatives.

     node tools/build_space.mjs path/to/iss075e0227352orig.webp [--strips]
   =========================================================================== */

import sharp from 'sharp';
import { statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'assets', 'space');
const src = process.argv[2];
if (!src) { console.error('usage: node tools/build_space.mjs <original>'); process.exit(1); }

/* Large and high-density screens get the photograph at up to 5600 px, taken
   straight from the 8000 px original (no invented detail). A light sharpen
   after each downscale keeps the city lights as points rather than smudges. */
const WIDE = process.argv.includes('--strips') ? [] : [960, 1600, 2400, 3200, 4000, 5600];
for (const w of WIDE) {
  const base = sharp(src).resize({ width: w, kernel: 'lanczos3' }).sharpen({ sigma: 0.6 }).modulate({ brightness: 0.92 });
  const encoders = [['avif', (s) => s.avif({ quality: w > 2400 ? 56 : 52, effort: 6 })]];
  if (w <= 3200) encoders.push(['webp', (s) => s.webp({ quality: 74, effort: 6 })]);
  for (const [ext, enc] of encoders) {
    const out = path.join(OUT, `earth-${w}.${ext}`);
    await enc(base.clone()).toFile(out);
    console.log(`${path.relative(ROOT, out).padEnd(32)} ${(statSync(out).size / 1024).toFixed(0)} KB`);
  }
}

/* Phones in portrait only ever show the left edge of the frame, so they get
   that strip alone: the left 30 % of the photograph, at full height. */
const meta = await sharp(src).metadata();
const strip = { left: 0, top: 0, width: Math.round(meta.width * 0.3), height: meta.height };
/* Kept lean: the phone's first screen is measured by Lighthouse's mobile
   budget, so only the 3x sizes get the sharpen. */
for (const w of [600, 800, 1000, 1600, 2400]) {
  let base = sharp(src).extract(strip).resize({ width: w, kernel: 'lanczos3' });
  if (w >= 1600) base = base.sharpen({ sigma: 0.6 });
  base = base.modulate({ brightness: 0.92 });
  for (const [ext, enc] of [['avif', (s) => s.avif({ quality: 46, effort: 6 })], ['webp', (s) => s.webp({ quality: 70, effort: 6 })]]) {
    const out = path.join(OUT, `earth-strip-${w}.${ext}`);
    await enc(base.clone()).toFile(out);
    console.log(`${path.relative(ROOT, out).padEnd(32)} ${(statSync(out).size / 1024).toFixed(0)} KB`);
  }
}
