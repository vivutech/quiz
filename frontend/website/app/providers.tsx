'use client';

// Patch antd v5 để tương thích với React 19 (Next.js 16 bundle React 19 nội bộ).
// Phải import TRƯỚC mọi thứ liên quan đến antd (kể cả AntdRegistry) — thiết lập
// unstableSetRender dùng createRoot của React 19. Đồng thời ngăn warning
// "[antd: compatible]" và "[Ant Design CSS-in-JS] cleanup function after unmount".
import '@ant-design/v5-patch-for-react-19';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { App, ConfigProvider } from 'antd';
import viVN from 'antd/locale/vi_VN';
import React from 'react';

/**
 * AntD theme tokens — đồng bộ với CSS custom properties trong globals.css.
 * fontFamily đọc từ biến --font-sans (next/font) nên các component AntD
 * cũng hiển thị bằng Inter (xem app/layout.tsx).
 */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AntdRegistry>
      <ConfigProvider
        locale={viVN}
        theme={{
          token: {
            colorPrimary: '#1d8fcf',
            colorInfo: '#2eabe2',
            colorLink: '#1d8fcf',
            // Soft ink thay cho #000000 mặc định — bớt chói, dễ đọc lâu.
            colorText: '#1e293b',
            colorTextHeading: '#0f172a',
            colorTextSecondary: '#475569',
            colorTextTertiary: '#64748b',
            fontFamily:
              "var(--font-sans), -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
            fontSize: 14,
            borderRadius: 8,
            borderRadiusLG: 12,
            borderRadiusSM: 6,
          },
          components: {
            Layout: {
              headerBg: '#ffffff',
              bodyBg: '#eef6fb',
            },
            Typography: {
              titleMarginBottom: '0.35em',
              titleMarginTop: '0',
              fontWeightStrong: 700,
            },
          },
        }}
      >
        <App>{children}</App>
      </ConfigProvider>
    </AntdRegistry>
  );
}
