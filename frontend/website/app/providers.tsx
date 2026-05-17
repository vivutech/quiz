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

// ──────────────────────────────────────────────────────────────────────────
// Suppress known harmless warnings in dev mode (StrictMode + AntD CSS-in-JS).
// "You are registering a cleanup function after unmount" — fires when React
// Strict Mode double-renders conditional <Tag>/<Card> subtrees.
// Patch v5-patch-for-react-19 reduces but doesn't eliminate on Next 16 Turbopack.
// The warning has zero runtime effect (cleanup of dead StrictMode instance) —
// it's pure dev noise. Suppress only the specific warning string.
// ──────────────────────────────────────────────────────────────────────────
if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  const SUPPRESS_PATTERNS = [
    'Ant Design CSS-in-JS] You are registering a cleanup function after unmount',
  ];
  const originalWarn = console.warn.bind(console);
  const originalError = console.error.bind(console);
  const shouldSuppress = (args: unknown[]) =>
    args.some((a) => typeof a === 'string' && SUPPRESS_PATTERNS.some((p) => a.includes(p)));
  console.warn = (...args: unknown[]) => {
    if (shouldSuppress(args)) return;
    originalWarn(...args);
  };
  console.error = (...args: unknown[]) => {
    if (shouldSuppress(args)) return;
    originalError(...args);
  };
}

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
          // CSS Variable mode (antd ≥5.13). Emits theme tokens as CSS
          // custom properties instead of per-component runtime style
          // injection. Eliminates the "[Ant Design CSS-in-JS] You are
          // registering a cleanup function after unmount" warning that
          // races when conditional Tag/Card subtrees mount→unmount in
          // StrictMode (Next.js 16 dev). See:
          // https://ant.design/docs/react/css-variables
          cssVar: true,
          hashed: false,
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
