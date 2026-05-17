/**
 * Slug helper for the topic-follow system.
 *
 * Mirrors the migration's PG-side backfill (unaccent + lowercase + dash) so a
 * topic created via the API gets the same slug shape as one slugified in
 * `prisma/migrations/20260429_topic_follow_system/migration.sql`.
 *
 * Used by TopicsService.create / update when admin clears the slug field —
 * so admins don't have to type slugs by hand for the common case.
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
  s = s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (s.length === 0) return '';
  if (s.length > 240) s = s.slice(0, 240);
  return s;
}

/**
 * Find a unique slug from `name`. If the base slug is taken, appends `-2`,
 * `-3`, … until a free one is found. Empty result (e.g. name was just
 * punctuation) gets a uuid-ish fallback.
 *
 * Caller passes `excludeId` when updating an existing topic so the topic's
 * own current slug doesn't count as a collision.
 */
export async function findUniqueSlug(
  prisma: PrismaService,
  name: string,
  excludeId?: string,
): Promise<string> {
  const base = slugifyVietnamese(name) || `topic-${Date.now().toString(36)}`;
  let candidate = base;
  let suffix = 2;
  // Bounded loop guard — names with hundreds of duplicates are pathological;
  // 1000 is far beyond any realistic admin scenario.
  for (let i = 0; i < 1000; i++) {
    const found = await prisma.subject.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!found || found.id === excludeId) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  // Extremely unlikely: append a timestamp to break the loop.
  return `${base}-${Date.now().toString(36)}`;
}
