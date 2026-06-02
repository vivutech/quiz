/**
 * SSRF guard cho URL do người dùng/admin cấu hình (vbsec M6).
 *
 * Dùng cho `baseUrl` của AI provider — admin có thể trỏ sang endpoint nội bộ
 * (cloud metadata 169.254.169.254, service nội bộ) để server tự fetch → SSRF.
 *
 * Kiểm tra theo HOSTNAME literal trong URL (không resolve DNS — đủ chặn case
 * config-driven; DNS-rebinding nằm ngoài phạm vi vì field này admin-only).
 */
import { BadRequestException } from '@nestjs/common';

const METADATA_HOSTS = new Set([
  '169.254.169.254',
  'metadata.google.internal',
  'metadata.goog',
  '100.100.100.200', // Alibaba metadata
]);

function ipv4Octets(host: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const o = m.slice(1).map(Number);
  if (o.some((n) => n > 255)) return null;
  return o;
}

/** Link-local (169.254/16) — luôn chặn (chứa dải metadata cloud). */
function isLinkLocal(host: string): boolean {
  const o = ipv4Octets(host);
  if (o && o[0] === 169 && o[1] === 254) return true;
  return host.startsWith('fe80:') || host.startsWith('[fe80:');
}

/** Loopback / private / unspecified. */
function isPrivateOrLoopback(host: string): boolean {
  const h = host.toLowerCase();
  if (h === 'localhost' || h === '::1' || h === '[::1]' || h === '0.0.0.0') return true;
  const o = ipv4Octets(h);
  if (!o) return false;
  const [a, b] = o;
  if (a === 127) return true; // loopback
  if (a === 10) return true; // private
  if (a === 192 && b === 168) return true; // private
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 0) return true; // 0.0.0.0/8
  return false;
}

/**
 * Ném BadRequestException nếu URL không an toàn.
 * @param opts.requireHttps  bắt buộc https (cho provider public như OpenAI)
 * @param opts.allowPrivate  cho phép localhost/private (cho self-hosted như Ollama)
 */
export function assertSafeProviderUrl(
  raw: string,
  opts: { requireHttps?: boolean; allowPrivate?: boolean } = {},
): void {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new BadRequestException('baseUrl không hợp lệ (URL sai định dạng).');
  }
  const proto = u.protocol.replace(':', '');
  if (proto !== 'http' && proto !== 'https') {
    throw new BadRequestException('baseUrl chỉ chấp nhận http hoặc https.');
  }
  if (opts.requireHttps && proto !== 'https') {
    throw new BadRequestException('baseUrl phải dùng https.');
  }
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (METADATA_HOSTS.has(host) || isLinkLocal(host)) {
    throw new BadRequestException(
      'baseUrl trỏ tới endpoint nội bộ/metadata bị chặn (SSRF).',
    );
  }
  if (!opts.allowPrivate && isPrivateOrLoopback(host)) {
    throw new BadRequestException(
      'baseUrl không được trỏ tới địa chỉ nội bộ/loopback.',
    );
  }
}
