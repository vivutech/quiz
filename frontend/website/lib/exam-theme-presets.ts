/**
 * Curated theme presets for the exam attempt page (gradient background + accent).
 *
 * Picked over the previous "title-prefix → random gradient" approach because:
 * - That created unpredictable visuals; some looked harsh, some clashed with
 *   the post-submission light surface
 * - Admin had no way to set/override per-exam
 *
 * Now: admin picks a preset key from CMS form → backend stores in
 * `Exam.themePreset` → website resolves via this map.
 *
 * Each preset is tuned for ≥4.5:1 contrast on white text and uses a 3-stop
 * gradient with subtly desaturated end colors (not pure brand colors) so they
 * don't compete with question content.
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
  /** Small swatch for UI picker — pure solid for preview. */
  previewColor: string;
  /** Optional background image overlaid trên gradient với opacity. */
  bgImageUrl?: string | null;
  /** Opacity của lớp ảnh nền (0..1). Mặc định 0.3 nếu bgImageUrl set. */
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

const DEFAULT_PRESET = THEME_PRESETS[0];

/**
 * Resolve preset key → theme. Falls back to default if key unknown/null.
 *
 * @param themePreset Theme key stored on the exam (vd "slate", "custom_x")
 * @param themes Optional themes list (vd from /public/config). Khi pass vào
 *   sẽ ưu tiên list này trước khi fallback về THEME_PRESETS hardcoded — cho
 *   phép admin tạo custom theme và website resolve được key đó.
 */
export function resolveExamTheme(
  themePreset: string | null | undefined,
  themes?: ThemePreset[],
): ThemePreset {
  if (!themePreset) return (themes && themes[0]) || DEFAULT_PRESET;
  const list = themes && themes.length ? themes : THEME_PRESETS;
  const found = list.find((p) => p.key === themePreset);
  return found ?? DEFAULT_PRESET;
}
