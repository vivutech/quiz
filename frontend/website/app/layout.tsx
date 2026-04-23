import { AntdRegistry } from '@ant-design/nextjs-registry';
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import React from 'react';
import { Providers } from './providers';
import './globals.css';

/**
 * Inter — font biến thể (variable) hiện đại, chuẩn công nghiệp cho dashboard
 * (Linear, Vercel, Notion…). Hỗ trợ đầy đủ dấu tiếng Việt. Sử dụng qua CSS
 * variable để Ant Design + code global cùng dùng.
 */
const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  display: 'swap',
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
});

export const metadata: Metadata = {
  title: 'sQUIZ SFB — Ôn luyện',
  description: 'Hệ thống ôn luyện & luyện thi',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={inter.variable}>
      <body>
        <AntdRegistry>
          <Providers>{children}</Providers>
        </AntdRegistry>
      </body>
    </html>
  );
}
