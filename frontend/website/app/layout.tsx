import { AntdRegistry } from '@ant-design/nextjs-registry';
import { ConfigProvider } from 'antd';
import viVN from 'antd/locale/vi_VN';
import type { Metadata } from 'next';
import React from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'sQUIZ SFB — Ôn luyện',
  description: 'Hệ thống ôn luyện & luyện thi',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <AntdRegistry>
          <ConfigProvider
            locale={viVN}
            theme={{
              token: {
                colorPrimary: '#1d8fcf',
                colorInfo: '#2eabe2',
                colorLink: '#1d8fcf',
                borderRadiusLG: 12,
              },
              components: {
                Layout: {
                  headerBg: '#ffffff',
                  bodyBg: '#eef6fb',
                },
              },
            }}
          >
            {children}
          </ConfigProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
