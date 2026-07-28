import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import type {
  ContextSelection,
  Objective,
  TargetOption,
  Variant,
} from '../types/target-context.type';
import {
  decodeTarget,
  encodeTarget,
  objectiveLabel,
  variantLabel,
} from '../utils/target-context-format.util';

interface ContextPickerProps {
  /** Straight from the API — the picker never holds a list of its own. */
  targets: TargetOption[];
  variants: Variant[];
  objectives: Objective[];
  selection: ContextSelection;
  onChange: (selection: ContextSelection) => void;
}

/**
 * "What am I fighting", asked once for every planner screen. It **emits** a selection; it does not
 * build a context — that is the API's job, and doing it here would be the rule-shaped calculation
 * non-negotiable 9 exists to keep out of `packages/web`.
 *
 * Every option comes from props, so a new hunt or a new objective appears without a front-end
 * change. Rendering from props is also what keeps it clear of the generated client (gotcha #5).
 */
export function ContextPicker({
  targets,
  variants,
  objectives,
  selection,
  onChange,
}: ContextPickerProps) {
  // A hunt is its spawn pool, and a pool is trash by definition — the API scales it that way and
  // ignores the variant. Leaving the control live would offer a choice that changes nothing.
  const variantApplies = selection.target.kind === 'monster';

  return (
    <Card>
      <CardHeader>
        <CardTitle>What are you fighting?</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Target</span>
          <select
            className="bg-background rounded border px-2 py-1"
            value={encodeTarget(selection.target)}
            onChange={(event) => {
              const target = decodeTarget(event.target.value);

              // Every monster option in this list *is* a hunt's stage boss, so picking one picks
              // its variant too. Leaving it on `monster` would scale the headliner as trash.
              if (target !== undefined) {
                onChange({
                  ...selection,
                  target,
                  variant: target.kind === 'monster' ? 'stage_boss' : 'monster',
                });
              }
            }}
          >
            {targets.map((target) => (
              <TargetOptions key={target.huntId} target={target} />
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Variant</span>
          <select
            className="bg-background rounded border px-2 py-1 disabled:opacity-50"
            value={selection.variant}
            disabled={!variantApplies}
            onChange={(event) => {
              onChange({ ...selection, variant: event.target.value as Variant });
            }}
          >
            {variants.map((variant) => (
              <option key={variant} value={variant}>
                {variantLabel(variant)}
              </option>
            ))}
          </select>
          <span className="text-muted-foreground text-xs">
            {variantApplies
              ? 'Which multiplier table this creature is fought under.'
              : 'A hunt is scaled as trash by definition — pick a stage boss to change this.'}
          </span>
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Optimise for</span>
          <select
            className="bg-background rounded border px-2 py-1"
            value={selection.objective}
            onChange={(event) => {
              onChange({ ...selection, objective: event.target.value as Objective });
            }}
          >
            {objectives.map((objective) => (
              <option key={objective} value={objective}>
                {objectiveLabel(objective)}
              </option>
            ))}
          </select>
          <span className="text-muted-foreground text-xs">
            {/*
              Said out loud rather than left to be discovered: the objective is on the contract so a
              planner added later does not change the shape, and no planner exists yet to read it.
            */}
            Carried on the selection, but no planner reads it yet — the context does not change.
          </span>
        </label>
      </CardContent>
    </Card>
  );
}

/**
 * A hunt, plus its stage boss when it declares one. The 18 hunts that declare none contribute one
 * option, not a placeholder — an undeclared boss is absent, never guessed.
 */
function TargetOptions({ target }: { target: TargetOption }) {
  return (
    <>
      <option value={encodeTarget({ kind: 'hunt', huntId: target.huntId })}>
        {target.huntName} (lvl {target.minLevel}+)
      </option>
      {target.stageBossMonsterId !== null && (
        <option value={encodeTarget({ kind: 'monster', monsterId: target.stageBossMonsterId })}>
          {target.huntName} — {target.stageBossName} (stage boss)
        </option>
      )}
    </>
  );
}
