/**
 * Topic-follow tunables — single source of truth for the FE.
 *
 * The values here MUST stay aligned with the BE rules in
 * `backend/src/topics/dto/complete-onboarding.dto.ts`:
 *   - MIN_TOPICS_TO_ONBOARD ≤ ArrayMinSize on the DTO (BE will reject
 *     fewer; FE disables the CTA before the request goes out).
 *   - SOFT_MAX_TOPICS_WARN < MAX_TOPICS_HARD (BE allows up to
 *     ArrayMaxSize; the FE pops a confirm at this threshold).
 *
 * If you bump these on the BE, bump them here. A future improvement is
 * to expose them via a `/topics/feed/config` endpoint so they're literally
 * shared, but two-place dup is acceptable for now (these are stable rules).
 */

/** Required minimum picks during onboarding (per plan §11 AC-003). */
export const MIN_TOPICS_TO_ONBOARD = 3;

/**
 * Soft cap — past this, FE pops a confirm dialog warning that
 * recommendations get diluted. Below the BE hard max so that
 * accidentally hitting the warn threshold doesn't soft-lock the user.
 */
export const SOFT_MAX_TOPICS_WARN = 30;

/** BE hard max — must equal class-validator @ArrayMaxSize on
 *  CompleteOnboardingDto. Exposed for FE display ("up to N"). */
export const MAX_TOPICS_HARD = 50;
