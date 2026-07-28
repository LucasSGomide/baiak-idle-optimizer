import { useState } from 'react';

import { Vocation } from '@/api/generated/model';
import {
  useTargetContextControllerHuntContext,
  useTargetContextControllerMonsterContext,
  useTargetContextControllerTargets,
} from '@/api/generated/target-contexts/target-contexts';
import { ContextPicker } from '../components/context-picker.component';
import { TargetContextSummary } from '../components/target-context-summary.component';
import type { ContextSelection, TargetCatalog } from '../types/target-context.type';

/**
 * The picker every planner screen reuses, on a page of its own until the first planner lands.
 *
 * The page owns the queries; the picker and the summary render from props (architecture-web.md,
 * Data access), which is what keeps the generated client out of a `*.component.tsx` without an
 * oxlint override.
 */
export function TargetContextPage() {
  const { data: catalog, isPending, isError, error } = useTargetContextControllerTargets();

  return (
    <section>
      <h1 className="text-xl font-semibold">Target context</h1>
      <p className="text-muted-foreground mt-1">
        One description of what you are fighting, shared by every planner. The numbers are the
        API&apos;s — this screen only picks and renders.
      </p>

      <div className="mt-6 space-y-4">
        {isPending && <p className="text-muted-foreground">Loading targets…</p>}

        {isError && (
          <p role="alert" className="text-destructive">
            Could not load targets: {error instanceof Error ? error.message : 'unknown error'}
          </p>
        )}

        {catalog !== undefined && <Picker catalog={catalog} />}
      </div>
    </section>
  );
}

function Picker({ catalog }: { catalog: TargetCatalog }) {
  const firstHunt = catalog.targets[0];
  const [selection, setSelection] = useState<ContextSelection | undefined>(
    firstHunt === undefined ||
      catalog.variants[0] === undefined ||
      catalog.objectives[0] === undefined
      ? undefined
      : {
          target: { kind: 'hunt', huntId: firstHunt.huntId },
          variant: catalog.variants[0],
          objective: catalog.objectives[0],
        },
  );

  if (selection === undefined) {
    return <p className="text-muted-foreground">No targets have been seeded yet.</p>;
  }

  return (
    <>
      <ContextPicker
        targets={catalog.targets}
        variants={catalog.variants}
        objectives={catalog.objectives}
        selection={selection}
        onChange={setSelection}
      />
      <SelectedContext selection={selection} />
    </>
  );
}

/**
 * Both context queries are declared and one is disabled, because hooks cannot be called
 * conditionally. The API has a route per target kind, so this is the cost of not collapsing them
 * into one endpoint that would have to discriminate on a query parameter.
 */
function SelectedContext({ selection }: { selection: ContextSelection }) {
  const isHunt = selection.target.kind === 'hunt';
  // The character constraints are not pickable yet — no screen in this slice selects a character,
  // and the API needs a vocation to answer at all. It moves onto the picker with the first planner
  // that ranks per character, rather than being guessed at here.
  const params = { vocation: Vocation.knight, level: 100 };

  const hunt = useTargetContextControllerHuntContext(
    selection.target.kind === 'hunt' ? selection.target.huntId : 0,
    params,
    { query: { enabled: isHunt, retry: false } },
  );
  const monster = useTargetContextControllerMonsterContext(
    selection.target.kind === 'monster' ? selection.target.monsterId : 0,
    { ...params, variant: selection.variant },
    { query: { enabled: !isHunt, retry: false } },
  );

  const active = isHunt ? hunt : monster;
  const context = active.data;

  if (active.isError) {
    const reason: unknown = active.error;

    return (
      <p role="alert" className="text-destructive">
        Could not build a context: {reason instanceof Error ? reason.message : 'unknown error'}
      </p>
    );
  }

  if (context === undefined) {
    return <p className="text-muted-foreground">Building the context…</p>;
  }

  return <TargetContextSummary context={context} />;
}
