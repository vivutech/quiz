import { AntdRegistry } from '@ant-design/nextjs-registry';
import type { Metadata } from 'next';
import React from 'react';
import { Providers } from './providers';
import './globals.css';

export const metadata: Metadata = {
  title: 'sQUIZ SFB — CMS',
  description: 'Quản trị ngân hàng câu hỏi & đề luyện tập',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <AntdRegistry>
          <Providers>{children}</Providers>
        </AntdRegistry>
      </body>
    </html>
  );
}
