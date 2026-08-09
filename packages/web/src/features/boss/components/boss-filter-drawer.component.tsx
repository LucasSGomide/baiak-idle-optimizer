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
import { MultiSelect } from '@/shared/ui/multi-select';
import {
  BOSS_ITEM_TYPES,
  BOSS_VOCATIONS,
  EMPTY_QUERY,
  normaliseLevelRange,
  selectedFilterCount,
  type BossQuery,
  type LevelBounds,
} from '../utils/boss-filter.util';

/** Both values are their own labels — a vocation and an item type read as the game writes them. */
const CLASS_OPTIONS = BOSS_VOCATIONS.map((vocation) => ({ value: vocation, label: vocation }));

const ITEM_TYPE_OPTIONS = BOSS_ITEM_TYPES.map((type) => ({ value: type, label: type }));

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
        <Button variant="outline" size="sm">
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Filters
          {count > 0 && <Badge variant="secondary">{count}</Badge>}
        </Button>
      </SheetTrigger>

      <SheetContent aria-describedby={undefined}>
        <SheetTitle>Filters</SheetTitle>
        <SheetDescription>Nothing changes on the grid until you press Apply.</SheetDescription>

        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Class</span>
          <MultiSelect
            options={CLASS_OPTIONS}
            value={draft.classes}
            onChange={(classes) => {
              setDraft({ ...draft, classes });
            }}
            placeholder="Any class"
            label="Class"
          />
        </div>

        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Item type</span>
          <MultiSelect
            options={ITEM_TYPE_OPTIONS}
            value={draft.itemTypes}
            onChange={(itemTypes) => {
              setDraft({ ...draft, itemTypes });
            }}
            placeholder="Any item"
            label="Item type"
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-muted-foreground text-sm">Level</span>
          <div className="flex items-center gap-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">At least</span>
              <input
                type="number"
                inputMode="numeric"
                value={draft.minLevel ?? ''}
                placeholder={bounds === null ? '' : String(bounds.min)}
                onChange={(event) => {
                  setDraft({ ...draft, minLevel: toLevel(event.target.value) });
                }}
                className="border-input w-24 rounded border bg-transparent px-2 py-1"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">At most</span>
              <input
                type="number"
                inputMode="numeric"
                value={draft.maxLevel ?? ''}
                placeholder={bounds === null ? '' : String(bounds.max)}
                onChange={(event) => {
                  setDraft({ ...draft, maxLevel: toLevel(event.target.value) });
                }}
                className="border-input w-24 rounded border bg-transparent px-2 py-1"
              />
            </label>
          </div>
        </div>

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
