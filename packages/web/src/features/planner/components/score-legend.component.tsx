import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import type { TreeScore } from '../types/talent-planner.type';
import { statLabel, uncertaintyLabel } from '../utils/stat-label.util';

interface ScoreLegendProps {
  score: TreeScore | undefined;
}

/**
 * What the colours mean, and — more importantly — what they do not.
 *
 * This is not decoration. The screen shows two colour ramps that **cannot be compared**, several
 * nodes that are deliberately uncoloured, and a number that is a ranking rather than a damage
 * figure. A user who reads the tree without knowing all three will draw conclusions the data does
 * not support, which is the exact failure roadmap 10 rejected a single merged scale to avoid.
 *
 * The copy is deliberately blunt and stays next to the tree, not behind a tooltip.
 */
export function ScoreLegend({ score }: ScoreLegendProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Reading the colours</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Swatch className="bg-score-stat-strong" label="Stat nodes" />
          <Swatch className="bg-score-special-strong" label="Special effects" />
          <Swatch className="border-border border-2 bg-transparent" label="Unrated" />
        </div>

        {/* The ramp direction is not guessable from a single swatch, and it is the first thing a
            reader needs: the brightest node on screen is the one to buy next. */}
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <span
            className="bg-score-stat-excellent inline-block h-3 w-4 rounded-l-sm"
            aria-hidden="true"
          />
          <span className="bg-score-stat-strong inline-block h-3 w-4" aria-hidden="true" />
          <span className="bg-score-stat-fair inline-block h-3 w-4" aria-hidden="true" />
          <span className="bg-score-stat-weak inline-block h-3 w-4" aria-hidden="true" />
          <span
            className="bg-score-stat-negligible inline-block h-3 w-4 rounded-r-sm"
            aria-hidden="true"
          />
          Brightest is the best value per point spent; darkest is the worst.
        </p>

        <p>
          <strong>Green and blue are not comparable.</strong> Nothing measured converts a special
          effect into a stat point, so the two ramps are ranked separately and a bright blue node is
          not "better" than a mid-green one. Each is shaded against the best node on its own scale.
        </p>

        <p>
          <strong>Uncoloured means unrated, not bad.</strong> Battle Tactics is undocumented,
          Momentum shortens spell cooldowns that nothing models, and Gift of Life is worth its death
          frequency — which no capture records. Those score nothing rather than scoring low.
        </p>

        <p>
          <strong>The score is a ranking, not a damage figure.</strong> It is value gained divided
          by what reaching the node costs, including the cheapest path through any prerequisite you
          do not hold. It says which node to buy next; it does not predict dps.
        </p>

        <p>
          <strong>Nothing here is scored against a target.</strong> Element weights are flat, so a
          fire node and a holy node rank the same whatever you fight. Resistance moves real damage
          by up to an order of magnitude — a 90%-resistant monster takes a tenth of what a
          0%-resistant one does — so treat this as a general ranking, not advice for one hunt.
        </p>

        {score !== undefined && score.unverifiedFields.length > 0 && (
          <p className="text-muted-foreground text-xs">
            This ranking leans on{' '}
            {score.unverifiedFields.map((field) => uncertaintyLabel(field)).join(', ')} — nothing
            has measured those.
          </p>
        )}

        {score !== undefined && score.calibratedFields.length > 0 && (
          <p className="text-muted-foreground text-xs">
            Priced from measured weights:{' '}
            {score.calibratedFields.map((field) => statLabel(field)).join(', ')}.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Swatch({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-xs">
      <span className={`inline-block size-3 rounded-full ${className}`} aria-hidden="true" />
      {label}
    </span>
  );
}
