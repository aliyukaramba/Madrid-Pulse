// Deterministic checks applied after schema validation. Pure functions, unit-tested.
// The model proposes; these rules decide what may move forward.
import type { Classification } from './schema';

export type Decision = 'CLASSIFIED' | 'NEEDS_REVIEW' | 'IGNORED';

export interface GuardrailInput {
  classification: Classification;
  sourceText: string;
  confidenceThreshold: number;
  enabledCategories: readonly string[];
}

export interface GuardrailResult {
  decision: Decision;
  /** Players the source text actually names. Unverified names are removed. */
  verifiedPlayers: Classification['players'];
  droppedPlayers: string[];
  /** Match details that the source text actually contains. Others are set to null. */
  verifiedMatchDetails: Classification['matchDetails'];
  reasons: string[];
}

function normalise(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** True if the name appears in the source text (accent- and case-insensitive). */
export function namedInSource(name: string, sourceText: string): boolean {
  return normalise(sourceText).includes(normalise(name));
}

export function evaluateGuardrails(input: GuardrailInput): GuardrailResult {
  const { classification: c, sourceText, confidenceThreshold, enabledCategories } = input;
  const reasons: string[] = [];

  // Match details are kept only if the post text contains them. Scores and times must match exactly.
  const md = c.matchDetails;
  const verifiedMatchDetails: Classification['matchDetails'] = {
    opponent: md.opponent && namedInSource(md.opponent, sourceText) ? md.opponent : null,
    competition: md.competition && namedInSource(md.competition, sourceText) ? md.competition : null,
    kickoff: md.kickoff && namedInSource(md.kickoff, sourceText) ? md.kickoff : null,
    stadium: md.stadium && namedInSource(md.stadium, sourceText) ? md.stadium : null,
    score: md.score && namedInSource(md.score, sourceText) ? md.score : null,
  };
  const unverifiedDetails = (Object.keys(md) as (keyof typeof md)[]).filter((k) => md[k] && verifiedMatchDetails[k] === null);
  if (unverifiedDetails.length) reasons.push(`Dropped match details not in source: ${unverifiedDetails.join(', ')}`);

  // Players must be named in the source. Anything else is removed, not trusted.
  const verifiedPlayers = c.players.filter((p) => namedInSource(p.name, sourceText));
  const droppedPlayers = c.players.filter((p) => !namedInSource(p.name, sourceText)).map((p) => p.name);
  if (droppedPlayers.length) reasons.push(`Removed players not named in source: ${droppedPlayers.join(', ')}`);

  if (!c.important) {
    return { decision: 'IGNORED', verifiedPlayers, droppedPlayers, verifiedMatchDetails, reasons: [...reasons, 'Not important'] };
  }
  if (!enabledCategories.includes(c.category)) {
    return { decision: 'IGNORED', verifiedPlayers, droppedPlayers, verifiedMatchDetails, reasons: [...reasons, `Category ${c.category} is disabled`] };
  }

  // Anything below is sent to a human, not published.
  let decision: Decision = 'CLASSIFIED';
  const flag = (msg: string) => {
    decision = 'NEEDS_REVIEW';
    reasons.push(msg);
  };

  if (c.confidence < confidenceThreshold) {
    flag(`Confidence ${c.confidence.toFixed(2)} below threshold ${confidenceThreshold.toFixed(2)}`);
  }
  if (droppedPlayers.length) {
    flag('Model named players the source does not mention');
  }
  if (c.category === 'STARTING_XI' && verifiedPlayers.length !== 11) {
    flag(`Starting XI needs exactly 11 verified players, found ${verifiedPlayers.length}`);
  }
  if (c.category === 'TRANSFER_NEWS' && c.transferConfirmation !== 'OFFICIAL') {
    flag('Transfer is not officially confirmed');
  }
  if (c.category === 'INJURY_UPDATE' && c.transferConfirmation !== 'NOT_APPLICABLE') {
    // Injuries never carry transfer status; a mismatch means the output is unreliable.
    flag('Inconsistent output for injury update');
  }
  // The caption must not repeat a name we removed.
  const captionNorm = normalise(c.caption);
  const leaked = droppedPlayers.filter((n) => captionNorm.includes(normalise(n)));
  if (leaked.length) flag(`Caption mentions unverified player(s): ${leaked.join(', ')}`);

  return { decision, verifiedPlayers, droppedPlayers, verifiedMatchDetails, reasons };
}
