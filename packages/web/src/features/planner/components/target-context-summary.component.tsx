import { Badge } from '@/shared/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';
import type { ElementValue, TargetContext } from '../types/target-context.type';
import {
  formatCount,
  formatMilliseconds,
  formatPerHour,
  formatResistance,
  formatShare,
  GLOSSARY,
  kindHint,
  kindLabel,
} from '../utils/target-context-format.util';

interface TargetContextSummaryProps {
  context: TargetContext;
}

/**
 * The context the API built, rendered as it arrived. Every number here is a field of the response —
 * nothing is summed, averaged or rescaled on this side (non-negotiable 9); building a context is
 * the back-end's job, done before it reaches the page.
 */
export function TargetContextSummary({ context }: TargetContextSummaryProps) {
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center gap-3">
        <CardTitle>{context.targetName}</CardTitle>
        <Tooltip>
          <TooltipTrigger>
            <Badge variant="secondary">{kindLabel(context.kind)}</Badge>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">{kindHint(context.kind)}</TooltipContent>
        </Tooltip>
        {context.isUncertain && (
          <output className="flex flex-wrap items-center gap-2">
            <Tooltip>
              <TooltipTrigger>
                <Badge variant="destructive">unverified</Badge>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">{GLOSSARY.unverified}</TooltipContent>
            </Tooltip>
            <span className="text-muted-foreground text-sm">
              No data source confirms {context.unverifiedFields.join(', ')} — do not read these as
              measured.
            </span>
          </output>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid gap-3 sm:grid-cols-3">
          <Figure
            label="Effective HP"
            hint={GLOSSARY.effectiveHp}
            value={formatCount(context.effectiveHp)}
          />
          <Figure
            label="Alive at once"
            hint={GLOSSARY.monsterCount}
            value={formatCount(context.monsterCount)}
          />
          <Figure
            label="Spawn cadence"
            hint={GLOSSARY.spawnCadence}
            value={formatMilliseconds(context.spawnCadenceMs)}
          />
          <Figure
            label="Kill ceiling"
            hint={GLOSSARY.killCeiling}
            value={formatPerHour(context.maxKillsPerHour)}
          />
          <Figure
            label="Expected fight"
            hint={GLOSSARY.expectedFight}
            value={formatMilliseconds(context.expectedFightDurationMs)}
          />
          <Figure
            label="Stage boss"
            hint={GLOSSARY.stageBoss}
            value={context.stageBossKey ?? '—'}
          />
        </dl>

        <ElementRow
          heading="Resistances"
          hint={GLOSSARY.resistances}
          values={context.resistances}
          format={formatResistance}
        />
        <ElementRow
          heading="Incoming damage"
          hint={GLOSSARY.incomingDamage}
          values={context.incomingDamageMix}
          format={formatShare}
        />
      </CardContent>
    </Card>
  );
}

/**
 * The label explains itself on hover **and on focus** — Radix opens on both, so "kill ceiling" is
 * reachable by keyboard rather than being a term you either know or don't.
 */
function Figure({ label, hint, value }: { label: string; hint: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground text-sm">
        <Tooltip>
          <TooltipTrigger className="decoration-muted-foreground/60 underline decoration-dotted underline-offset-4">
            {label}
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">{hint}</TooltipContent>
        </Tooltip>
      </dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

function ElementRow({
  heading,
  hint,
  values,
  format,
}: {
  heading: string;
  hint: string;
  values: ElementValue[];
  format: (value: number) => string;
}) {
  return (
    <section>
      <h3 className="text-sm font-semibold">
        <Tooltip>
          <TooltipTrigger className="decoration-muted-foreground/60 underline decoration-dotted underline-offset-4">
            {heading}
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">{hint}</TooltipContent>
        </Tooltip>
      </h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {values.map((entry) => (
          <li key={entry.element} className="rounded border px-2 py-1 text-sm">
            <span className="text-muted-foreground">{entry.element}</span>{' '}
            <span className="font-medium">{format(entry.value)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
