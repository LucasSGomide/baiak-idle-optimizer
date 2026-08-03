import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { Vocation } from '@/api/generated/model';
import { useCharacterControllerList } from '@/api/generated/characters/characters';
import {
  talentControllerEvaluate,
  talentControllerImport,
  talentControllerScores,
} from '@/api/generated/talents/talents';
import {
  useTalentControllerFilters,
  useTalentControllerTree,
} from '@/api/generated/talents/talents';
import { useTargetContextControllerTargets } from '@/api/generated/target-contexts/target-contexts';
import { AllocationSummary } from '../components/allocation-summary.component';
import { BuildImport } from '../components/build-import.component';
import type { BuildSourceType } from '../components/build-source.component';
import { PlannerControls } from '../components/planner-controls.component';
import { ScoreLegend } from '../components/score-legend.component';
import { TalentTree } from '../components/talent-tree.component';
import type { Allocation, PlannerCharacter } from '../types/talent-planner.type';
import { toScoreTargetRequest, type ScoreTarget } from '../utils/score-target.util';
import {
  allocationViolations,
  apiMessage,
  messageFrom,
  toRankList,
  violationsFrom,
} from '../utils/talent-violation.util';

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

  const [importError, setImportError] = useState<string | undefined>(undefined);
  const [isImporting, setIsImporting] = useState(false);
  const [source, setSource] = useState<BuildSourceType>('new');
  const [characterId, setCharacterId] = useState<string | undefined>(undefined);

  const tree = useTalentControllerTree(vocation);
  const characters = useCharacterControllerList();
  const targets = useTargetContextControllerTargets();
  const filters = useTalentControllerFilters(vocation);

  const ranks = toRankList(allocation);

  /**
   * Posts the code and applies whatever the API decodes — vocation, level and ranks together. The
   * screen never parses a `BT1-` string itself, and a refusal leaves the current build untouched.
   */
  async function importCode(code: string) {
    setIsImporting(true);
    setImportError(undefined);

    try {
      const build = await talentControllerImport({ code });

      setSource('new');
      setCharacterId(undefined);
      setVocation(build.vocation);
      // `level` is a string because the code's field may be the literal `F`; `budget` is the number
      // the tree resolved, and it is what the planner spends against.
      setLevel(build.budget);
      setAllocation(Object.fromEntries(build.ranks.map((rank) => [rank.nodeGameKey, rank.rank])));
      setFilterKey('dps');
    } catch (error) {
      setImportError(messageFrom(error));
    } finally {
      setIsImporting(false);
    }
  }

  /**
   * Seeds from a character's latest snapshot. A build is per vocation, so this switches the
   * vocation too — carrying ranks across would propose another tree's nodes.
   */
  function importCharacter(character: PlannerCharacter) {
    const snapshot = character.snapshot;

    if (snapshot === null) return;

    setImportError(undefined);
    setCharacterId(character.gameId);
    setVocation(character.vocation);
    setLevel(snapshot.level);
    setAllocation(
      Object.fromEntries(
        snapshot.talents.map((talent: { nodeGameKey: string; rank: number }) => [
          talent.nodeGameKey,
          talent.rank,
        ]),
      ),
    );
    setFilterKey('dps');
  }

  /**
   * `keepPreviousData` on both reads, because every click changes the key.
   *
   * Without it the summary and the legend emptied to their pending states between clicks, the
   * sidebar collapsed to a fraction of its height, and the tree — which is `h-full` in the same
   * grid row — resized with it and then resized back. Holding the last answer while the next one
   * lands keeps the page still, and a one-click-stale counter is a better read than a blank one.
   */
  const evaluation = useQuery({
    queryKey: ['talent-evaluation', vocation, level, ranks],
    queryFn: () => talentControllerEvaluate(vocation, { level, ranks }),
    placeholderData: keepPreviousData,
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
    // Deliberately *not* gated on the evaluation succeeding. An illegal build still has a gradient —
    // the API scores one — and a build loaded from a real character can be illegal through no fault
    // of the user, so the violation banner and the colours have to be able to show at once.
    placeholderData: keepPreviousData,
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

      <div className="mt-6">
        <PlannerControls
          source={source}
          vocation={vocation}
          vocations={VOCATIONS}
          characters={characters.data ?? []}
          characterId={characterId}
          level={level}
          filters={filters.data?.presets ?? []}
          targets={targets.data?.targets ?? []}
          filterKey={filterKey}
          target={target}
          onSourceChange={setSource}
          onVocationChange={(next) => {
            setVocation(next);
            // A build is per vocation; carrying ranks across would propose another tree's nodes.
            setAllocation({});
            // Filters are per vocation too — `paladin_holy` means nothing to a knight.
            setFilterKey('dps');
            setCharacterId(undefined);
          }}
          onCharacterChange={importCharacter}
          onLevelChange={setLevel}
          onFilterChange={setFilterKey}
          onTargetChange={setTarget}
        />
      </div>

      {/* A tree with no colours on it looks like a tree the filter had nothing to say about. It is
          usually a failed request — the scoring endpoint refuses an allocation it considers
          illegal, which a build loaded from a real character can be — and swallowing that left the
          screen silently lying about why it was blank. */}
      {/* Only once the tree itself is up: with no tree there is nothing to colour, and stacking a
          second alert under the first one just says the same failure twice. */}
      {scores.isError && tree.data !== undefined && (
        <p role="alert" className="text-destructive mt-6">
          Could not score the tree, so no node is coloured.{' '}
          {apiMessage(scores.error) ?? 'The scoring request failed.'}
        </p>
      )}

      {tree.isPending && <p className="text-muted-foreground mt-6">Loading the tree…</p>}

      {tree.isError && (
        <p role="alert" className="text-destructive mt-6">
          Could not load the {vocation} tree. It may not be seeded yet.
        </p>
      )}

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
            onReset={() => setAllocation({})}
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

      {/* Loading and exporting sit under the tree: they bookend a session rather than running it. */}
      <div className="mt-4">
        <BuildImport
          isImporting={isImporting}
          importError={importError}
          onImportCode={(code) => void importCode(code)}
        />
      </div>
    </section>
  );
}
