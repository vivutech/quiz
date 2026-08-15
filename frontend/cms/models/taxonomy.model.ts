/** Lĩnh vực / môn học (CMS list) */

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
  /** Phase X — mã icon từ catalog `lib/topic-icons.ts` (vd "BookOutlined"). */
  iconCode?: string | null;
  followerCount?: number;
  status?: TopicStatus;
  /** From `_count: { followers: true }` on the BE include — mirror of
   *  followerCount but always live (not the cached column). */
  _count?: { followers: number; chapters?: number; questions?: number };
};

/** Level (Phase 1) — trục năng lực, độc lập với Danh mục/Môn học/Chương. */
export type LevelRow = {
  id: string;
  code: string;
  name: string;
  orderIndex: number;
  description?: string | null;
  isActive: boolean;
  _count?: { questions: number };
};
