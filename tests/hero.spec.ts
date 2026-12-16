import { test, expect, Page } from '@playwright/test';

/* THE HERO.
   ---------------------------------------------------------------------------
   The hero is the name, a short summary, two actions and a static
   at-a-glance panel. No WebGL, no 3D object, no continuous animation. The
   assertions below hold it to that, in every state: pointer, touch, reduced
   motion and no JavaScript. */

/* Everything below the fold is a promise the first viewport already made. */
const FIRST_VIEWPORT = [
  '@cvree',
  'Connor',
  'Eppolito',
  'Camarillo, California',
  'NREMT-certified EMT',
  'Health Science',
];

/* The three domains are gone as a control. These are the facts their panels
   held, and every one of them has to be readable on the page with nothing
   pressed, expanded or hovered. */
const OPEN_FACTS = [
  'NREMT',
  'CPT',
  'President',
];

async function ready(page: Page) {
  await page.evaluate(() => document.fonts.ready);
}

/* --- 1. no JavaScript ------------------------------------------------------ */

test.describe('with JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false });

  test('the at-a-glance panel is plain text, readable with no script', async ({ page }) => {
    await page.goto('index.html');
    const panel = page.locator('.sig__glance');
    await expect(panel).toBeVisible();
    const text = (await panel.innerText()).replace(/\s+/g, ' ');
    for (const fact of ['NREMT-Certified EMT', 'B.S. Health Science', 'President, CSUCI Esports Club', 'December 2026']) {
      expect(text).toContain(fact);
    }
  });

  test('no control is on screen that could not work', async ({ page }) => {
    await page.goto('index.html');
    /* The motion control has no motion to stop with no script running. */
    expect(await page.locator('[data-motion-toggle]:visible').count()).toBe(0);
    /* And the two things that used to be here are gone from the markup
       entirely rather than merely hidden. */
    expect(await page.locator('[data-sound-toggle]').count()).toBe(0);
    expect(await page.locator('[data-domains]').count()).toBe(0);
  });

  test('the name and both actions are readable without any animation', async ({ page }) => {
    await page.goto('index.html');
    await expect(page.locator('h1')).toContainText('Connor');
    for (const sel of ['.sig__title', '.sig__creed', '.sig__lede', '.sig__actions', '.sig__glance']) {
      const o = await page.locator(sel).evaluate((e) => Number(getComputedStyle(e).opacity));
      expect(o, `${sel} must be legible with no script`).toBeGreaterThan(0.99);
    }
  });

  test('the six rooms are six ordinary articles with ordinary links', async ({ page }) => {
    await page.goto('index.html');
    await expect(page.locator('.wk')).toHaveCount(6);
    const hrefs = await page.$$eval('.wk__t a', (as) => as.map((a) => a.getAttribute('href')));
    expect(hrefs).toEqual([
      'spellbomb.html', 'bellwether.html', 'phlebotomy-exam-prep.html',
      'manifester.html', 'owcs-comp-tracker.html', 'paper-animator.html',
    ]);
    /* And the rail is six same-page anchors, not a tab set. */
    const rail = await page.$$eval('[data-rail]', (as) => as.map((a) => a.getAttribute('href')));
    expect(rail).toEqual([
      '#w-spellbomb', '#w-bellwether', '#w-phlebotomy',
      '#w-manifester', '#w-owcs', '#w-paper-animator',
    ]);
  });

  test('every scene is its composed final frame', async ({ page }) => {
    await page.goto('index.html');
    /* The "Open live" pill is a hover-and-focus affordance, not part of the
       composed frame, so it is the one thing allowed to rest transparent. */
    const unfinished = await page.$$eval('.scene *:not(.openpill):not(.openpill *)', (els) =>
      els
        .filter((e) => {
          const c = getComputedStyle(e);
          if (c.display === 'none') return false;
          return Number(c.opacity) < 0.3;
        })
        .map((e) => (e as HTMLElement).className)
        .filter((c) => typeof c === 'string' && c.length)
    );
    expect(unfinished).toEqual([]);
  });
});

/* --- 2. the first viewport ------------------------------------------------ */

