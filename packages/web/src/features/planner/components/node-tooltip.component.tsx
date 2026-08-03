import type { NodeScore, TalentNode, TalentViolation } from '../types/talent-planner.type';
import { unratedReasonText } from '../utils/score-colour.util';

interface NodeTooltipProps {
  node: TalentNode;
  rank: number;
  score: NodeScore | undefined;
  violations: TalentViolation[];
  /** Node game key → display name, so a prerequisite reads as "Might" rather than `p_might`. */
  nameOf: (gameKey: string) => string;
}

const AFFORDABILITY_TEXT: Readonly<Record<string, string>> = {
  affordable: 'You can buy the next rank now',
  locked: 'Locked — a prerequisite is unmet',
  unaffordable: 'Costs more than the points you have left',
  maxed: 'Already at max rank',
};

const TIER_TEXT: Readonly<Record<string, string>> = {
  excellent: 'Excellent',
  strong: 'Strong',
  fair: 'Fair',
  weak: 'Weak',
  negligible: 'Negligible',
};

/**
 * Everything about a node, in the one place there is room for it.
 *
 * The graph replaced cards with 25px circles, which is the right shape for reading a tree and the
 * wrong one for reading a node — the cost, the effects and the reason a node is worth anything all
 * had nowhere to go. They go here.
 *
 * Every figure is the API's. The score wording in particular stays hedged on purpose: it is a
 * ranking, the two scales are not comparable, and an unrated node says why rather than showing a
 * zero.
 */
export function NodeTooltip({ node, rank, score, violations, nameOf }: NodeTooltipProps) {
  const unratedReason = unratedReasonText(score);

  return (
    <div className="max-w-64 space-y-1.5">
      <div>
        <p className="font-medium">{node.name}</p>
        <p className="opacity-80">
          {node.kind} · rank {rank}/{node.maxRank}
        </p>
      </div>

      {score !== undefined && score.nextRank !== null && (
        <p>
          Next rank costs <strong>{score.pointCost}</strong>
          {score.unlockCost > 0 && <> · unlocking it first costs {score.unlockCost}</>}
        </p>
      )}

      {node.effects.length > 0 && (
        <ul className="space-y-0.5">
          {node.effects.map((effect) => (
            <li key={effect.effectKey}>
              {formatEffectValue(effect.value)} {effect.effectKey}
              {effect.isPerRank ? ' per rank' : ' (once)'}
            </li>
          ))}
        </ul>
      )}

      {node.requires.length > 0 && (
        <p className="opacity-80">
          Needs any of: {node.requires.map((gameKey) => nameOf(gameKey)).join(', ')}
        </p>
      )}

      {score !== undefined && (
        <p className="opacity-80">
          {AFFORDABILITY_TEXT[score.affordability] ?? score.affordability}
        </p>
      )}

      {score?.statTier !== null && score?.statTier !== undefined && (
        <p>
          {TIER_TEXT[score.statTier] ?? score.statTier} on the stat scale
          <span className="opacity-80"> — a ranking, not a damage figure</span>
        </p>
      )}

      {(score?.statTier === null || score?.statTier === undefined) &&
        score?.specialTier !== null &&
        score?.specialTier !== undefined && (
          <p>
            {TIER_TEXT[score.specialTier] ?? score.specialTier} on the special scale
            <span className="opacity-80"> — not comparable to the stat scale</span>
          </p>
        )}

      {unratedReason !== undefined && <p className="opacity-80">{unratedReason}</p>}

      {violations.map((violation) => (
        <p key={violation.rule} className="font-medium">
          {violation.message}
        </p>
      ))}
    </div>
  );
}

/** A leading `+` reads as a bonus; the API sends the magnitude and the sign it means. */
function formatEffectValue(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}
