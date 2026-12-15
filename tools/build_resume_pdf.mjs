/* Print resume.html to assets/Connor-Eppolito-Resume.pdf, the file every
   résumé link on the site opens. Run after changing pages/resume.html:

     python3 tools/build_pages.py && node tools/build_resume_pdf.mjs
*/
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'assets', 'Connor-Eppolito-Resume.pdf');
const exe = process.env.PW_CHROMIUM_PATH || undefined;

const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();
await page.goto(pathToFileURL(path.join(root, 'resume.html')).href, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.emulateMedia({ media: 'print' });
await page.pdf({ path: out, format: 'Letter', printBackground: false, preferCSSPageSize: true });
await browser.close();
console.log('wrote', path.relative(root, out));
