/** Danh mục / chủ đề (CMS list) */

export type CategoryRow = { id: string; name: string };

export type TopicStatus = 'ACTIVE' | 'HIDDEN' | 'ARCHIVED';

export type TopicRow = {
  id: string;
  code: string | null;
  name: string;
  categoryId: string;
  category?: { id: string; name: string };

  // ── Phase 1+ — topic-follow system ─────────────────────────────────
  slug?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  followerCount?: number;
  status?: TopicStatus;
  /** From `_count: { followers: true }` on the BE include — mirror of
   *  followerCount but always live (not the cached column). */
  _count?: { followers: number };
};
