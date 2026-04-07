/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  transpilePackages: ['antd', '@ant-design/icons', '@ant-design/nextjs-registry'],
  async rewrites() {
    const base =
      process.env.API_INTERNAL_BASE?.replace(/\/+$/, '') ||
      `http://127.0.0.1:${process.env.API_INTERNAL_PORT || '3000'}`;
    return [{ source: '/api/:path*', destination: `${base}/api/:path*` }];
  },
};

export default nextConfig;
