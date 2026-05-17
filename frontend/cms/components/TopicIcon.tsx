'use client';

/**
 * Renderer cho `Topic.iconCode`. Resolve code → React component từ
 * @ant-design/icons. Nếu code không tồn tại / null → fallback emoji 📚.
 *
 * Vì @ant-design/icons có hàng nghìn icon (≈ 800 KB nếu import all), chỉ
 * import các icon nằm trong catalog `topic-icons.ts` để tree-shaking đầu
 * vào nhỏ. Khi thêm icon mới vào catalog, NHỚ append vào `ICON_MAP` dưới.
 */

import {
  AlertOutlined,
  ApiOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BankOutlined,
  BookOutlined,
  BugOutlined,
  BulbOutlined,
  CalculatorOutlined,
  CarOutlined,
  CloudOutlined,
  CodeOutlined,
  CommentOutlined,
  CrownOutlined,
  DatabaseOutlined,
  DollarOutlined,
  EditOutlined,
  ExperimentOutlined,
  FileProtectOutlined,
  FileTextOutlined,
  FireOutlined,
  FormOutlined,
  GlobalOutlined,
  GoldOutlined,
  HeartOutlined,
  IdcardOutlined,
  InsuranceOutlined,
  LaptopOutlined,
  LineChartOutlined,
  MedicineBoxOutlined,
  ReadOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
  ShoppingCartOutlined,
  SolutionOutlined,
  SoundOutlined,
  StarOutlined,
  TagOutlined,
  TeamOutlined,
  TranslationOutlined,
  TrophyOutlined,
  WifiOutlined,
} from '@ant-design/icons';
import type { CSSProperties } from 'react';

const ICON_MAP: Record<string, React.ComponentType<{ style?: CSSProperties }>> = {
  AlertOutlined,
  ApiOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BankOutlined,
  BookOutlined,
  BugOutlined,
  BulbOutlined,
  CalculatorOutlined,
  CarOutlined,
  CloudOutlined,
  CodeOutlined,
  CommentOutlined,
  CrownOutlined,
  DatabaseOutlined,
  DollarOutlined,
  EditOutlined,
  ExperimentOutlined,
  FileProtectOutlined,
  FileTextOutlined,
  FireOutlined,
  FormOutlined,
  GlobalOutlined,
  GoldOutlined,
  HeartOutlined,
  IdcardOutlined,
  InsuranceOutlined,
  LaptopOutlined,
  LineChartOutlined,
  MedicineBoxOutlined,
  ReadOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
  ShoppingCartOutlined,
  SolutionOutlined,
  SoundOutlined,
  StarOutlined,
  TagOutlined,
  TeamOutlined,
  TranslationOutlined,
  TrophyOutlined,
  WifiOutlined,
};

export type TopicIconProps = {
  code?: string | null;
  size?: number;
  color?: string;
  /** Fallback content khi code null/unknown. Default 📚 emoji. */
  fallback?: React.ReactNode;
  style?: CSSProperties;
};

export function TopicIcon({ code, size = 18, color, fallback = '📚', style }: TopicIconProps) {
  const Cmp = code ? ICON_MAP[code] : undefined;
  if (!Cmp) {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: size,
          lineHeight: 1,
          ...style,
        }}
      >
        {fallback}
      </span>
    );
  }
  return <Cmp style={{ fontSize: size, color, ...style }} />;
}
