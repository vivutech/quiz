import { redirect } from 'next/navigation';

/**
 * /learn/practice/s/[slug] — DEPRECATED redirect (FIX-4b).
 *
 * Trang subject detail giờ dùng layout sẵn có ở `/learn/topics/[slug]` (đã
 * production-tested với hero card + chapter cards "Các chương trong môn này" +
 * tabs Đề chính/Đề liên quan/Ôn luyện + 3 preset CTA Ôn nhanh/Tiêu chuẩn/Sâu).
 *
 * Route này giữ lại để các bookmark/external link đã share không vỡ — server
 * redirect 308 (permanent) tới canonical URL.
 */
export default async function SubjectDetailRedirect({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  redirect(`/learn/topics/${slug}`);
}