test.describe('the first viewport', () => {
  for (const [w, h] of [[1440, 900], [390, 844]] as const) {
    test(`${w}x${h}: identifies Connor without any interaction`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('index.html', { waitUntil: 'load' });
      await ready(page);

      const visibleText = await page.evaluate((vh) => {
        const out: string[] = [];
        document.querySelectorAll('.sig__copy, .sig__copy *').forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.top < vh && r.bottom > 0 && r.height > 0) out.push(el.textContent || '');
        });
        return out.join(' ').replace(/\s+/g, ' ');
      }, h);

      for (const fact of FIRST_VIEWPORT) {
        expect(visibleText, `"${fact}" must be in the first viewport at ${w}x${h}`).toContain(fact);
      }

      /* Both actions, above the fold, at full size. */
      for (const name of [/view projects/i, /résumé \(pdf\)/i]) {
        const link = page.getByRole('link', { name });
        const box = (await link.boundingBox())!;
        expect(box.y + box.height).toBeLessThanOrEqual(h);
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
    });
  }

  test('no capture of any kind appears above Projects', async ({ page }) => {
    await page.goto('index.html', { waitUntil: 'load' });
    const worksTop = await page.locator('[data-theatre]').evaluate((e) => e.getBoundingClientRect().top + window.scrollY);
    /* The space photograph behind the page is a background, not a capture. */
    const early = await page.$$eval('img:not([data-space] img)', (imgs, top) =>
      imgs
        .filter((i) => i.getBoundingClientRect().top + window.scrollY < (top as number))
        .map((i) => i.getAttribute('src') || ''),
      worksTop
    );
    expect(early).toEqual([]);
  });

  test('the hero holds no image, canvas, video or 3D scene', async ({ page }) => {
    await page.goto('index.html', { waitUntil: 'load' });
    expect(await page.locator('.sig img, .sig canvas, .sig video, .sig svg').count()).toBe(0);
    const threeD = await page.$$eval('.sig, .sig *', (els) =>
      els.filter((e) => getComputedStyle(e).transformStyle === 'preserve-3d' || getComputedStyle(e).perspective !== 'none').length
    );
    expect(threeD).toBe(0);
  });
});

/* --- 3. the simplification, asserted so it cannot come back ---------------- */

test.describe('what the hero no longer asks of anybody', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('index.html', { waitUntil: 'load' });
    await ready(page);
  });

  test('there is no tab set, no radio group and no hidden panel', async ({ page }) => {
    expect(await page.getByRole('radio').count()).toBe(0);
    expect(await page.locator('[role="tab"]').count()).toBe(0);
    expect(await page.locator('.sig [hidden], .sig [aria-expanded]').count()).toBe(0);
    /* Nothing inside the hero is display:none waiting for a press. */
    const hiddenInHero = await page.$$eval('.sig__copy *', (els) =>
      els.filter((e) => getComputedStyle(e).display === 'none').length
    );
    expect(hiddenInHero).toBe(0);
  });

  test('every fact the old panel held is open on the page, unpressed', async ({ page }) => {
    const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    for (const fact of OPEN_FACTS) expect(text).toContain(fact);
  });

  test('the masthead carries one control and three destinations', async ({ page }) => {
    const nav = page.locator('.masthead nav[aria-label="Primary"] a');
    await expect(nav).toHaveCount(3);
    expect(await nav.allInnerTexts()).toEqual(['Projects', 'Résumé', 'Contact']);
    expect(await page.locator('.masthead__in > button').count()).toBe(1);
    await expect(page.locator('.masthead__in > [data-motion-toggle]')).toBeVisible();
  });

  test('no page anywhere on the site carries a sound control', async ({ page }) => {
    for (const p of ['index.html', 'about.html', 'contact.html', 'resume.html']) {
      await page.goto(p, { waitUntil: 'load' });
      expect(await page.locator('[data-sound-toggle], .soundbtn').count(), p).toBe(0);
    }
  });

  test('the first viewport offers two actions and one aside, and no more', async ({ page }) => {
    /* Counted rather than described, because "a couple of links" is how a hero
       grows back to nine. Two buttons and the @cvree handle. */
    const links = await page.locator('.sig__copy a').count();
    expect(links).toBe(3);
  });
});

