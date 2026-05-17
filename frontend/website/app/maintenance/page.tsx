import { getServerPublicConfig } from '@/lib/server-public-config';

export const dynamic = 'force-dynamic';

/**
 * Maintenance page — render khi admin bật maintenance mode trong CMS.
 *
 * Lấy nội dung message + branding từ /public/config để admin có thể tuỳ
 * biến thông báo + giữ nhận diện thương hiệu.
 */
export default async function MaintenancePage() {
  const config = await getServerPublicConfig();
  const { maintenance, branding, general } = config;

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        background: `linear-gradient(160deg, ${branding.brandColor}11 0%, #ffffff 60%)`,
        fontFamily: 'var(--font-sans), system-ui, sans-serif',
      }}
    >
      <div
        style={{
          maxWidth: 520,
          textAlign: 'center',
          padding: '48px 32px',
          borderRadius: 24,
          background: '#fff',
          boxShadow: '0 12px 60px rgba(15, 23, 42, 0.08)',
          border: '1px solid rgba(15, 23, 42, 0.06)',
        }}
      >
        {branding.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={branding.logoUrl}
            alt={general.siteName}
            style={{ height: 56, marginBottom: 24 }}
          />
        ) : (
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              background: branding.brandColor,
              color: '#fff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 32,
              fontWeight: 800,
              marginBottom: 24,
            }}
          >
            {(general.siteName || 's').charAt(0)}
          </div>
        )}
        <h1 style={{ fontSize: 28, fontWeight: 800, marginBottom: 12, color: '#0f172a' }}>
          Hệ thống đang bảo trì
        </h1>
        <p style={{ fontSize: 16, color: '#475569', lineHeight: 1.6, marginBottom: 24 }}>
          {maintenance.message ||
            'Chúng tôi đang nâng cấp hệ thống để phục vụ bạn tốt hơn. Vui lòng quay lại sau ít phút.'}
        </p>
        {general.contactEmail ? (
          <p style={{ fontSize: 13, color: '#64748b' }}>
            Cần hỗ trợ?{' '}
            <a
              href={`mailto:${general.contactEmail}`}
              style={{ color: branding.brandColor, fontWeight: 600 }}
            >
              {general.contactEmail}
            </a>
          </p>
        ) : null}
      </div>
    </main>
  );
}
