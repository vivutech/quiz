/**
 * Capture in-exam screenshots from an existing running attempt
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_URL = 'http://localhost:3002';
const SCREENSHOTS_DIR = path.join(__dirname, 'screenshots');

async function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

async function shot(page, filename) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await delay(600);
  const filepath = path.join(SCREENSHOTS_DIR, filename);
  await page.screenshot({ path: filepath });
  console.log('📸', filename);
}

async function run() {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });

  // Login as teacher (thao.pham) and navigate to existing attempt
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();

  // Login
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await delay(800);
  await page.locator('#email, input[name="email"]').first().fill('thao.pham@squiz.local');
  await page.locator('input[type="password"]').first().fill('Teacher@123');
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL(url => !url.href.includes('/login'), { timeout: 15000 }).catch(() => {});
  await delay(1500);

  // Navigate to the existing in-progress attempt
  await page.goto(`${BASE_URL}/learn/attempt/9d2b2bcb-5c3d-49e7-a3d7-2a771a9e70c9`, { waitUntil: 'networkidle' });
  await delay(2000);

  // Full in-exam screenshot
  await shot(page, '05-in-exam.png');

  // Scroll to show question details
  await page.mouse.wheel(0, 300);
  await delay(500);
  await shot(page, '05b-in-exam-question.png');

  // Also get teacher preview exam screenshot (same attempt since teacher is logged in)
  await page.evaluate(() => window.scrollTo(0, 0));
  await delay(500);
  await shot(page, '17-teacher-preview-exam.png');

  // Results page — navigate to history and click first completed result
  await page.goto(`${BASE_URL}/learn/history`, { waitUntil: 'networkidle' });
  await delay(1500);

  try {
    // Click on first completed attempt to view results
    const attemptLink = page.locator('a[href*="/learn/attempt/"]').first();
    await attemptLink.waitFor({ timeout: 5000 });
    await attemptLink.click();
    await page.waitForLoadState('networkidle');
    await delay(1500);
    await shot(page, '18-exam-results.png');
  } catch (e) {
    console.log('⚠ Results:', e.message.split('\n')[0]);
  }

  await ctx.close();
  await browser.close();
  console.log('✅ Done');
}

run().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