/* --- 5. touch and the coarse pointer -------------------------------------- */

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the media stage is never pinned, and every scene sits with its copy', async ({ page }) => {
    await page.goto('index.html', { waitUntil: 'load' });
    const sticky = await page.$$eval('.scene', (els) =>
      els.filter((e) => getComputedStyle(e).position === 'sticky').length
    );
    expect(sticky).toBe(0);

    for (const slug of ['spellbomb', 'phlebotomy', 'owcs']) {
      const inside = await page.evaluate(
        (s) => !!document.querySelector(`[data-wk="${s}"] [data-scene="${s}"]`),
        slug
      );
      expect(inside).toBe(true);
    }
  });

  test('interface captures stay large enough to read', async ({ page }) => {
    await page.goto('index.html', { waitUntil: 'load' });
    const tooSmall = await page.$$eval('.scene__shot', (els) =>
      els.map((e) => ({ w: e.getBoundingClientRect().width, s: e.getAttribute('src') }))
         .filter((x) => x.w > 0 && x.w < 150)
         .map((x) => `${x.s} ${Math.round(x.w)}px`)
    );
    expect(tooSmall).toEqual([]);
  });
});

/* --- 6. the theatre -------------------------------------------------------- */

test.describe('the six rooms', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('index.html', { waitUntil: 'load' });
    await ready(page);
  });

  test('the rail reports which room you are in, and how far through', async ({ page }) => {
    /* Six sections, each with its own settling window. Thirty seconds is the
       default for a test that clicks one thing, not for one that walks a whole
       document. */
    test.setTimeout(120_000);
    for (const [i, slug] of ['spellbomb', 'bellwether', 'phlebotomy', 'manifester', 'owcs', 'paper-animator'].entries()) {
      await page.locator(`#w-${slug}`).scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 1);
      await expect(page.locator(`[data-rail="${slug}"]`)).toHaveAttribute('aria-current', 'true', { timeout: 6000 });
      await expect(page.locator('[data-rail-n]')).toHaveText(String(i + 1).padStart(2, '0'));
      expect(await page.locator('[data-rail][aria-current="true"]').count()).toBe(1);
      const spine = await page.locator('[data-spine]').evaluate((e) => e.style.getPropertyValue('--spine'));
      expect(Number(spine)).toBeCloseTo((i + 1) / 6, 5);
    }
  });

  test('no inactive room is ever hidden — these are articles, not tabs', async ({ page }) => {
    await page.locator('#w-owcs').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    const hidden = await page.$$eval('.wk', (els) =>
      els.filter((e) => {
        const c = getComputedStyle(e);
        return c.display === 'none' || c.visibility === 'hidden' || e.hasAttribute('hidden');
      }).length
    );
    expect(hidden).toBe(0);
    expect(await page.locator('[role="tab"]').count()).toBe(0);
  });

  test('each room has its own motion law, made of things that can move', async ({ page }) => {
    const laws = await page.evaluate(() => ({
      order: document.querySelectorAll('[data-scene="phlebotomy"] .tube').length,
      fuse: document.querySelectorAll('[data-scene="spellbomb"] .tray__t').length,
      scan: document.querySelectorAll('[data-scene="owcs"] .rows__r').length,
      fold: document.querySelectorAll('[data-scene="manifester"] .fold__leaf').length,
      cite: document.querySelectorAll('[data-scene="paper-animator"] .cite__thread').length,
      accumulate: document.querySelectorAll('[data-scene="bellwether"] .scene__line').length,
    }));
    expect(laws.order).toBe(6);
    expect(laws.fuse).toBe(11);
    expect(laws.scan).toBe(5);
    expect(laws.fold).toBe(2);
    expect(laws.cite).toBe(1);
    expect(laws.accumulate).toBe(1);

    const seats = await page.$$eval('[data-scene="phlebotomy"] .tube', (els) =>
      els.map((e) => [
        Number(getComputedStyle(e).getPropertyValue('--i')),
        Number(getComputedStyle(e).getPropertyValue('--from')),
      ])
    );
    expect(seats.map((s) => s[0])).toEqual([0, 1, 2, 3, 4, 5]);
    expect(seats.filter(([i, from]) => i !== from).length).toBe(6);
  });

  test('no two rooms share a motion law', async ({ page }) => {
    const classes = await page.$$eval('.scene', (els) =>
      els.map((e) => Array.from(e.classList).find((c) => c.startsWith('scene--')))
    );
    expect(new Set(classes).size).toBe(6);
    expect(classes).not.toContain(undefined);
  });

  test('the Order of Draw drill is truthful about the six CLSI positions', async ({ page }) => {
    const tubes = await page.$$eval('[data-scene="phlebotomy"] .tube', (els) =>
      els.map((e) => (e.querySelector('.tube__l') as HTMLElement).textContent!.trim())
    );
    expect(tubes).toEqual([
      'Blood culture', 'Coagulation', 'Serum', 'Heparin', 'EDTA', 'Glycolytic inhibitor',
    ]);
  });

  test('every room keeps its case-study link one focusable step away', async ({ page }) => {
    for (const slug of ['spellbomb', 'bellwether', 'phlebotomy', 'manifester', 'owcs', 'paper-animator']) {
      const links = page.locator(`[data-wk="${slug}"] a:not(.scene__live)`);
      expect(await links.count(), `${slug} is one target, not three`).toBe(1);
    }
  });

  test('the picture of a deployed product opens the product, in a new tab, and says so', async ({ page }) => {
    for (const slug of ['spellbomb', 'bellwether', 'phlebotomy', 'manifester', 'owcs', 'paper-animator']) {
      const live = page.locator(`[data-wk="${slug}"] a.scene__live`);
      await expect(live).toHaveCount(1);
      await expect(live).toHaveAttribute('target', '_blank');
      await expect(live).toHaveAttribute('rel', /noopener/);
      await expect(live).toHaveAccessibleName(/^Open the live .+ in a new tab$/);
    }
  });

  test('the reconstructions are decorative; the article carries the facts', async ({ page }) => {
    for (const sel of ['.tubes', '.tray', '.rows', '.fold__line', '.cite__mark', '.scene__fuse']) {
      const el = page.locator(sel).first();
      await expect(el).toHaveAttribute('aria-hidden', 'true');
    }
    /* A still keeps its alt; once its recording swaps in, the recording carries it as its label. */
    const alts = await page.$$eval('.scene__shot', (els) =>
      els.map((e) => (e.getAttribute('alt') || e.getAttribute('aria-label') || '').length)
    );
    expect(alts.length).toBeGreaterThanOrEqual(8);
    expect(Math.min(...alts)).toBeGreaterThan(60);
  });
});

