import { test, expect } from '@playwright/test';
import { PAGES } from './pages';

/* The three states this site promises: with no script, with reduced motion,
   and on a device that does not qualify for the cinematic layer. In all three
   the page must be complete — not a stripped-down version of itself. */

test.describe('with JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false });

  for (const p of PAGES) {
    test(`${p}: renders complete, navigable content`, async ({ page }) => {
      await page.goto(p);
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.locator('main')).toBeVisible();
      await expect(page.locator('nav[aria-label="Primary"] a').first()).toBeVisible();

      /* Nothing may be left hidden by a class the absent script would have set,
         and no canvas or loading state may survive. */
      const hidden = await page.$$eval('main [data-rise], main [data-motion]', (els) =>
        els.filter((e) => {
          const c = getComputedStyle(e);
          return Number(c.opacity) < 0.99 || c.visibility === 'hidden' || c.display === 'none';
        }).length
      );
      expect(hidden).toBe(0);
      expect(await page.locator('canvas').count()).toBe(0);

      const shots = await page.locator('main img').count();
      if (shots) await expect(page.locator('main img').first()).toBeVisible();
    });
  }

  test('the résumé and contact routes work', async ({ page }) => {
    await page.goto('index.html');
    const link = page.getByRole('link', { name: /résumé \(pdf\)/i });
    await expect(link).toHaveAttribute('href', 'assets/Connor-Eppolito-Resume.pdf');
    const res = await page.request.get('assets/Connor-Eppolito-Resume.pdf');
    expect(res.ok()).toBe(true);
    expect((await res.body()).subarray(0, 5).toString()).toBe('%PDF-');
  });
});

/* THE LIGHT PAGE.
   The home page used to carry a WebGL plane, a 3D logo and several endless
   animations. These tests keep them from coming back: no canvas, no WebGL
   context, no animation that loops, no backdrop blur, and the project
   recordings play only while on screen. */

async function looping(page) {
  return page.evaluate(() =>
    document.getAnimations()
      .filter((a) => a.playState === 'running' && (a.effect as KeyframeEffect | null)?.getTiming().iterations === Infinity)
      .map((a) => ((a.effect as KeyframeEffect).target as Element | null)?.className || '?')
  );
}

test.describe('the site is light on the device', () => {
  for (const p of PAGES) {
    test(`${p}: no canvas, no WebGL and no endless animation`, async ({ page }) => {
      await page.addInitScript(() => {
        (window as any).__gl = 0;
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: any[]) {
          if (/webgl/i.test(type)) (window as any).__gl++;
          return (get as any).call(this, type, ...rest);
        } as any;
      });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(p, { waitUntil: 'load' });
      await page.waitForTimeout(2500);
      expect(await page.locator('canvas').count()).toBe(0);
      expect(await page.evaluate(() => (window as any).__gl)).toBe(0);
      expect(await looping(page)).toEqual([]);
      const blurred = await page.$$eval('*', (els) =>
        els.filter((e) => {
          const c = getComputedStyle(e) as CSSStyleDeclaration & { webkitBackdropFilter?: string };
          return (c.backdropFilter && c.backdropFilter !== 'none') || (c.webkitBackdropFilter && c.webkitBackdropFilter !== 'none');
        }).length
      );
      expect(blurred).toBe(0);
    });
  }

  test('a recording plays only while it is on screen', async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('index.html', { waitUntil: 'load' });
    await page.locator('#w-spellbomb').scrollIntoViewIfNeeded();
    const v = page.locator('[data-wk="spellbomb"] video');
    await expect(v).toHaveCount(1, { timeout: 15000 });
    await expect.poll(() => v.evaluate((e: HTMLVideoElement) => e.paused), { timeout: 10000 }).toBe(false);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => v.evaluate((e: HTMLVideoElement) => e.paused), { timeout: 5000 }).toBe(true);
  });
});

