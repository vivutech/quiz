/**
 * Slug helper cho Category.
 *
 * Mirror logic của `prisma/migrations/20260518_category_slug/migration.sql` để
 * category tạo qua API có slug shape giống category đã backfill.
 *
 * Dùng bởi CategoriesService.create / update khi DTO không cung cấp slug —
 * admin không phải gõ slug tay cho case thường.
 */

import type { PrismaService } from '../../prisma/prisma.service';

const VIETNAMESE_DIACRITICS: Array<[RegExp, string]> = [
  [/[àáạảãâầấậẩẫăằắặẳẵ]/g, 'a'],
  [/[èéẹẻẽêềếệểễ]/g, 'e'],
  [/[ìíịỉĩ]/g, 'i'],
  [/[òóọỏõôồốộổỗơờớợởỡ]/g, 'o'],
  [/[ùúụủũưừứựửữ]/g, 'u'],
  [/[ỳýỵỷỹ]/g, 'y'],
  [/đ/g, 'd'],
  [/[ÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴ]/g, 'A'],
  [/[ÈÉẸẺẼÊỀẾỆỂỄ]/g, 'E'],
  [/[ÌÍỊỈĨ]/g, 'I'],
  [/[ÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠ]/g, 'O'],
  [/[ÙÚỤỦŨƯỪỨỰỬỮ]/g, 'U'],
  [/[ỲÝỴỶỸ]/g, 'Y'],
  [/Đ/g, 'D'],
];

/** Strip diacritics → lowercase → collapse non-alphanum to dash → trim dashes. */
export function slugifyVietnamese(input: string): string {
  let s = input;
  for (const [re, rep] of VIETNAMESE_DIACRITICS) s = s.replace(re, rep);
  s = s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (s.length === 0) return '';
  if (s.length > 240) s = s.slice(0, 240);
  return s;
}

/**
 * Find a unique slug for Category from `name`. Appends -2, -3, … khi conflict.
 * Caller pass `excludeId` khi update để slug của chính category đó không bị
 * coi là collision.
 */
export async function findUniqueCategorySlug(
  prisma: PrismaService,
  name: string,
  excludeId?: string,
): Promise<string> {
  const base = slugifyVietnamese(name) || `category-${Date.now().toString(36)}`;
  let candidate = base;
  let suffix = 2;
  for (let i = 0; i < 1000; i++) {
    const found = await prisma.category.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!found || found.id === excludeId) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  return `${base}-${Date.now().toString(36)}`;
}
