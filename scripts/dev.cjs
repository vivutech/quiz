/**
 * Khởi động Redis (Docker) nếu cần, rồi chạy API + CMS + website
 * với PORT / CMS_PORT / WEBSITE_PORT từ `.env` gốc.
 */
const path = require('path');
const net = require('net');
const { spawnSync } = require('child_process');
const concurrently = require('concurrently');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const root = path.join(__dirname, '..');

function parseRedisTarget() {
  const raw = process.env.REDIS_URL;
  if (!raw || !raw.trim()) return null;
  try {
    const u = new URL(raw.includes('://') ? raw : `redis://${raw}`);
    return {
      host: u.hostname || 'localhost',
      port: u.port ? Number(u.port) : 6379,
    };
  } catch {
    return { host: 'localhost', port: 6379 };
  }
}

function waitForTcp(host, port, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    function attempt() {
      const socket = net.createConnection({ host, port }, () => {
        socket.end();
        resolve();
      });
      socket.on('error', () => {
        socket.destroy();
        if (Date.now() >= deadline) {
          reject(new Error(`Không mở được ${host}:${port} trong ${timeoutMs}ms`));
        } else {
          setTimeout(attempt, 350);
        }
      });
    }
    attempt();
  });
}

function dockerComposeUpRedis() {
  const r = spawnSync('docker', ['compose', 'up', '-d', 'redis'], {
    cwd: root,
    stdio: 'inherit',
    shell: false,
    windowsHide: true,
  });
  if (r.status === 0) return true;
  const legacy = spawnSync('docker-compose', ['up', '-d', 'redis'], {
    cwd: root,
    stdio: 'inherit',
    shell: false,
    windowsHide: true,
  });
  return legacy.status === 0;
}

function isLocalRedisHost(host) {
  const h = (host || '').toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '';
}

async function ensureRedisIfConfigured() {
  const target = parseRedisTarget();
  if (!target) {
    console.log('[dev] REDIS_URL trống — bỏ qua Docker Redis');
    return;
  }

  if (!isLocalRedisHost(target.host)) {
    console.log(
      `[dev] REDIS_URL trỏ tới ${target.host} — không khởi động Redis Docker (chỉ dùng cho localhost).`,
    );
    return;
  }

  console.log('[dev] Khởi động Redis (Docker): docker compose up -d redis …');
  const ok = dockerComposeUpRedis();
  if (!ok) {
    console.warn(
      '[dev] Không chạy được `docker compose up -d redis`. Kiểm tra Docker Desktop, hoặc chạy Redis sẵn / xoá REDIS_URL trong .env.',
    );
    return;
  }

  try {
    await waitForTcp(target.host, target.port);
    console.log(`[dev] Redis đã lắng nghe ${target.host}:${target.port}`);
  } catch (e) {
    console.warn('[dev]', e.message);
  }
}

// Use API_PORT (not PORT) so that preview_start's PORT injection for Next.js
// doesn't accidentally set the backend port to the CMS port.
const apiPort = process.env.API_PORT || '3000';
const cmsPort = process.env.CMS_PORT || '3001';
const webPort = process.env.WEBSITE_PORT || '3002';
const baseEnv = { ...process.env };

(async () => {
  await ensureRedisIfConfigured();

  const { result } = concurrently(
    [
      {
        command: 'npm run start:dev',
        cwd: path.join(root, 'backend'),
        name: 'api',
        env: { ...baseEnv, PORT: apiPort },
      },
      {
        command: 'npm run dev',
        cwd: path.join(root, 'frontend', 'cms'),
        name: 'cms',
        // Giữ cổng API gốc cho Next rewrite/Socket (PORT bị gán cổng CMS/website)
        env: {
          ...baseEnv,
          PORT: cmsPort,
          API_INTERNAL_PORT: apiPort,
          NEXT_PUBLIC_API_ENGINE_PORT: apiPort,
        },
      },
      {
        command: 'npm run dev',
        cwd: path.join(root, 'frontend', 'website'),
        name: 'web',
        env: {
          ...baseEnv,
          PORT: webPort,
          API_INTERNAL_PORT: apiPort,
          NEXT_PUBLIC_API_ENGINE_PORT: apiPort,
        },
      },
    ],
    {
      prefixColors: ['blue', 'magenta', 'green'],
      killOthersOn: ['failure'],
    },
  );

  result.then(
    () => process.exit(0),
    () => process.exit(1),
  );
})();
