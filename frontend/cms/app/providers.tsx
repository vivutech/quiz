'use client';

// Patch antd v5 cho React 19 — phải import TRƯỚC AntdRegistry/antd để
// unstableSetRender áp dụng kịp, nếu không sẽ thấy warning
// "[Ant Design CSS-in-JS] cleanup function after unmount".
import '@ant-design/v5-patch-for-react-19';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { App, ConfigProvider } from 'antd';
import viVN from 'antd/locale/vi_VN';
import React from 'react';

// Suppress known harmless AntD CSS-in-JS warning (StrictMode + Turbopack dev)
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
          colorSuccess: '#52c41a',
          colorWarning: '#faad14',
          colorError: '#f5222d',

          borderRadius: 8,
          borderRadiusSM: 6,
          borderRadiusLG: 12,
          borderRadiusXS: 4,

          fontFamily:
            "'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
          fontSize: 14,
          fontSizeLG: 15,
          fontSizeSM: 12,
          fontSizeXL: 17,
          fontSizeHeading3: 18,
          fontSizeHeading4: 16,
          fontSizeHeading5: 14,

          lineHeight: 1.6,
          lineHeightLG: 1.5,

          controlHeight: 36,
          controlHeightLG: 42,
          controlHeightSM: 28,

          paddingContentVertical: 12,
          paddingContentHorizontal: 16,

          boxShadow:
            '0 1px 3px rgba(0,0,0,0.06), 0 4px 12px rgba(29,143,207,0.06)',
          boxShadowSecondary:
            '0 4px 12px rgba(0,0,0,0.08), 0 8px 28px rgba(29,143,207,0.10)',

          motionDurationFast: '0.12s',
          motionDurationMid: '0.18s',
          motionDurationSlow: '0.26s',
          motionEaseInOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
        },
        components: {
          Layout: {
            headerBg: '#ffffff',
            bodyBg: '#f0f5fa',
            siderBg: 'transparent',
          },
          Menu: {
            darkItemBg: 'transparent',
            darkSubMenuItemBg: 'rgba(0,0,0,0.14)',
            darkItemSelectedBg: 'rgba(255,255,255,0.20)',
            darkItemHoverBg: 'rgba(255,255,255,0.12)',
            itemHeight: 40,
            collapsedIconSize: 16,
          },
          Card: {
            borderRadiusLG: 12,
            paddingLG: 20,
          },
          Button: {
            borderRadius: 8,
            fontWeight: 500,
            paddingInline: 16,
          },
          Input: {
            borderRadius: 8,
            paddingBlock: 7,
          },
          Select: {
            borderRadius: 8,
          },
          Table: {
            borderRadius: 0,
            headerBg: 'rgba(29,143,207,0.04)',
            rowHoverBg: 'rgba(29,143,207,0.04)',
            headerSortHoverBg: 'rgba(29,143,207,0.07)',
          },
          Tag: {
            borderRadius: 6,
          },
          Badge: {
            colorBgContainer: '#fff',
          },
          Statistic: {
            contentFontSize: 26,
          },
          Modal: {
            borderRadiusLG: 16,
          },
          Drawer: {
            borderRadiusLG: 16,
          },
          Tooltip: {
            borderRadius: 8,
            colorBgSpotlight: 'rgba(0,0,0,0.82)',
          },
        },
      }}
    >
      <App>{children}</App>
    </ConfigProvider>
    </AntdRegistry>
  );
}
