/**
 * Unified shell components for /learn pages.
 *
 * Phase 1 of the design system migration. Pages should consume these
 * instead of inline divs / .lpHeader / .mxHero / .examWelcomeHeader patterns.
 *
 * Usage:
 *   import { PageShell, PageHero, StatCard } from '@/components/learn/shell';
 */

export { PageShell } from './PageShell';
export type { PageShellWidth } from './PageShell';

export { PageHero } from './PageHero';
export type { PageHeroVariant } from './PageHero';

export { LoadingPlaceholder } from './LoadingPlaceholder';
export { EmptyState } from './EmptyState';
export { ErrorState } from './ErrorState';

export { StatCard } from './StatCard';
export type { StatTone } from './StatCard';
