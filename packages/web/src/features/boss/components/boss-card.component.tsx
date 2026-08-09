import { useState } from 'react';

import { Badge } from '@/shared/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/shared/ui/hover-card';
import { Sprite } from '@/shared/ui/sprite.component';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';
import type { Boss, BossElement, BossLoot, BossLootItem } from '../types/boss.type';
import { ItemDetails } from './item-details.component';
import {
  EFFECTIVE_HP_HINT,
  formatDamageRange,
  formatNumber,
  formatResistance,
  rarityLabel,
} from '../utils/boss-format.util';

/**
 * Hoisted rather than defaulted inline: a fresh `[]` on every render breaks referential equality
 * and is what `react/no-object-type-as-default-prop` exists to catch.
 */
const NO_HIGHLIGHT: BossElement[] = [];

/** Same reasoning as `NO_HIGHLIGHT`: a fresh `Map` per render would be a new prop every time. */
const NO_ITEMS: ReadonlyMap<string, BossLootItem> = new Map();

/**
 * Every card is exactly this tall, expanded or not — there is no longer an expanded state. The
 * sections above the loot are pinned and the loot scrolls in whatever space is left, so a boss with
 * 65 drops and one with 3 are the same size and a grid row cannot stagger.
 *
 * Still a hardcoded number, and it will still go stale. What changed is the cost: a stale value now
 * only means a taller or shorter scroll box inside a card, never a staggered grid.
 */
const CARD_HEIGHT = 'h-[42rem]';

interface BossCardProps {
  boss: Boss;
  /**
   * The drops to list — every one the boss has, or the ones that survived a drop filter. Defaulted
   * to the boss's own list: a caller filtering nothing should not have to hand it back.
   */
  drops?: BossLoot[];
  /**
   * Highlighted in the resist row — every element the list is currently ordered by. Defaulted
   * rather than required: highlighting is decoration the card renders fine without, and a caller
   * with no active sort should not have to say so.
   */
  highlightedElements?: BossElement[];
  /**
   * The response's deduped item catalog, keyed by `gameKey`. Optional because the card renders every
   * drop as a legible row without it — the hover card is detail on top, never the only way to read
   * what a boss drops.
   */
  itemsByKey?: ReadonlyMap<string, BossLootItem>;
}

/**
 * One boss, rendered as the API sent it. Every number here is a field of the response — the HP
 * multiplication and the loot ordering both happened on the back end (non-negotiable 9).
 *
 * Rows that have nothing to say are absent rather than empty: 93 of the 96 summon nothing and one
 * declares no abilities at all, and a card full of blank labels reads as broken data.
 */
