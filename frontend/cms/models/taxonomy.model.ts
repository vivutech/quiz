/** Danh mục / chủ đề (CMS list) */

export type CategoryRow = { id: string; name: string };

export type TopicRow = {
  id: string;
  name: string;
  categoryId: string;
  category?: { id: string; name: string };
};
