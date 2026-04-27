/**
 * Screenshot script for sQUIZ SFB user guide
 * Uses Playwright to capture all major feature pages
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_URL = 'http://localhost:3002';
const SCREENSHOTS_DIR = path.join(__dirname, 'screenshots');

fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

async function delay(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function shot(page, filename) {
  await delay(1500);
  // Scroll to top first
  await page.evaluate(() => window.scrollTo(0, 0));
  await delay(300);
  const filepath = path.join(SCREENSHOTS_DIR, filename);
  await page.screenshot({ path: filepath, fullPage: false });
  console.log('📸', filename);
  return filepath;
}

async function doLogin(page, email, password) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await delay(500);
  // Ant Design inputs - try multiple selector strategies
  await page.locator('#email, input[name="email"], input[id="email"]').first().fill(email);
  await page.locator('#password, input[name="password"], input[type="password"]').first().fill(password);
  await page.locator('button[type="submit"], .ant-btn-primary').first().click();
  // Wait for navigation away from login
  await page.waitForURL(url => !url.href.includes('/login'), { timeout: 15000 }).catch(() => {});
  await delay(1500);
  console.log('  ✓ Logged in as:', email, '| URL:', page.url());
}

async function run() {
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  });

  const screenshots = {};

  // ────────────────────────────────────────────────────────────────────────────
  // PHASE 1 — Login page (before auth)
  // ────────────────────────────────────────────────────────────────────────────
  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p1 = await ctx1.newPage();
  await p1.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  screenshots.login = await shot(p1, '01-login.png');
  await ctx1.close();

  // ────────────────────────────────────────────────────────────────────────────
  // PHASE 2 — Student flow
  // ────────────────────────────────────────────────────────────────────────────
  console.log('\n🎓 Student flow...');
  const sCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const sp = await sCtx.newPage();

  await doLogin(sp, 'quang.bui@squiz.local', 'Student@123');

  // Home
  await sp.goto(`${BASE_URL}/learn`, { waitUntil: 'networkidle' });
  screenshots.home = await shot(sp, '02-home.png');

  // Exams list
  await sp.goto(`${BASE_URL}/learn/exams`, { waitUntil: 'networkidle' });
  screenshots.exams = await shot(sp, '03-exams.png');

  // Attempt start — click first "Làm bài" button
  try {
    const btn = sp.locator('button:has-text("Làm bài"), a:has-text("Làm bài")').first();
    await btn.waitFor({ timeout: 5000 });
    const href = await btn.getAttribute('href');
    if (href) {
      await sp.goto(`${BASE_URL}${href}`, { waitUntil: 'networkidle' });
    } else {
      await btn.click();
      await sp.waitForLoadState('networkidle');
    }
    screenshots.attemptStart = await shot(sp, '04-attempt-start.png');

    // Click start button
    const startBtn = sp.locator('button:has-text("Bắt Đầu"), button:has-text("Thi")').first();
    await startBtn.waitFor({ timeout: 5000 });
    await startBtn.click();
    await sp.waitForLoadState('networkidle');
    screenshots.inExam = await shot(sp, '05-in-exam.png');

    // Scroll down to show question
    await sp.mouse.wheel(0, 300);
    await delay(500);
    screenshots.inExamQ = await shot(sp, '05b-in-exam-question.png');
  } catch (e) {
    console.log('  ⚠ Attempt flow:', e.message.split('\n')[0]);
  }

  // Contest list
  await sp.goto(`${BASE_URL}/learn/contest`, { waitUntil: 'networkidle' });
  screenshots.contestList = await shot(sp, '06-contest-list.png');

  // Scroll down to see more contests
  await sp.mouse.wheel(0, 300);
  await delay(400);
  screenshots.contestListScroll = await shot(sp, '06b-contest-list-scroll.png');

  // Contest detail
  try {
    await sp.goto(`${BASE_URL}/learn/contest`, { waitUntil: 'networkidle' });
    const detailLink = sp.locator('a:has-text("Xem chi tiết")').first();
    await detailLink.waitFor({ timeout: 5000 });
    await detailLink.click();
    await sp.waitForLoadState('networkidle');
    screenshots.contestDetail = await shot(sp, '07-contest-detail.png');

    // Registrants tab
    try {
      await sp.click('text="Người ghi danh"');
      await delay(1000);
      screenshots.contestRegistrants = await shot(sp, '07b-contest-registrants.png');
    } catch (e) {}
  } catch (e) {
    console.log('  ⚠ Contest detail:', e.message.split('\n')[0]);
  }

  // Leaderboard
  await sp.goto(`${BASE_URL}/learn/leaderboard`, { waitUntil: 'networkidle' });
  screenshots.leaderboard = await shot(sp, '08-leaderboard.png');
  await sp.mouse.wheel(0, 500);
  await delay(500);
  screenshots.leaderboardFull = await shot(sp, '08b-leaderboard-full.png');

  // Profile
  await sp.goto(`${BASE_URL}/learn/profile`, { waitUntil: 'networkidle' });
  screenshots.profile = await shot(sp, '09-profile.png');
  // Edit profile section
  try {
    await sp.click('button:has-text("Chỉnh sửa"), button:has-text("Sửa")');
    await delay(1000);
    screenshots.profileEdit = await shot(sp, '09b-profile-edit.png');
  } catch (e) {}

  // History
  await sp.goto(`${BASE_URL}/learn/history`, { waitUntil: 'networkidle' });
  screenshots.history = await shot(sp, '10-history.png');

  // Results summary
  await sp.goto(`${BASE_URL}/learn/results-summary`, { waitUntil: 'networkidle' });
  screenshots.results = await shot(sp, '11-results-summary.png');

  // Saved exams
  await sp.goto(`${BASE_URL}/learn/saved`, { waitUntil: 'networkidle' });
  screenshots.saved = await shot(sp, '12-saved-exams.png');

  // Notifications
  try {
    await sp.goto(`${BASE_URL}/learn`, { waitUntil: 'networkidle' });
    await sp.click('.ant-badge, [aria-label*="notification"], button:has(.anticon-bell)');
    await delay(800);
    screenshots.notifications = await shot(sp, '13-notifications.png');
  } catch (e) {}

  await sCtx.close();

  // ────────────────────────────────────────────────────────────────────────────
  // PHASE 3 — Teacher / Preview mode flow
  // ────────────────────────────────────────────────────────────────────────────
  console.log('\n👩‍🏫 Teacher flow...');
  const tCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const tp = await tCtx.newPage();

  // Try teacher accounts from seed
  const teacherAccounts = [
    'thao.pham@squiz.local',
    'duc.nguyen@squiz.local',
    'hanh.tran@squiz.local',
    'tuan.dang@squiz.local',
  ];
  let teacherOk = false;
  for (const email of teacherAccounts) {
    try {
      await doLogin(tp, email, 'Teacher@123');
      if (!tp.url().includes('/login')) {
        teacherOk = true;
        console.log('  ✓ Teacher:', email);
        break;
      }
    } catch (e) {}
  }

  if (teacherOk) {
    // Teacher home (same as student but with TEACHER badge)
    screenshots.teacherHome = await shot(tp, '14-teacher-home.png');

    // Teacher exam list
    await tp.goto(`${BASE_URL}/learn/exams`, { waitUntil: 'networkidle' });
    screenshots.teacherExams = await shot(tp, '15-teacher-exams.png');

    // Attempt start — PREVIEW mode
    try {
      const btn = tp.locator('button:has-text("Làm bài"), a:has-text("Làm bài")').first();
      await btn.waitFor({ timeout: 5000 });
      const href = await btn.getAttribute('href');
      if (href) {
        await tp.goto(`${BASE_URL}${href}`, { waitUntil: 'networkidle' });
      } else {
        await btn.click();
        await tp.waitForLoadState('networkidle');
      }
      screenshots.teacherPreviewStart = await shot(tp, '16-teacher-preview-start.png');

      // Start preview exam
      const previewBtn = tp.locator('button:has-text("Thi Thử"), button:has-text("Preview"), button:has-text("Bắt Đầu")').first();
      await previewBtn.waitFor({ timeout: 5000 });
      await previewBtn.click();
      await tp.waitForLoadState('networkidle');
      screenshots.teacherPreviewExam = await shot(tp, '17-teacher-preview-exam.png');
    } catch (e) {
      console.log('  ⚠ Teacher preview:', e.message.split('\n')[0]);
    }
  }

  await tCtx.close();
  await browser.close();

  // ────────────────────────────────────────────────────────────────────────────
  // Write manifest
  // ────────────────────────────────────────────────────────────────────────────
  const manifest = Object.entries(screenshots)
    .filter(([, fp]) => fs.existsSync(fp))
    .map(([key, filepath]) => ({ key, filepath, filename: path.basename(filepath) }));

  fs.writeFileSync(
    path.join(SCREENSHOTS_DIR, 'manifest.json'),
    JSON.stringify(manifest, null, 2)
  );

  console.log(`\n✅ ${manifest.length} screenshots saved to ${SCREENSHOTS_DIR}`);
}

run().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