test.describe('with prefers-reduced-motion: reduce', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  });

  test('no recording is fetched and nothing animates', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (r) => /\.mp4/.test(r.url()) && asked.push(r.url()));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('index.html', { waitUntil: 'load' });
    await page.locator('#w-spellbomb').scrollIntoViewIfNeeded();
    await page.waitForTimeout(3000);
    expect(asked).toEqual([]);
    expect(await page.locator('video').count()).toBe(0);
    await expect(page.locator('h1')).toBeVisible();
  });
});

test.describe('the motion control', () => {
  test('has an accessible name, a pressed state, and stops the recordings', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('index.html', { waitUntil: 'load' });
    const btn = page.locator('.masthead__in > [data-motion-toggle]');
    await expect(btn).toBeVisible();
    await expect(btn).toHaveAccessibleName(/reduce motion/i);
    await expect(btn).toHaveAttribute('aria-pressed', 'false');

    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
    await page.locator('#w-spellbomb').scrollIntoViewIfNeeded();
    await page.waitForTimeout(3000);
    const playing = await page.$$eval('video', (vs) => vs.filter((v) => !(v as HTMLVideoElement).paused).length);
    expect(playing).toBe(0);

    /* And it is remembered, without ever overriding the operating system. */
    await page.reload({ waitUntil: 'load' });
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  });
});

/* THE BACKGROUND AND THE CARD.
   Earth from the station sits behind the home page. It moves with the scroll
   through one transform, the veil over it darkens as the hero leaves, and with
   reduced motion the photograph holds still. The at-a-glance card tilts toward
   a mouse pointer and springs back. */
test.describe('the space background and the card', () => {
  test('the Earth moves with the scroll and the veil darkens', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('index.html', { waitUntil: 'load' });
    const earth = page.locator('[data-space-earth]');
    await expect(earth).toHaveCount(1);
    expect(await earth.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0)).toBe(true);
    const before = await earth.evaluate((e) => getComputedStyle(e).transform);
    /* scrollTo rather than a wheel: WebKit's driver does not always route a
       synthetic wheel over the sticky masthead to the document. */
    await page.evaluate(() => window.scrollTo(0, 1600));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
    await expect.poll(() => earth.evaluate((e) => getComputedStyle(e).transform)).not.toBe(before);
    const dim = await page.locator('[data-space-dim]').evaluate((e) => Number(getComputedStyle(e).opacity));
    expect(dim).toBeGreaterThan(0.5);
  });

  test('the photograph stays a size a GPU can hold, and its scale never changes on scroll', async ({ browser }) => {
    /* A 5600 px photograph re-rastered at a new scale every frame tore the
       page on large high-density screens. */
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto('index.html', { waitUntil: 'load' });
    const earth = page.locator('[data-space-earth]');
    expect(await earth.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBeLessThanOrEqual(3200);
    const scale = () => earth.evaluate((e) => {
      const m = new DOMMatrix(getComputedStyle(e).transform);
      return Math.hypot(m.a, m.b).toFixed(3);
    });
    const first = await scale();
    for (const y of [600, 2400, 9000]) {
      await page.evaluate((v) => window.scrollTo(0, v), y);
      await page.waitForTimeout(150);
      expect(await scale()).toBe(first);
    }
    await ctx.close();
  });

  test('with reduced motion the Earth holds still but the veil still darkens', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('index.html', { waitUntil: 'load' });
    await page.evaluate(() => window.scrollTo(0, 1600));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
    await page.waitForTimeout(600);
    expect(await page.locator('[data-space-earth]').evaluate((e) => getComputedStyle(e).transform)).toBe('none');
    const dim = await page.locator('[data-space-dim]').evaluate((e) => Number(getComputedStyle(e).opacity));
    expect(dim).toBeGreaterThan(0.5);
  });

  test('the card tilts toward the pointer and springs back', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('index.html', { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    const card = page.locator('.sig__glance');
    const box = (await card.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.15);
    await page.mouse.move(box.x + box.width * 0.92, box.y + box.height * 0.1, { steps: 4 });
    await expect(card).toHaveClass(/is-live/);
    expect(await card.evaluate((e) => (e as HTMLElement).style.getPropertyValue('--ry'))).not.toBe('0deg');
    await page.mouse.move(10, 880);
    await expect(card).not.toHaveClass(/is-live/);
  });
});
