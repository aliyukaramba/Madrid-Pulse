// Importance scoring. Ranks posts by category priority scaled by model confidence.
// The publish decision uses confidence against the configured threshold, not this score.
import type { NewsCategory } from '../db/schema';

/** Priority per category, following the master prompt's ordering. */
export const CATEGORY_WEIGHT: Record<NewsCategory, number> = {
  STARTING_XI: 1.0,
  SQUAD_ANNOUNCEMENT: 0.95,
  TRANSFER_NEWS: 0.95,
  INJURY_UPDATE: 0.9,
  MATCH_RESULT: 0.9,
  PLAYER_ANNOUNCEMENT: 0.85,
  MATCHDAY: 0.85,
  PRESS_CONFERENCE: 0.7,
  CLUB_ANNOUNCEMENT: 0.7,
  TRAINING_NEWS: 0.2,
  OTHER: 0.1,
};

export function importanceScore(category: NewsCategory, confidence: number): number {
  const c = Math.min(1, Math.max(0, confidence));
  return Math.round(CATEGORY_WEIGHT[category] * c * 1000) / 1000;
}
