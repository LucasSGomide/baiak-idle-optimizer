import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { Vocation } from '@/api/generated/model';
import { talentControllerEvaluate, talentControllerScores } from '@/api/generated/talents/talents';
import {
  useTalentControllerFilters,
  useTalentControllerTree,
} from '@/api/generated/talents/talents';
import { useTargetContextControllerTargets } from '@/api/generated/target-contexts/target-contexts';
import { AllocationSummary } from '../components/allocation-summary.component';
import { ScoreControls } from '../components/score-controls.component';
import { ScoreLegend } from '../components/score-legend.component';
import { TalentTree } from '../components/talent-tree.component';
import type { Allocation } from '../types/talent-planner.type';
import { toScoreTargetRequest, type ScoreTarget } from '../utils/score-target.util';
import { allocationViolations, toRankList, violationsFrom } from '../utils/talent-violation.util';

const VOCATIONS = Object.values(Vocation);

/**
 * The talent planner: pick a vocation, click nodes, watch the cost and the ladder move.
 *
 * The page owns every query; the tree, the summary and the ladder render from props
 * (architecture-web.md, Data access). **Nothing here computes a rule** — cost, unspent points,
 * legality, the ladder and the import code are all API answers, which is what non-negotiable 9
 * asks for and why an illegal allocation shows the API's own violations rather than a guess.
 *
 * Evaluation and the ladder are POSTs because the allocation is too big for a query string. They
 * are read through `useQuery` rather than `useMutation` all the same: they are reads, they are
 * idempotent, and keying them on the allocation is what makes the counters live without refetching
 * on every keystroke.
 */
export function TalentPlannerPage() {
  const [vocation, setVocation] = useState<Vocation>(Vocation.paladin);
  const [level, setLevel] = useState(100);
  const [allocation, setAllocation] = useState<Allocation>({});
  // The two questions the gradient is computed from, both explicit. `dps` is the unnarrowed
  // objective every vocation is offered, so it is a safe default rather than an arbitrary one.
  const [filterKey, setFilterKey] = useState('dps');
  const [target, setTarget] = useState<ScoreTarget>({ kind: 'none' });

  const tree = useTalentControllerTree(vocation);
  const targets = useTargetContextControllerTargets();
  const filters = useTalentControllerFilters(vocation);

  const ranks = toRankList(allocation);

  const evaluation = useQuery({
    queryKey: ['talent-evaluation', vocation, level, ranks],
    queryFn: () => talentControllerEvaluate(vocation, { level, ranks }),
    retry: false,
  });

  // The scored tree, recomputed on every click. Lock state and affordability come from here rather
  // than from an ANY-of check over `requires` — that is a game rule, and the API owns it.
  const scores = useQuery({
    queryKey: ['talent-scores', vocation, level, ranks, filterKey, target],
    queryFn: () =>
      talentControllerScores(vocation, {
        level,
        ranks,
        filterKey,
        ...toScoreTargetRequest(target),
      }),
    enabled: evaluation.isSuccess,
    retry: false,
  });

  const scoresByGameKey = new Map(
    (scores.data?.nodes ?? []).map((node) => [node.nodeGameKey, node]),
  );

  const violations = violationsFrom(evaluation.error);

  return (
    <section>
      <h1 className="text-xl font-semibold">Talent planner</h1>
      <p className="text-muted-foreground mt-1">
        Click to rank. Cost, legality, the ranking and the import code all come from the API — this
        screen only picks and renders.
      </p>

      <div className="mt-6 flex flex-wrap items-end gap-4">
        <label className="text-sm">
          <span className="text-muted-foreground block text-xs">Vocation</span>
          <select
            className="border-border mt-1 rounded-md border p-2"
            value={vocation}
            aria-label="Vocation"
            onChange={(event) => {
              setVocation(event.target.value as Vocation);
              // A build is per vocation; carrying ranks across would propose another tree's nodes.
              setAllocation({});
              // Filters are per vocation too — `paladin_holy` means nothing to a knight.
              setFilterKey('dps');
            }}
          >
            {VOCATIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label className="text-sm">
          <span className="text-muted-foreground block text-xs">Level</span>
          <input
            type="number"
            min={1}
            className="border-border mt-1 w-24 rounded-md border p-2"
            value={level}
            aria-label="Level"
            onChange={(event) => setLevel(Math.max(1, Number(event.target.value)))}
          />
        </label>
      </div>

      {tree.isPending && <p className="text-muted-foreground mt-6">Loading the tree…</p>}

      {tree.isError && (
        <p role="alert" className="text-destructive mt-6">
          Could not load the {vocation} tree. It may not be seeded yet.
        </p>
      )}

      <div className="mt-6">
        <ScoreControls
          filters={filters.data?.presets ?? []}
          targets={targets.data?.targets ?? []}
          filterKey={filterKey}
          target={target}
          onFilterChange={setFilterKey}
          onTargetChange={setTarget}
        />
      </div>

      {tree.data !== undefined && (
        <div className="mt-6 grid gap-4 lg:grid-cols-[2fr_1fr]">
          <TalentTree
            nodes={tree.data.nodes}
            allocation={allocation}
            violations={violations}
            scores={scoresByGameKey}
            onRankChange={(nodeGameKey, rank) =>
              setAllocation((current) => ({ ...current, [nodeGameKey]: Math.max(rank, 0) }))
            }
          />

          <div className="space-y-4">
            <AllocationSummary
              evaluation={evaluation.data}
              allocationViolations={allocationViolations(violations)}
              isPending={evaluation.isPending}
            />
            <ScoreLegend score={scores.data} />
          </div>
        </div>
      )}
    </section>
  );
}
