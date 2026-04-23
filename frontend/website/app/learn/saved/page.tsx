'use client';

import { SaveOutlined } from '@ant-design/icons';
import { StubPage } from '@/components/learn/StubPage';

export default function SavedPage() {
  return (
    <StubPage
      title="Đề đã lưu"
      subtitle="Các đề bạn đánh dấu để làm lại hoặc ôn tập sau."
      description="Tính năng ghim đề yêu thích đang được triển khai. Sau khi cập nhật, bạn có thể lưu đề trực tiếp từ danh sách đề ở Trang chủ."
      icon={<SaveOutlined />}
    />
  );
}