/* --- 7. the hard limits ---------------------------------------------------- */

test('Save-Data gets the whole hero and no module at all', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { get: () => ({ saveData: true }) });
  });
  const scripts: string[] = [];
  page.on('request', (r) => r.resourceType() === 'script' && scripts.push(r.url()));
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  expect(scripts.map((u) => u.split('/').pop())).toEqual(['site.js']);
  expect(await page.locator('canvas').count()).toBe(0);
  await expect(page.locator('.sig__glance')).toBeVisible();
  await ctx.close();
});

test('nothing in the hero is animated after it has painted', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('index.html', { waitUntil: 'load' });
  /* The card's one-time entrance (about 1.5 s) is allowed; nothing may still
     be running after it. */
  await page.waitForTimeout(2200);
  const running = await page.evaluate(() =>
    document.getAnimations().filter((a) => {
      const t = (a.effect as KeyframeEffect | null)?.target as Element | null;
      return a.playState === 'running' && !!t && !!t.closest('.sig');
    }).length
  );
  expect(running).toBe(0);
});

test('a visitor who ignores the hero entirely still gets the whole page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('index.html', { waitUntil: 'load' });
  await ready(page);
  await expect(page.locator('.wk')).toHaveCount(6);
  await page.locator('#w-paper-animator').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-scene="paper-animator"] .scene__shot').first()).toBeVisible();
});
