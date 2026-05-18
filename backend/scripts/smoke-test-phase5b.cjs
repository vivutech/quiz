#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-var-requires */
/**
 * CQ-9 — Smoke test cho các endpoint touching raw SQL hoặc chapter chain
 * (subject derive qua chapter.subjectId). Guard cho class of bug Phase 5b
 * đã miss: `$queryRaw` không type-check column → drop column gây runtime crash
 * sau deploy thay vì compile error.
 *
 * Usage:
 *   ADMIN_EMAIL=admin@squiz.local ADMIN_PASSWORD=Admin@123 \
 *     node scripts/smoke-test-phase5b.cjs
 *
 * Exit codes:
 *   0  → all endpoints pass shape + 200
 *   1  → at least 1 endpoint failed
 *   2  → setup error (login failed, backend down)
 *
 * Chạy trong CI mỗi deploy (hoặc cron staging). KHÔNG thay thế full Jest e2e
 * suite — đây là check tối thiểu cho regression "schema change vỡ raw SQL".
 */

const BASE_URL = process.env.BACKEND_URL || 'http://localhost:4000';
const EMAIL = process.env.ADMIN_EMAIL || 'admin@squiz.local';
const PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@123';

const TIMEOUT_MS = 15000;

let token = null;
let pass = 0;
let fail = 0;
const failures = [];

function log(line) {
  process.stdout.write(line + '\n');
}

async function fetchJson(path, opts = {}) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(BASE_URL + path, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {}),
      },
      signal: controller.signal,
    });
    const text = await res.text();
    let body;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    return { status: res.status, body };
  } finally {
    clearTimeout(t);
  }
}

async function expect(name, fn) {
  try {
    await fn();
    pass++;
    log(`  ✓ ${name}`);
  } catch (err) {
    fail++;
    const msg = err && err.message ? err.message : String(err);
    failures.push(`${name}: ${msg}`);
    log(`  ✗ ${name} — ${msg}`);
  }
}

async function login() {
  const r = await fetchJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (r.status !== 200 && r.status !== 201) {
    throw new Error(`Login HTTP ${r.status}: ${JSON.stringify(r.body).slice(0, 200)}`);
  }
  token = r.body && r.body.accessToken;
  if (!token) throw new Error('No accessToken in login response');
}

async function main() {
  log(`Smoke test → ${BASE_URL}`);
  log('');

  try {
    await login();
    log(`✓ Login ok (token ${token.slice(0, 16)}…)`);
  } catch (e) {
    log(`✗ Setup failed: ${e.message}`);
    process.exit(2);
  }
  log('');

  log('--- Group 1: chapter-chain Prisma queries ---');

  await expect('GET /api/questions returns array with subject + topic aliases', async () => {
    const r = await fetchJson('/api/questions');
    if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
    if (!Array.isArray(r.body)) throw new Error('not array');
    if (r.body.length === 0) return; // empty DB ok
    const q = r.body[0];
    if (!('subject' in q)) throw new Error('missing subject alias');
    if (!('topic' in q)) throw new Error('missing topic alias');
    if (!('chapter' in q)) throw new Error('missing chapter object');
  });

  await expect('GET /api/questions/picker returns items with topicId derived', async () => {
    const r = await fetchJson('/api/questions/picker?limit=3');
    if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
    if (!r.body || !Array.isArray(r.body.items)) throw new Error('bad shape');
    if (r.body.items.length === 0) return;
    const item = r.body.items[0];
    if (!('topicId' in item)) throw new Error('missing topicId field');
  });

  await expect('GET /api/topics returns array', async () => {
    const r = await fetchJson('/api/topics');
    if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
    if (!Array.isArray(r.body)) throw new Error('not array');
  });

  log('');
  log('--- Group 2: raw SQL aggregation (Phase 5b high-risk) ---');

  await expect('GET /api/learning-profile/me — raw SQL with chapter chain', async () => {
    const r = await fetchJson('/api/learning-profile/me');
    if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
    if (!r.body) throw new Error('empty body');
    // byTopic field must exist (output of raw SQL byTopicRaw); array can be empty if admin has no attempts
    if (!('byTopic' in r.body)) throw new Error('missing byTopic field');
  });

  await expect('GET /api/predictions/me — CQ-3 SQL aggregation', async () => {
    const r = await fetchJson('/api/predictions/me');
    if (r.status !== 200 && r.status !== 404) throw new Error(`HTTP ${r.status}`);
    if (r.status === 200 && r.body) {
      if (typeof r.body.passProbability !== 'number') throw new Error('missing passProbability');
      if (!r.body.factors) throw new Error('missing factors');
    }
  });

  log('');
  log('--- Group 3: snapshot integrity (TOPIC mode) ---');

  await expect('GET /api/practice/sessions/mine returns sessions list', async () => {
    const r = await fetchJson('/api/practice/sessions/mine?limit=5');
    if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
    // Either array or { items: [...] } shape
    const items = Array.isArray(r.body) ? r.body : r.body && r.body.items;
    if (!items) throw new Error('bad response shape');
  });

  await expect('GET /api/practice/sessions/topics — chapter chain aggregation', async () => {
    const r = await fetchJson('/api/practice/sessions/topics');
    if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
    if (!Array.isArray(r.body)) throw new Error('not array');
  });

  log('');
  log('--- Group 4: M2-5 student-facing aggregation ---');

  await expect('GET /api/me/courses returns array', async () => {
    const r = await fetchJson('/api/me/courses');
    if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
    if (!Array.isArray(r.body)) throw new Error('not array');
  });

  await expect('GET /api/me/classes returns array', async () => {
    const r = await fetchJson('/api/me/classes');
    if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
    if (!Array.isArray(r.body)) throw new Error('not array');
  });

  await expect('GET /api/me/classes/:id/feed returns shape (or skip if no class)', async () => {
    // Admin user not in any class — endpoint sẽ throw 404. Test against first class
    // user is member of, or skip if user has no classes.
    const cls = await fetchJson('/api/me/classes');
    if (cls.status !== 200 || !Array.isArray(cls.body) || cls.body.length === 0) {
      return; // no class to test, skip
    }
    const r = await fetchJson(`/api/me/classes/${cls.body[0].id}/feed`);
    if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
    if (!r.body || !('classInfo' in r.body) || !('weeks' in r.body))
      throw new Error('bad shape');
  });

  await expect('GET /api/me/assignments?status=upcoming returns array', async () => {
    const r = await fetchJson('/api/me/assignments?status=upcoming');
    if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
    if (!Array.isArray(r.body)) throw new Error('not array');
  });

  log('');
  log(`Result: ${pass} passed, ${fail} failed`);
  if (failures.length) {
    log('');
    log('Failures:');
    failures.forEach((f) => log('  - ' + f));
  }
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((e) => {
  log(`Unhandled error: ${e && e.stack ? e.stack : e}`);
  process.exit(2);
});
