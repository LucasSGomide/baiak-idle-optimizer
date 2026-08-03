import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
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
        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Target</span>
          <Select
            value={encodeTarget(selection.target)}
            onValueChange={(value) => {
              const target = decodeTarget(value);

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
            <SelectTrigger aria-label="Target">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {targets.map((target) => (
                <TargetOptions key={target.huntId} target={target} />
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Variant</span>
          <Select
            value={selection.variant}
            disabled={!variantApplies}
            onValueChange={(value) => onChange({ ...selection, variant: value as Variant })}
          >
            <SelectTrigger aria-label="Variant">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {variants.map((variant) => (
                <SelectItem key={variant} value={variant}>
                  {variantLabel(variant)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-muted-foreground text-xs">
            {variantApplies
              ? 'Which multiplier table this creature is fought under.'
              : 'A hunt is scaled as trash by definition — pick a stage boss to change this.'}
          </span>
        </div>

        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Optimise for</span>
          <Select
            value={selection.objective}
            onValueChange={(value) => onChange({ ...selection, objective: value as Objective })}
          >
            <SelectTrigger aria-label="Optimise for">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {objectives.map((objective) => (
                <SelectItem key={objective} value={objective}>
                  {objectiveLabel(objective)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-muted-foreground text-xs">
            {/*
              Said out loud rather than left to be discovered: the objective is on the contract so a
              planner added later does not change the shape, and no planner exists yet to read it.
            */}
            Carried on the selection, but no planner reads it yet — the context does not change.
          </span>
        </div>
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
      <SelectItem value={encodeTarget({ kind: 'hunt', huntId: target.huntId })}>
        {target.huntName} (lvl {target.minLevel}+)
      </SelectItem>
      {target.stageBossMonsterId !== null && (
        <SelectItem value={encodeTarget({ kind: 'monster', monsterId: target.stageBossMonsterId })}>
          {target.huntName} — {target.stageBossName} (stage boss)
        </SelectItem>
      )}
    </>
  );
}
