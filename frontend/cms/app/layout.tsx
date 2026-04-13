import { AntdRegistry } from '@ant-design/nextjs-registry';
import { ConfigProvider } from 'antd';
import viVN from 'antd/locale/vi_VN';
import type { Metadata } from 'next';
import React from 'react';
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
                Menu: {
                  darkItemBg: 'transparent',
                  darkSubMenuItemBg: 'rgba(0,0,0,0.12)',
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
