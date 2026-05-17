'use client';

import type { CSSProperties, ReactNode } from 'react';
import { Button, Dropdown, Space, Tooltip } from 'antd';
import type { MenuProps } from 'antd';
import { MoreOutlined } from '@ant-design/icons';

type Tone = 'primary' | 'violet' | 'emerald' | 'danger' | 'neutral';

const TONE: Record<Tone, { border: string; color: string; bg: string; shadow: string }> = {
  primary: {
    border: 'rgba(29, 143, 207, 0.65)',
    color: '#1d8fcf',
    bg: 'rgba(29, 143, 207, 0.10)',
    shadow: '0 6px 16px rgba(29, 143, 207, 0.14)',
  },
  violet: {
    border: 'rgba(124, 58, 237, 0.55)',
    color: '#7c3aed',
    bg: 'rgba(124, 58, 237, 0.10)',
    shadow: '0 6px 16px rgba(124, 58, 237, 0.12)',
  },
  emerald: {
    border: 'rgba(5, 150, 105, 0.55)',
    color: '#059669',
    bg: 'rgba(5, 150, 105, 0.10)',
    shadow: '0 6px 16px rgba(5, 150, 105, 0.12)',
  },
  danger: {
    border: 'rgba(255, 77, 79, 0.60)',
    color: 'rgba(255, 77, 79, 1)',
    bg: 'rgba(255, 77, 79, 0.08)',
    shadow: '0 6px 16px rgba(255, 77, 79, 0.14)',
  },
  neutral: {
    border: 'rgba(0, 0, 0, 0.18)',
    color: 'rgba(0, 0, 0, 0.78)',
    bg: 'rgba(0, 0, 0, 0.04)',
    shadow: '0 6px 16px rgba(0, 0, 0, 0.06)',
  },
};

const baseBtnStyle: CSSProperties = {
  width: 32,
  height: 32,
  paddingInline: 0,
  borderRadius: 8,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
};

export type ActionItem = {
  key: string;
  tooltip: string;
  icon: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: Tone;
  danger?: boolean;
  ariaLabel?: string;
  /**
   * Nếu set, item sẽ luôn nằm trong "More" dropdown thay vì hiển thị inline.
   * Dùng cho action ít gặp (stats, usages, lifecycle).
   */
  hideInPrimary?: boolean;
};

interface DashboardActionBarProps {
  items: (ActionItem | null | false | undefined)[];
  /**
   * Số button max hiển thị inline. Vượt số này → gom vào "More" dropdown.
   * Default: 3. Set 0 để gom hết vào dropdown.
   */
  maxVisible?: number;
}

export function DashboardActionBar({ items, maxVisible = 3 }: DashboardActionBarProps) {
  const filtered = items.filter((it): it is ActionItem => Boolean(it));
  const primary = filtered.filter((it) => !it.hideInPrimary);
  const forcedMore = filtered.filter((it) => it.hideInPrimary);

  // Items hiển thị inline = primary[:maxVisible]; phần dư + forced → dropdown
  const visible = primary.slice(0, maxVisible);
  const overflow = [...primary.slice(maxVisible), ...forcedMore];

  return (
    <Space size={6} wrap={false}>
      {visible.map((it) => {
        const tone: Tone = it.tone ?? (it.danger ? 'danger' : 'neutral');
        const toneCfg = TONE[tone];

        const btn = (
          <Button
            variant="outlined"
            danger={it.danger}
            icon={it.icon}
            onClick={it.onClick}
            disabled={it.disabled}
            aria-label={it.ariaLabel || it.tooltip}
            style={{
              ...baseBtnStyle,
              borderColor: toneCfg.border,
              color: toneCfg.color,
              background: toneCfg.bg,
              boxShadow: toneCfg.shadow,
            }}
          />
        );

        return (
          <Tooltip key={it.key} title={it.tooltip}>
            {it.disabled ? <span style={{ display: 'inline-flex' }}>{btn}</span> : btn}
          </Tooltip>
        );
      })}

      {overflow.length > 0 && (
        <Dropdown
          menu={{
            items: overflow.map<NonNullable<MenuProps['items']>[number]>((it) => ({
              key: it.key,
              icon: it.icon,
              label: it.tooltip,
              disabled: it.disabled,
              danger: it.danger,
              onClick: it.onClick,
            })),
          }}
          placement="bottomRight"
          trigger={['click']}
        >
          <Button
            variant="outlined"
            icon={<MoreOutlined />}
            aria-label="Thao tác khác"
            style={{
              ...baseBtnStyle,
              borderColor: TONE.neutral.border,
              color: TONE.neutral.color,
              background: TONE.neutral.bg,
            }}
          />
        </Dropdown>
      )}
    </Space>
  );
}
