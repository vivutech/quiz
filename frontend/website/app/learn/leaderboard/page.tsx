'use client';

import { BarChartOutlined } from '@ant-design/icons';
import { StubPage } from '@/components/learn/StubPage';

export default function LeaderboardPage() {
  return (
    <StubPage
      title="Bảng xếp hạng"
      subtitle="So tài với học viên khác qua điểm XP, tỉ lệ đúng và chuỗi học tập."
      description="Bảng xếp hạng tuần, tháng và theo kỳ thi đang được xây dựng. Hiện bạn có thể xem mini leaderboard ngay tại Trang chủ."
      icon={<BarChartOutlined />}
    />
  );
}
