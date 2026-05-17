/** @type {import('next').NextConfig} */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const nextConfig = {
  output: 'standalone',
  transpilePackages: ['antd', '@ant-design/icons', '@ant-design/nextjs-registry'],
  turbopack: {
    root: __dirname,
  },
  async rewrites() {
    const base =
      process.env.API_INTERNAL_BASE?.replace(/\/+$/, '') ||
      `http://127.0.0.1:${process.env.API_INTERNAL_PORT || '4000'}`;
    return [{ source: '/api/:path*', destination: `${base}/api/:path*` }];
  },
};

export default nextConfig;
