/** Danh mục / chủ đề (CMS list) */

export type CategoryRow = { id: string; name: string };

export type TopicRow = {
  id: string;
  code: string | null;
  name: string;
  categoryId: string;
  category?: { id: string; name: string };
};