export function BossCard({
  boss,
  drops = boss.loot,
  highlightedElements = NO_HIGHLIGHT,
  itemsByKey = NO_ITEMS,
}: BossCardProps) {
  /**
   * Which drop's panel is open, lifted out of the individual hover cards so scrolling the list can
   * close it. Radix anchors the panel to its trigger, so a wheel tick over an open row drags the
   * panel up the screen with the row it points at. Dismissing on scroll is the way out: the pointer
   * is still over a row afterwards, and Radix reopens on the next `pointerenter`.
   */
  const [openDrop, setOpenDrop] = useState<string | null>(null);

  return (
    <Card className={CARD_HEIGHT}>
      <CardHeader className="flex flex-wrap items-center gap-3">
        {/*
          Keyed on `gameKey`, never `name` — the manifest says `grand_master_oberon` and the heading
          beside it says `Grand Master Oberon`. At its natural 64px it reads as the card's portrait.
        */}
        <Sprite kind="monster" name={boss.gameKey} />
        <CardTitle>
          {/* A real heading, so the grid is navigable and a test can name one card among 96. */}
          <h2>{boss.name}</h2>
        </CardTitle>
        <Badge variant="secondary">{rarityLabel(boss.rarity)}</Badge>
        <span className="text-muted-foreground text-sm">Level {boss.minLevel}+</span>
      </CardHeader>

      {/*
        `min-h-0` on a flex child is what lets the loot box shrink instead of overflowing the card:
        a flex item defaults to `min-height: auto`, which refuses to go below its content.
      */}
      <CardContent className="flex min-h-0 flex-1 flex-col gap-4">
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <div>
            <Tooltip>
              <TooltipTrigger asChild>
                <dt className="text-muted-foreground cursor-help underline decoration-dotted">
                  Effective HP
                </dt>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">{EFFECTIVE_HP_HINT}</TooltipContent>
            </Tooltip>
            <dd>{formatNumber(boss.effectiveHp)}</dd>
            <dd className="text-muted-foreground text-xs">
              base {formatNumber(boss.baseHp)} × 4.5
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Exp</dt>
            <dd>{formatNumber(boss.exp)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Damage</dt>
            <dd>{formatDamageRange(boss)}</dd>
          </div>
        </dl>

        <div>
          <h3 className="text-muted-foreground text-xs uppercase">Resistances</h3>
          <ul className="mt-1 flex flex-wrap gap-2 text-sm">
            {boss.resists.map((resist) => (
              <li
                key={resist.element}
                aria-label={`${resist.element} resistance`}
                className={
                  highlightedElements.includes(resist.element)
                    ? 'bg-muted rounded px-1 font-semibold'
                    : undefined
                }
              >
                <span className="text-muted-foreground">{resist.element}</span>{' '}
                {formatResistance(resist.value)}
              </li>
            ))}
          </ul>
        </div>

        {boss.deals.length > 0 && (
          <div>
            <h3 className="text-muted-foreground text-xs uppercase">Deals</h3>
            <ul aria-label="Dealt elements" className="mt-1 flex flex-wrap gap-2 text-sm">
              {boss.deals.map((element) => (
                <li key={element}>
                  <Badge variant="outline">{element}</Badge>
                </li>
              ))}
            </ul>
          </div>
        )}

        {boss.summons.length > 0 && (
          <div>
            <h3 className="text-muted-foreground text-xs uppercase">
              Summons{boss.summonCount === null ? '' : ` (up to ${boss.summonCount})`}
            </h3>
            <ul className="mt-1 flex flex-wrap gap-2 text-sm">
              {boss.summons.map((summon) => (
                <li key={summon.monsterId} className="flex items-center gap-1">
                  {/* Half the portrait size: a summon is a footnote to the boss, not a second one. */}
                  <Sprite kind="monster" name={summon.gameKey} size={32} />
                  {summon.name}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/*
          The one region that scrolls, and the one that takes the space the pinned sections above it
          left over — so a boss that summons simply gets a shorter drop list.

          The row is the item's name and nothing else. `Max` and the drop percentage both belong to
          the detail panel: repeating a column of percentages down 65 rows crowds out the names,
          which are what the list is scanned for.
        */}
        {drops.length > 0 && (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* `4 of 65` while narrowed: the plain count would claim the boss drops four things. */}
            <h3 className="text-muted-foreground text-xs uppercase">
              Drops (
              {drops.length === boss.loot.length
                ? drops.length
                : `${String(drops.length)} of ${String(boss.loot.length)}`}
              )
            </h3>
            <ul
              aria-label="Drops"
              className="mt-1 min-h-0 flex-1 overflow-y-auto text-sm"
              onScroll={() => setOpenDrop(null)}
            >
              {drops.map((entry) => {
                const item = itemsByKey.get(entry.itemKey);
                const dropKey = `${entry.itemKey}-${entry.chance}`;
                const row = (
                  <>
                    {/*
                      Drop tables are the well-covered half: 1,231 of the 1,235 distinct loot keys
                      have a sprite, so this cell is almost always filled.
                    */}
                    <Sprite kind="item" name={entry.itemKey} />
                    <span className="min-w-0 flex-1 truncate">{entry.itemKey}</span>
                  </>
                );

                return (
                  <li key={dropKey} className="flex items-center gap-2 py-1">
                    {/*
                      A key the catalog does not carry keeps the plain row rather than opening an
                      empty panel. All 754 boss loot keys resolve today — this is the shape of a
                      future gap, not a case the current data reaches.
                    */}
                    {item === undefined ? (
                      row
                    ) : (
                      <HoverCard
                        open={openDrop === dropKey}
                        onOpenChange={(isOpen) => setOpenDrop(isOpen ? dropKey : null)}
                      >
                        <HoverCardTrigger className="flex min-w-0 flex-1 items-center gap-2 text-left">
                          {row}
                        </HoverCardTrigger>
                        <HoverCardContent>
                          <ItemDetails item={item} dropPercent={entry.dropPercent} />
                        </HoverCardContent>
                      </HoverCard>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
