/**
 * Shared placeholder helpers for topic UI.
 *
 * When a Topic has no `imageUrl` (admin hasn't uploaded a cover yet) we render
 * an emoji as a stable visual handle. The emoji is derived deterministically
 * from the topic id so the same topic always shows the same fallback — list
 * re-orders / re-fetches don't cause it to flicker.
 *
 * Lives in /lib (not /components) because the helper is consumed by both
 * components and pages. No JSX, no React imports — pure TS.
 *
 * Was duplicated across 5 files (TopicGridPicker, MyFollowedTopicsSection,
 * /learn/topics, /learn/topics/[slug], /learn/page) prior to this commit.
 */

export const TOPIC_PLACEHOLDER_EMOJIS = [
  '📚',
  '💡',
  '🎯',
  '🧠',
  '⚖️',
  '📊',
  '💻',
  '📝',
  '🔬',
  '🌐',
  '🎨',
  '🏛️',
] as const;

/** Stable emoji per topic id. Hash is the same djb2-ish polynomial used by
 *  the bento home page so the home and the explore page agree on the emoji
 *  for a given topic. */
export function emojiForTopic(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TOPIC_PLACEHOLDER_EMOJIS[h % TOPIC_PLACEHOLDER_EMOJIS.length];
}
