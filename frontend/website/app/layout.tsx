import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import Script from 'next/script';
import React from 'react';
import { Providers } from './providers';
import { buildPageMetadata, getServerPublicConfig } from '@/lib/server-public-config';
import './globals.css';

/**
 * Inter — font biến thể (variable) hiện đại, chuẩn công nghiệp cho dashboard
 * (Linear, Vercel, Notion…). Hỗ trợ đầy đủ dấu tiếng Việt. Sử dụng qua CSS
 * variable để Ant Design + code global cùng dùng.
 */
const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  display: 'swap',
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
});

/**
 * Generate root metadata từ system_settings (do CMS quản lý).
 * - Title, description, robots, favicon, OG image — tất cả đều dynamic
 * - SEO override theo path '/' (homepage) sẽ được apply nếu có
 */
export async function generateMetadata(): Promise<Metadata> {
  const built = await buildPageMetadata({ path: '/' });
  return built;
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const config = await getServerPublicConfig();
  const lang = config.general.locale === 'en' ? 'en' : 'vi';
  const ga = config.seo.googleAnalyticsId;
  const orgJsonLd = config.seo.jsonLdOrganization;

  return (
    <html lang={lang} className={inter.variable}>
      <head>
        {/* JSON-LD: Organization (Schema.org) — quản lý qua CMS settings/seo */}
        {orgJsonLd ? (
          <script
            type="application/ld+json"
            // eslint-disable-next-line react/no-danger
            // vbsec L2: escape "</script>" để không thoát khỏi thẻ <script> (XSS).
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(orgJsonLd).replace(/</g, '\\u003c'),
            }}
          />
        ) : null}
      </head>
      <body>
        {/* Google Analytics — load chỉ khi CMS đã cấu hình GA ID */}
        {ga ? (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${ga}`}
              strategy="afterInteractive"
            />
            <Script id="ga-init" strategy="afterInteractive">
              {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${ga}');`}
            </Script>
          </>
        ) : null}
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
