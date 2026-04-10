import { BookOutlined, ClockCircleOutlined, IdcardOutlined } from '@ant-design/icons';
import { Button, Typography } from 'antd';
import Link from 'next/link';

export function LearnFooter() {
  const year = new Date().getFullYear();
  return (
    <div className="learnFooter">
      <div className="learnFooterInner">
        <div className="learnFooterGrid">
          <div className="learnFooterLeft">
            <Typography.Text strong className="learnFooterBrand">
              sQUIZ SFB
            </Typography.Text>
            <Typography.Text type="secondary" className="learnFooterDesc">
              Nền tảng ôn luyện &amp; thi thử — khu vực học viên.
            </Typography.Text>
          </div>

          <div className="learnFooterRight">
            <div className="learnFooterLinks">
              <Link href="/learn">
                <Button size="small" type="link" className="learnFooterLinkBtn">
                  <BookOutlined /> Đề luyện tập
                </Button>
              </Link>
              <Link href="/learn/history">
                <Button size="small" type="link" className="learnFooterLinkBtn">
                  <ClockCircleOutlined /> Lịch sử
                </Button>
              </Link>
              <Link href="/learn/profile">
                <Button size="small" type="link" className="learnFooterLinkBtn">
                  <IdcardOutlined /> Hồ sơ
                </Button>
              </Link>
            </div>
            <Typography.Text type="secondary" className="learnFooterCopy">
              © {year}
            </Typography.Text>
          </div>
        </div>
      </div>
    </div>
  );
}

