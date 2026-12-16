/* ===========================================================================
   The home page's background photograph, in the sizes a screen needs
   ---------------------------------------------------------------------------
   Source: ISS075-E-0227352, city lights from the Midwest to the East Coast,
   Oct. 18, 2026. Image credit: CSA/Joshua Kutryk. The 8000 px original is
   not committed; pass its path to rebuild the derivatives.

     node tools/build_space.mjs path/to/iss075e0227352orig.webp
   =========================================================================== */

import sharp from 'sharp';
import { statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'assets', 'space');
const src = process.argv[2];
if (!src) { console.error('usage: node tools/build_space.mjs <original>'); process.exit(1); }

for (const w of [960, 1600, 2400]) {
  const base = sharp(src).resize({ width: w }).modulate({ brightness: 0.92 });
  for (const [ext, enc] of [['avif', (s) => s.avif({ quality: 52, effort: 6 })], ['webp', (s) => s.webp({ quality: 74, effort: 6 })]]) {
    const out = path.join(OUT, `earth-${w}.${ext}`);
    await enc(base.clone()).toFile(out);
    console.log(`${path.relative(ROOT, out).padEnd(32)} ${(statSync(out).size / 1024).toFixed(0)} KB`);
  }
}
