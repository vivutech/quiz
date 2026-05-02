'use client';

import { getToken } from '@/lib/api';
import {
  BookOutlined,
  CheckCircleOutlined,
  CustomerServiceOutlined,
  MailOutlined,
  RocketOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import {
  Button,
  Card,
  Col,
  Divider,
  Row,
  Space,
  Tag,
  Typography,
} from 'antd';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSiteConfig } from '@/lib/public-config';

export default function LandingPage() {
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    setLoggedIn(!!getToken());
  }, []);

  const primaryHref = loggedIn ? '/learn' : '/login';

  // CMS-driven branding & copy — fallback to hardcoded defaults while loading
  const { config: site } = useSiteConfig();
  const siteName = site?.general?.siteName || 'sQUIZ SFB';
  const siteSlogan = site?.general?.slogan || 'Ôn luyện & thi thử';
  const logoUrl = site?.header?.logoDesktopUrl || site?.branding?.logoUrl || '/landing/logo.jpeg';
  const isRemoteLogo = !!(site?.header?.logoDesktopUrl || site?.branding?.logoUrl);
  const ctaLabel = site?.header?.ctaLabel || (loggedIn ? 'Vào ôn luyện' : 'Bắt đầu thi thử');
  const ctaHref = site?.header?.ctaHref || primaryHref;
  const copyrightText =
    site?.footer?.copyrightText ||
    `© ${new Date().getFullYear()} ${siteName}. All rights reserved.`;

  return (
    <div className="landingRoot">
      <main>
        <section className="landingBanner">
          <header className="landingHeader">
            <div
              style={{
                maxWidth: 1120,
                margin: '0 auto',
                padding: '14px 20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
              }}
            >
              <Link href="/" style={{ textDecoration: 'none' }}>
                <span className="brandLockup">
                  {isRemoteLogo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoUrl}
                      alt={siteName}
                      width={34}
                      height={34}
                      className="brandLogoImg brandLogoImgOnDark"
                    />
                  ) : (
                    <Image
                      src={logoUrl}
                      alt={siteName}
                      width={34}
                      height={34}
                      className="brandLogoImg brandLogoImgOnDark"
                      priority
                    />
                  )}
                  <Typography.Title level={4} style={{ margin: 0 }} className="brandNameOnDark">
                    {siteName}
                  </Typography.Title>
                </span>
              </Link>
              <Space wrap size="middle">
                {loggedIn ? (
                  <>
                    <Link href="/learn">
                      <Button type="default">Ôn luyện</Button>
                    </Link>
                    <Link href="/learn/history">
                      <Button type="default">Lịch sử</Button>
                    </Link>
                    <Link href="/learn/profile">
                      <Button type="default">Hồ sơ</Button>
                    </Link>
                  </>
                ) : (
                  <Link href="/login">
                    <Button type="primary">Đăng nhập</Button>
                  </Link>
                )}
              </Space>
            </div>
          </header>

          <div className="landingBannerInner">
            {/* Hero */}
            <div className="landingSection" style={{ paddingTop: 26, paddingBottom: 26 }}>
              <Row gutter={[32, 32]} align="middle">
                <Col xs={24} lg={14}>
                  <div className="landingHeroTextPanel">
                    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                      <span className="landingHeroKicker">
                        <RocketOutlined /> {siteSlogan}
                      </span>

                      <Typography.Title
                        level={1}
                        style={{
                          margin: 0,
                          color: '#ffffff',
                          fontSize: 'clamp(1.75rem, 4vw, 2.6rem)',
                          lineHeight: 1.12,
                        }}
                      >
                        Ôn luyện vững — thi thử tự tin
                      </Typography.Title>

                      <Typography.Paragraph
                        style={{
                          color: 'rgba(255,255,255,0.88)',
                          fontSize: 16,
                          marginBottom: 0,
                          maxWidth: 640,
                        }}
                      >
                        Làm bài theo đề đã xuất bản, hệ thống tự lưu đáp án và giúp bạn xem lại kết quả để cải thiện điểm số.
                      </Typography.Paragraph>

                      <Space wrap size="middle">
                        <Link href={ctaHref}>
                          <Button type="primary" size="large" icon={<BookOutlined />} style={{ height: 44, paddingInline: 22 }}>
                            {ctaLabel}
                          </Button>
                        </Link>
                        {loggedIn && ctaHref !== '/learn/history' && (
                          <Link href="/learn/history">
                            <Button size="large" style={{ height: 44, paddingInline: 18 }}>
                              Xem lịch sử
                            </Button>
                          </Link>
                        )}
                      </Space>

                      <div className="landingHeroChips">
                        {['Theo Phần / Pool', 'Mục lục nhảy nhanh', 'Xem lại bài đã nộp'].map((t) => (
                          <span key={t} className="landingHeroChip">
                            {t}
                          </span>
                        ))}
                      </div>
                    </Space>
                  </div>
                </Col>
                <Col xs={24} lg={10}>
                  <div className="landingHeroCard">
                    <div style={{ padding: 20, borderBottom: '1px solid rgba(5,5,5,0.06)' }}>
                      <Typography.Text strong>Trung tâm ôn luyện &amp; thi thử</Typography.Text>
                    </div>
                    <div style={{ padding: 20 }}>
                      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                        <Typography.Paragraph type="secondary" style={{ margin: 0, fontSize: 13 }}>
                          Trải nghiệm được tối ưu cho thi thử: làm bài mượt, ít rối, theo dõi tiến độ rõ ràng.
                        </Typography.Paragraph>
                        <Divider style={{ margin: '0' }} />
                        <Space direction="vertical" size={8} style={{ width: '100%' }}>
                          {[
                            { title: 'Trong lúc làm', desc: 'Autosave realtime, hiển thị rõ “1 đáp án / nhiều đáp án”.' },
                            { title: 'Điều hướng', desc: 'Từng câu hoặc một trang; có mục lục để nhảy nhanh.' },
                            { title: 'Sau khi nộp', desc: 'Xem lại lịch sử và chi tiết bài đã hoàn thành.' },
                          ].map((x) => (
                            <div key={x.title} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                              <span style={{ color: '#1d8fcf', marginTop: 2 }}>
                                <CheckCircleOutlined />
                              </span>
                              <div>
                                <Typography.Text strong>{x.title}</Typography.Text>
                                <div>
                                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                                    {x.desc}
                                  </Typography.Text>
                                </div>
                              </div>
                            </div>
                          ))}
                        </Space>
                      </Space>
                    </div>
                  </div>
                </Col>
              </Row>
            </div>
          </div>
        </section>

        {/* Tính năng */}
        <section className="landingSection" style={{ paddingTop: 0 }}>
          <Typography.Title level={3} style={{ marginBottom: 8, textAlign: 'center' }}>
            Tập trung vào ôn luyện và thi thử
          </Typography.Title>
          <Typography.Paragraph type="secondary" style={{ textAlign: 'center', maxWidth: 720, margin: '0 auto 32px' }}>
            Thiết kế tối ưu để bạn làm bài nhanh, ít rối, dễ xem lại và cải thiện điểm số theo từng lượt thi.
          </Typography.Paragraph>
          <Row gutter={[20, 20]}>
            {[
              {
                icon: <ThunderboltOutlined style={{ fontSize: 22, color: '#1d8fcf' }} />,
                title: 'Làm bài mượt & rõ',
                desc: 'Nhóm câu theo Phần/Pool; điều hướng nhanh bằng mục lục; giảm cảm giác “màn đề thi thô”.',
              },
              {
                icon: <ThunderboltOutlined style={{ fontSize: 22, color: '#2563eb' }} />,
                title: 'Autosave realtime',
                desc: 'Hệ thống tự lưu đáp án trong lúc làm để bạn yên tâm, giảm rủi ro mất dữ liệu khi mạng chập chờn.',
              },
              {
                icon: <BookOutlined style={{ fontSize: 22, color: '#d97706' }} />,
                title: 'Thi thử theo đúng nhịp',
                desc: 'Hỗ trợ chế độ Từng câu / Một trang; hiển thị rõ “một đáp án” vs “nhiều đáp án”.',
              },
              {
                icon: <RocketOutlined style={{ fontSize: 22, color: '#7c3aed' }} />,
                title: 'Ôn lại có trọng tâm',
                desc: 'Xem lịch sử, mở chi tiết lượt thi để rà soát câu sai và phần còn yếu (tuỳ dữ liệu đề/chấm).',
              },
            ].map((f) => (
              <Col xs={24} sm={12} lg={6} key={f.title}>
                <Card className="landingFeatureCard" variant="outlined">
                  <Space direction="vertical" size="small">
                    {f.icon}
                    <Typography.Title level={5} style={{ margin: 0 }}>
                      {f.title}
                    </Typography.Title>
                    <Typography.Paragraph type="secondary" style={{ margin: 0, fontSize: 14 }}>
                      {f.desc}
                    </Typography.Paragraph>
                  </Space>
                </Card>
              </Col>
            ))}
          </Row>
        </section>
      </main>

      <footer className="landingFooter">
        <div className="landingFooterInner">
          <Row gutter={[24, 18]}>
            <Col xs={24} md={10} lg={9}>
              <div className="landingFooterBrand">
                <Typography.Title level={5} style={{ margin: 0 }}>
                  {siteName}
                </Typography.Title>
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  {siteSlogan ||
                    'Nền tảng ôn luyện & thi thử dành cho học viên. Hệ thống tự lưu bài, tổng hợp kết quả và hỗ trợ xem lại lịch sử làm bài.'}
                </Typography.Text>
                <Space wrap>
                  <Tag color="processing">Ôn luyện</Tag>
                  <Tag color="blue">Thi thử</Tag>
                  <Tag color="gold">Autosave</Tag>
                </Space>
              </div>
            </Col>

            <Col xs={12} md={7} lg={5}>
              <Typography.Text strong>Liên kết nhanh</Typography.Text>
              <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Link className="landingFooterLink" href={primaryHref}>
                  {loggedIn ? 'Vào ôn luyện' : 'Đăng nhập'}
                </Link>
                <Link className="landingFooterLink" href="/learn">
                  Danh sách đề
                </Link>
                <Link className="landingFooterLink" href="/learn/history">
                  Lịch sử &amp; điểm
                </Link>
              </div>
            </Col>

            <Col xs={12} md={7} lg={5}>
              <Typography.Text strong>Hỗ trợ</Typography.Text>
              <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  <CustomerServiceOutlined />{' '}
                  {site?.general?.hotline ? (
                    <a href={`tel:${site.general.hotline}`} style={{ color: 'inherit' }}>
                      {site.general.hotline}
                    </a>
                  ) : (
                    'Hỗ trợ học viên'
                  )}
                </Typography.Text>
                {site?.general?.contactEmail ? (
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    <MailOutlined />{' '}
                    <a href={`mailto:${site.general.contactEmail}`} style={{ color: 'inherit' }}>
                      {site.general.contactEmail}
                    </a>
                  </Typography.Text>
                ) : (
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    <MailOutlined /> support@squiz.local
                  </Typography.Text>
                )}
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  Giờ làm việc: 08:30–17:30 (T2–T6)
                </Typography.Text>
              </div>
            </Col>

            <Col xs={24} lg={5}>
              <Typography.Text strong>Chính sách</Typography.Text>
              <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  Bảo mật dữ liệu &amp; phân quyền theo tài khoản.
                </Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  Vui lòng không chia sẻ mật khẩu / token đăng nhập.
                </Typography.Text>
              </div>
            </Col>
          </Row>

          <div className="landingFooterHr" />

          <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {copyrightText}
            </Typography.Text>
            <Space wrap>
              <Link href={primaryHref}>
                <Button size="small" type="link">
                  {loggedIn ? 'Ôn luyện' : 'Đăng nhập'}
                </Button>
              </Link>
              {loggedIn && (
                <Link href="/learn/profile">
                  <Button size="small" type="link">
                    Hồ sơ
                  </Button>
                </Link>
              )}
            </Space>
          </Space>
        </div>
      </footer>
    </div>
  );
}
