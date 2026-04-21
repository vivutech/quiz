import type { TopicOption } from '@/models';

/** Option cho Select Ant Design: có thể gắn prefix danh mục (danh sách phẳng) hoặc chỉ tên chủ đề (sau khi đã chọn danh mục). */
export function topicSelectOptions(topicsList: TopicOption[], withCategoryPrefix: boolean) {
  return topicsList.map((t) => {
    const codePart = t.code ? ` (${t.code})` : '';
    const base = `${t.name}${codePart}`;
    const label =
      withCategoryPrefix && t.category?.name ? `${t.category.name} / ${base}` : base;
    return { value: t.id, label };
  });
}

export function topicsInCategory(topicsList: TopicOption[], categoryId: string | undefined) {
  if (!categoryId) return [];
  return topicsList.filter((t) => t.category?.id === categoryId);
}
