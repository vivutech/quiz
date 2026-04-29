/**
 * Topic cover image — upload constraints used by the CMS Upload component.
 *
 * AC-014 (per `tasks/2026-04-29-topic-follow-system/requirements.md` §11):
 *   - Frontend rejects non-image MIME at file-pick time.
 *   - 2MB cap to keep CDN/bandwidth predictable.
 *   - SVG excluded — script-vector. The BE service-layer additionally
 *     rejects `.svg` URLs as a defense in depth.
 *
 * Centralized so the values aren't duplicated in the upload handler and
 * the `<input accept=...>` attribute.
 */

export const TOPIC_COVER_MIME_ALLOWLIST = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const TOPIC_COVER_MAX_BYTES = 2 * 1024 * 1024; // 2 MiB

/** "image/jpeg,image/png,image/webp,image/gif" — for the `<input accept=...>`. */
export const TOPIC_COVER_ACCEPT_ATTR = TOPIC_COVER_MIME_ALLOWLIST.join(',');
