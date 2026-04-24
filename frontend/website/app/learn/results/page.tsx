'use client';

import { LineChartOutlined } from '@ant-design/icons';
import { StubPage } from '@/components/learn/StubPage';

export default function ResultsPage() {
  return (
    <StubPage
      title="Kết quả học tập"
      subtitle="Tổng hợp tiến độ, điểm số và phần kiến thức cần ôn thêm."
      description="Trang này sẽ hiển thị báo cáo chi tiết theo chủ đề và theo đề thi. Trong lúc chờ, bạn có thể xem nhanh tiến độ tổng quan tại Trang chủ và Lịch sử làm bài."
      icon={<LineChartOutlined />}
    />
  );
}
