/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  transpilePackages: ['antd', '@ant-design/icons', '@ant-design/nextjs-registry'],
  /**
   * Trình duyệt gọi /api/* cùng origin → proxy tới Nest (tránh NEXT_PUBLIC_API_URL sai cổng / trỏ nhầm CMS).
   * Docker: set API_INTERNAL_BASE=http://api:3000
   */
  async rewrites() {
    const base =
      process.env.API_INTERNAL_BASE?.replace(/\/+$/, '') ||
      `http://127.0.0.1:${process.env.API_INTERNAL_PORT || '3000'}`;
    return [{ source: '/api/:path*', destination: `${base}/api/:path*` }];
  },
};

export default nextConfig;
