/** @type {import('next').NextConfig} */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Whitelist of hosts allowed to serve images via next/image. Without this,
 * <Image src=> with any external URL would either error in dev or render
 * unoptimized cross-origin content (XSS vector via attacker-controlled SVG).
 *
 * NEXT_PUBLIC_S3_PUBLIC_BASE_URL is the same origin BE writes into Topic
 * imageUrl. Set both NEXT_PUBLIC_S3_PUBLIC_BASE_URL (for the FE) and
 * S3_PUBLIC_BASE_URL (for the BE) — keep them aligned.
 */
function buildRemotePatterns() {
  const raw = process.env.NEXT_PUBLIC_S3_PUBLIC_BASE_URL;
  if (!raw) return [];
  try {
    const u = new URL(raw);
    return [
      {
        protocol: u.protocol.replace(':', ''),
        hostname: u.hostname,
        port: u.port || undefined,
        pathname: '/**',
      },
    ];
  } catch {
    return [];
  }
}

const nextConfig = {
  output: 'standalone',
  transpilePackages: ['antd', '@ant-design/icons', '@ant-design/nextjs-registry'],
  turbopack: {
    root: __dirname,
  },
  images: {
    remotePatterns: buildRemotePatterns(),
  },
  /**
   * Trình duyệt gọi /api/* cùng origin → proxy tới Nest (tránh NEXT_PUBLIC_API_URL sai cổng / trỏ nhầm CMS).
   * Docker: set API_INTERNAL_BASE=http://api:3000
   */
  async rewrites() {
    const base =
      process.env.API_INTERNAL_BASE?.replace(/\/+$/, '') ||
      `http://127.0.0.1:${process.env.API_INTERNAL_PORT || '4000'}`;
    return [{ source: '/api/:path*', destination: `${base}/api/:path*` }];
  },

  /**
   * Short-path redirects — user gõ /exams, /practice... không có prefix /learn
   * sẽ bị 404. Redirect về đúng URL thay vì để trắng trang.
   */
  async redirects() {
    const learnSubs = [
      'exams',
      'practice',
      'quick-test',
      'contest',
      'leaderboard',
      'history',
      'results',
      'saved',
      'profile',
      'notifications',
      'support',
      'topics',
      'my-exams',
      'daily-quest',
    ];
    return learnSubs.map((sub) => ({
      source: `/${sub}`,
      destination: `/learn/${sub}`,
      permanent: false,
    }));
  },
};

export default nextConfig;
