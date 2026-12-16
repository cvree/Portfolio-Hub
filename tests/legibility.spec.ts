import { test, expect } from '@playwright/test';
import sharp from 'sharp';

/* ---------------------------------------------------------------------------
   THE LEGIBILITY FLOOR
   ---------------------------------------------------------------------------
   Renders each page, finds the real line boxes of real text with a Range,
   makes the glyphs transparent so what is left in those boxes is the
   backdrop, and computes WCAG contrast between the text's computed colour
   and the brightest thing behind it (98th percentile). The floor is 4.5:1 for
   body copy and 3:1 for large text.
   --------------------------------------------------------------------------- */

/* The classes the copy on this site is actually set in. */
const BODY =
  '.wk__blurb, .prose p, .quiet, .proof__list li, .card__d, .tile__d, .sig__lede, ' +
  '.case-hero__lede, .sig__creed, .wk__proof .k, .eyebrow, .facts dd, .lede';
const DISPLAY = '.h1, .h2, .h3, .display, .sig__title, .foot__sig';

type Line = { x: number; y: number; w: number; h: number };
type Run = { color: string; large: boolean; where: string; lines: Line[] };

function toLinear(c: number) {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}
function luminance(r: number, g: number, b: number) {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}
function contrast(a: number, b: number) {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/* Find every run of text currently on screen, with its own line boxes and the
   colour it is set in. Marks each one so the blanking rule below can find it. */
async function runs(page: import('@playwright/test').Page, selector: string) {
  return page.evaluate((sel) => {
    const head = document.querySelector('.masthead');
    const under = head ? head.getBoundingClientRect().bottom + 2 : 0;
    const out: Run[] = [];
    document.querySelectorAll(sel).forEach((el) => {
      if (!el.textContent || !el.textContent.trim()) return;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.opacity === '0') return;

      const range = document.createRange();
      range.selectNodeContents(el);
      const lines: Line[] = [];
      for (const b of Array.from(range.getClientRects())) {
        if (b.width < 8 || b.height < 8) continue;
        /* Only what is unambiguously in front of a reader: clear of the fixed
           masthead above it and of the bottom edge of the frame. */
        if (b.top < under || b.bottom > window.innerHeight - 2) continue;
        if (b.left < 0 || b.right > window.innerWidth) continue;
        lines.push({ x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) });
      }
      if (!lines.length) return;

      const px = parseFloat(cs.fontSize);
      const weight = parseInt(cs.fontWeight, 10) || 400;
      el.setAttribute('data-legibility', '');
      out.push({
        color: cs.color,
        /* WCAG's own threshold for large text, not a convenient one. */
        large: px >= 24 || (px >= 18.66 && weight >= 700),
        where: (el.className || el.tagName).toString().slice(0, 40),
        lines,
      });
    });
    return out;
  }, selector) as Promise<Run[]>;
}

const BLANK = `
  [data-legibility], [data-legibility] * { color: transparent !important; }
  [data-legibility] { text-shadow: none !important; -webkit-text-stroke: 0 !important; }
  /* Ticks, rules and LEDs are marks the page draws in front of the plane. They
     are not text and they are not backdrop, so they are not measured. */
  [data-legibility] [aria-hidden="true"] { visibility: hidden !important; }
`;

async function worstContrast(page: import('@playwright/test').Page, selector: string) {
  const found = await runs(page, selector);
  if (!found.length) return null;

  const style = await page.addStyleTag({ content: BLANK });
  await page.waitForTimeout(120);
  const shot = await page.screenshot({ type: 'png' });
  await style.evaluate((el) => el.remove());
  await page.evaluate(() => {
    document.querySelectorAll('[data-legibility]').forEach((el) => el.removeAttribute('data-legibility'));
  });

  const { data, info } = await sharp(shot).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

  let worst: { ratio: number; need: number; where: string } | null = null;
  for (const run of found) {
    const rgb = (run.color.match(/[\d.]+/g) || ['255', '255', '255']).map(Number);
    const ink = luminance(rgb[0], rgb[1], rgb[2]);

    const behind: number[] = [];
    for (const ln of run.lines) {
      const x1 = Math.min(info.width, ln.x + ln.w);
      const y1 = Math.min(info.height, ln.y + ln.h);
      for (let y = Math.max(0, ln.y); y < y1; y++) {
        for (let x = Math.max(0, ln.x); x < x1; x++) {
          const o = (y * info.width + x) * info.channels;
          behind.push(luminance(data[o], data[o + 1], data[o + 2]));
        }
      }
    }
    if (!behind.length) continue;
    behind.sort((a, b) => a - b);
    const bright = behind[Math.min(behind.length - 1, Math.floor(behind.length * 0.98))];

    const ratio = contrast(ink, bright);
    const need = run.large ? 3 : 4.5;
    if (!worst || ratio - need < worst.ratio - worst.need) worst = { ratio, need, where: run.where };
  }
  return worst;
}

/* Settling waits for fonts and the scroll position. */
const ARRIVE = 400;
const SETTLE = 300;

/* One teal-accented page, one gold, one lime — the three the accent levelling
   has to hold together — plus the home page's hero, which is the one place on
   the site where an object with its own light in it stands behind the words. */
const PAGES: Array<[string, string]> = [
  ['index.html', 'the home page, teal'],
  ['experience.html', 'a chapter page, teal'],
  ['spellbomb.html', 'a case study, gold'],
  ['owcs-comp-tracker.html', 'a case study, lime'],
  ['about.html', 'a page that opens on a paragraph'],
];

const VIEWPORTS: Array<[string, number, number]> = [
  ['1440x900', 1440, 900],
  ['390x844', 390, 844],
];

for (const [url, what] of PAGES) {
  for (const [size, width, height] of VIEWPORTS) {
    test(`text clears its contrast floor over its rendered backdrop — ${what}, ${size}`, async ({ page }) => {
      test.slow();
      await page.setViewportSize({ width, height });
      await page.goto(url, { waitUntil: 'load' });

      await page.waitForTimeout(ARRIVE);

      let measured = 0;
      for (const at of [0, 0.5]) {
        await page.evaluate((frac) => {
          const doc = document.documentElement;
          window.scrollTo({ top: (doc.scrollHeight - window.innerHeight) * frac, behavior: 'instant' });
        }, at);
        await page.waitForTimeout(SETTLE);

        for (const [kind, selector] of [['body copy', BODY], ['display type', DISPLAY]] as const) {
          const worst = await worstContrast(page, selector);
          if (!worst) continue;
          measured++;
          expect(
            worst.ratio,
            `${kind} at scroll ${at} on ${url}: worst run is .${worst.where} at ` +
              `${worst.ratio.toFixed(2)}:1 against the rendered composite, needs ${worst.need}:1`
          ).toBeGreaterThanOrEqual(worst.need);
        }
      }
      /* A contrast test that found no text to measure has proved nothing at
         all, and would go on passing after somebody renamed every class in
         here. */
      expect(measured, 'no text was found to measure').toBeGreaterThan(0);
    });
  }
}
