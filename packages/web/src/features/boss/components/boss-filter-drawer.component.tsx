import { SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetTitle,
  SheetTrigger,
} from '@/shared/ui/sheet';
import { Checkbox } from '@/shared/ui/checkbox';
import { Input } from '@/shared/ui/input';
import { filterOptionLabel } from '../utils/boss-format.util';
import {
  BOSS_ITEM_TYPES,
  BOSS_VOCATIONS,
  EMPTY_QUERY,
  normaliseLevelRange,
  selectedFilterCount,
  type BossQuery,
  type LevelBounds,
} from '../utils/boss-filter.util';

/**
 * A filter group's title. One step up from the options it heads and in full-strength text, so the
 * drawer reads as three labelled groups rather than as one long list of ticks — the panel's own
 * title stays a step above it again.
 */
const GROUP_LEGEND = 'text-base font-semibold text-foreground';

/**
 * One group of options, all of them on screen at once rather than behind a dropdown. The drawer has
 * the room the filter row did not, and a list you can see is one you can scan.
 *
 * Checkboxes rather than radios because the groups are genuinely multiple — "a rod **or** a wand"
 * is a real question. They render as one row of ticks per option, and the browser brings the
 * keyboard behaviour with them.
 */
function OptionGroup<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: T[];
  value: T[];
  onChange: (value: T[]) => void;
}) {
  const toggle = (option: T) => {
    onChange(
      value.includes(option) ? value.filter((entry) => entry !== option) : [...value, option],
    );
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className={GROUP_LEGEND}>{legend}</legend>
      {/*
        A grid, not a wrapping flex: wrapping sizes each option to its own label, so `Distance` and
        `Fist` start at different x positions on consecutive rows and the eye has no column to run
        down. Fixed tracks give every option in a column the same left edge.
      */}
      <div className="grid grid-cols-3 gap-x-3 gap-y-2">
        {options.map((option) => (
          <label key={option} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={value.includes(option)}
              onChange={() => {
                toggle(option);
              }}
            />
            {filterOptionLabel(option)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

interface BossFilterDrawerProps {
  /** The **applied** query — what the URL says and the grid is showing. */
  query: BossQuery;
  /** The levels the loaded bosses span, shown as placeholders and used to clamp what is typed. */
  bounds: LevelBounds | null;
  onApply: (query: BossQuery) => void;
}

/** An empty box is unbounded; anything that is not a number typed into one reads the same way. */
function toLevel(value: string): number | null {
  if (value.trim() === '') return null;

  const level = Number(value);

  return Number.isFinite(level) ? Math.trunc(level) : null;
}

/**
 * The filters that no longer fit above the grid, in a drawer that overlays the page.
 *
 * **Staged, not live.** The drawer edits a draft and `Apply` commits it, unlike the search box,
 * which stays outside and stays instant. A level range is two boxes: applying halfway through
 * typing "200 to 300" would narrow the grid to a single boss and then widen it again.
 *
 * The draft is re-seeded from the applied query every time the drawer opens, so closing it without
 * applying discards what was typed rather than keeping it for next time.
 */
export function BossFilterDrawer({ query, bounds, onApply }: BossFilterDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState<BossQuery>(query);
  const count = selectedFilterCount(query);

  const apply = () => {
    onApply({ ...draft, ...normaliseLevelRange(draft, bounds) });
    setIsOpen(false);
  };

  // Clear commits in the same action rather than only emptying the boxes — a button labelled Clear
  // that leaves the grid filtered has not cleared anything the user can see.
  const clear = () => {
    const cleared = {
      ...draft,
      minLevel: EMPTY_QUERY.minLevel,
      maxLevel: EMPTY_QUERY.maxLevel,
      classes: EMPTY_QUERY.classes,
      itemTypes: EMPTY_QUERY.itemTypes,
    };
    setDraft(cleared);
    onApply(cleared);
  };

  return (
    <Sheet
      open={isOpen}
      onOpenChange={(next) => {
        if (next) setDraft(query);
        setIsOpen(next);
      }}
    >
      <SheetTrigger asChild>
        <Button variant="outline">
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Filters
          {count > 0 && <Badge variant="secondary">{count}</Badge>}
        </Button>
      </SheetTrigger>

      <SheetContent aria-describedby={undefined}>
        <SheetTitle>Filters</SheetTitle>
        <SheetDescription>Nothing changes on the grid until you press Apply.</SheetDescription>

        <OptionGroup
          legend="Class"
          options={BOSS_VOCATIONS}
          value={draft.classes}
          onChange={(classes) => {
            setDraft({ ...draft, classes });
          }}
        />

        <OptionGroup
          legend="Item type"
          options={BOSS_ITEM_TYPES}
          value={draft.itemTypes}
          onChange={(itemTypes) => {
            setDraft({ ...draft, itemTypes });
          }}
        />

        <fieldset className="flex flex-col gap-2">
          <legend className={GROUP_LEGEND}>Level</legend>
          <div className="flex items-center gap-2">
            <label htmlFor="boss-level-min" className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">At least</span>
              <Input
                id="boss-level-min"
                type="number"
                inputMode="numeric"
                value={draft.minLevel ?? ''}
                placeholder={bounds === null ? '' : String(bounds.min)}
                onChange={(event) => {
                  setDraft({ ...draft, minLevel: toLevel(event.target.value) });
                }}
                className="w-24"
              />
            </label>
            <label htmlFor="boss-level-max" className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">At most</span>
              <Input
                id="boss-level-max"
                type="number"
                inputMode="numeric"
                value={draft.maxLevel ?? ''}
                placeholder={bounds === null ? '' : String(bounds.max)}
                onChange={(event) => {
                  setDraft({ ...draft, maxLevel: toLevel(event.target.value) });
                }}
                className="w-24"
              />
            </label>
          </div>
        </fieldset>

        <SheetFooter>
          <Button variant="outline" size="sm" onClick={clear}>
            Clear
          </Button>
          <Button size="sm" onClick={apply}>
            Apply
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
