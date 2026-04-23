import {
  BookOutlined,
  ClockCircleOutlined,
  CustomerServiceOutlined,
  FileTextOutlined,
  HomeOutlined,
  IdcardOutlined,
  LineChartOutlined,
  MailOutlined,
  SaveOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import Link from 'next/link';

type FooterLink = {
  href: string;
  label: string;
  icon: React.ReactNode;
  external?: boolean;
};

type FooterColumn = {
  heading: string;
  links: FooterLink[];
};

const FOOTER_COLUMNS: FooterColumn[] = [
  {
    heading: 'Khám phá',
    links: [
      { href: '/learn', label: 'Trang chủ', icon: <HomeOutlined /> },
      { href: '/learn/practice', label: 'Đề luyện tập', icon: <BookOutlined /> },
      { href: '/learn/exams', label: 'Thi thử', icon: <FileTextOutlined /> },
      { href: '/learn/contest', label: 'Cuộc thi', icon: <TrophyOutlined /> },
    ],
  },
  {
    heading: 'Tài khoản',
    links: [
      { href: '/learn/profile', label: 'Hồ sơ', icon: <IdcardOutlined /> },
      { href: '/learn/results', label: 'Kết quả học tập', icon: <LineChartOutlined /> },
      { href: '/learn/history', label: 'Lịch sử làm bài', icon: <ClockCircleOutlined /> },
      { href: '/learn/saved', label: 'Đề đã lưu', icon: <SaveOutlined /> },
    ],
  },
  {
    heading: 'Hỗ trợ',
    links: [
      { href: '/learn/support', label: 'Trung tâm trợ giúp', icon: <CustomerServiceOutlined /> },
      { href: 'mailto:support@squiz.local', label: 'Liên hệ qua email', icon: <MailOutlined />, external: true },
    ],
  },
];

function FooterLinkItem({ link }: { link: FooterLink }) {
  const content = (
    <>
      <span className="learnFooterLinkIcon" aria-hidden>
        {link.icon}
      </span>
      <span>{link.label}</span>
    </>
  );

  if (link.external) {
    return (
      <a href={link.href} className="learnFooterLink">
        {content}
      </a>
    );
  }

  return (
    <Link href={link.href} className="learnFooterLink">
      {content}
    </Link>
  );
}

export function LearnFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="learnFooter" role="contentinfo">
      <div className="learnFooterInner">
        <div className="learnFooterMain">
          <div className="learnFooterBrand">
            <div className="learnFooterMark" aria-hidden>
              sQ
            </div>
            <div className="learnFooterBrandBody">
              <p className="learnFooterBrandName">sQUIZ SFB</p>
              <p className="learnFooterBrandDesc">
                Nền tảng ôn luyện &amp; thi thử nội bộ dành cho học viên SFB.
                Học mỗi ngày, tiến bộ mỗi tuần.
              </p>
            </div>
          </div>

          <nav className="learnFooterNav" aria-label="Liên kết chân trang">
            {FOOTER_COLUMNS.map((col) => (
              <div className="learnFooterCol" key={col.heading}>
                <h4 className="learnFooterColHead">{col.heading}</h4>
                <ul className="learnFooterColList" role="list">
                  {col.links.map((link) => (
                    <li key={link.href}>
                      <FooterLinkItem link={link} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="learnFooterBottom">
          <p className="learnFooterCopy">
            © {year} sQUIZ SFB · Nội bộ · Phiên bản dành cho học viên
          </p>
          <p className="learnFooterMeta" aria-label="Môi trường">
            <span className="learnFooterDot" aria-hidden />
            Hệ thống đang hoạt động
          </p>
        </div>
      </div>
    </footer>
  );
}
