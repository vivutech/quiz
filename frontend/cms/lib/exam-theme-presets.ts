/**
 * CMS-side mirror of website/lib/exam-theme-presets.ts.
 * Used in the exam edit form's theme picker.
 *
 * Keep keys + gradients in sync with the website file. Refactor candidate:
 * extract to monorepo shared package once we have one.
 */
export type ThemePresetKey =
  | 'slate'
  | 'ocean'
  | 'forest'
  | 'sunset'
  | 'royal'
  | 'ruby'
  | 'emerald'
  | 'mono';

export interface ThemePreset {
  key: ThemePresetKey | string;
  label: string;
  description: string;
  gradient: string;
  accentColor: string;
  previewColor: string;
  bgImageUrl?: string | null;
  bgImageOpacity?: number;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    key: 'slate',
    label: 'Slate (mặc định)',
    description: 'Trung tính, dễ chịu cho mọi loại đề',
    gradient: 'linear-gradient(145deg,#1e293b 0%,#334155 55%,#475569 100%)',
    accentColor: '#64748b',
    previewColor: '#334155',
  },
  {
    key: 'ocean',
    label: 'Ocean',
    description: 'Xanh biển — phù hợp với đề tài chính, công nghệ',
    gradient: 'linear-gradient(145deg,#0c4a6e 0%,#0369a1 55%,#0284c7 100%)',
    accentColor: '#0284c7',
    previewColor: '#0369a1',
  },
  {
    key: 'forest',
    label: 'Forest',
    description: 'Xanh lá — phù hợp với đề y tế, môi trường',
    gradient: 'linear-gradient(145deg,#14532d 0%,#15803d 55%,#16a34a 100%)',
    accentColor: '#16a34a',
    previewColor: '#15803d',
  },
  {
    key: 'sunset',
    label: 'Sunset',
    description: 'Cam ấm — phù hợp với đề kỹ năng mềm, sáng tạo',
    gradient: 'linear-gradient(145deg,#7c2d12 0%,#c2410c 55%,#ea580c 100%)',
    accentColor: '#ea580c',
    previewColor: '#c2410c',
  },
  {
    key: 'royal',
    label: 'Royal',
    description: 'Tím royal — phù hợp với cuộc thi, đề chuyên môn',
    gradient: 'linear-gradient(145deg,#4c1d95 0%,#6d28d9 55%,#7c3aed 100%)',
    accentColor: '#7c3aed',
    previewColor: '#6d28d9',
  },
  {
    key: 'ruby',
    label: 'Ruby',
    description: 'Đỏ ruby — phù hợp với đề pháp luật, an toàn',
    gradient: 'linear-gradient(145deg,#7f1d1d 0%,#b91c1c 55%,#dc2626 100%)',
    accentColor: '#dc2626',
    previewColor: '#b91c1c',
  },
  {
    key: 'emerald',
    label: 'Emerald',
    description: 'Ngọc lục bảo — phù hợp với đề bảo hiểm, đầu tư',
    gradient: 'linear-gradient(145deg,#064e3b 0%,#047857 55%,#059669 100%)',
    accentColor: '#059669',
    previewColor: '#047857',
  },
  {
    key: 'mono',
    label: 'Monochrome',
    description: 'Đen trắng — tập trung tối đa, không phân tâm',
    gradient: 'linear-gradient(145deg,#0f172a 0%,#1e293b 55%,#334155 100%)',
    accentColor: '#475569',
    previewColor: '#1e293b',
  },
];
