'use client';

import { App, ConfigProvider } from 'antd';
import viVN from 'antd/locale/vi_VN';
import React from 'react';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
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
      <App>{children}</App>
    </ConfigProvider>
  );
}

