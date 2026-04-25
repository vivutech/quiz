'use client';

import { Segmented } from 'antd';
import type { Period } from './types';

type Props = {
  value: Period;
  onChange: (v: Period) => void;
};

const OPTIONS: { label: string; value: Period }[] = [
  { label: '7 ngày', value: '7d' },
  { label: '30 ngày', value: '30d' },
  { label: 'Tất cả', value: 'all' },
];

export function PeriodFilter({ value, onChange }: Props) {
  return (
    <Segmented
      options={OPTIONS}
      value={value}
      onChange={(v) => onChange(v as Period)}
      size="small"
    />
  );
}
