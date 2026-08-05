import { useState } from 'react';

import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Sprite } from '@/shared/ui/sprite.component';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';
import type { Boss, BossElement } from '../types/boss.type';
import {
  EFFECTIVE_HP_HINT,
  formatChance,
  formatDamageRange,
  formatNumber,
  formatResistance,
  RAREST_DROP_COUNT,
  rarityLabel,
} from '../utils/boss-format.util';

/**
 * Hoisted rather than defaulted inline: a fresh `[]` on every render breaks referential equality
 * and is what `react/no-object-type-as-default-prop` exists to catch.
 */
const NO_HIGHLIGHT: BossElement[] = [];

/**
 * Every collapsed card is this tall, so a grid row does not stagger.
 *
 * Measured, not guessed: across the three-column range the 96 collapsed cards run 629px to 797px,
 * the tall end being the handful that summon. 800px clears the tallest with a few pixels to spare.
 *
 * It is a hardcoded number and it will go stale — adding a section to the card means re-measuring.
 * The alternative was padding the sparse cards with blank rows, and a card full of empty labels
 * reads as broken data.
 */
const COLLAPSED_HEIGHT = 'min-h-[50rem]';

interface BossCardProps {
  boss: Boss;
  /**
   * Highlighted in the resist row — every element the list is currently ordered by. Defaulted
   * rather than required: highlighting is decoration the card renders fine without, and a caller
   * with no active sort should not have to say so.
   */
  highlightedElements?: BossElement[];
}

/**
 * One boss, rendered as the API sent it. Every number here is a field of the response — the HP
 * multiplication and the loot ordering both happened on the back end (non-negotiable 9).
 *
 * Rows that have nothing to say are absent rather than empty: 93 of the 96 summon nothing and one
 * declares no abilities at all, and a card full of blank labels reads as broken data.
 */
export function BossCard({ boss, highlightedElements = NO_HIGHLIGHT }: BossCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const rarest = boss.loot.slice(0, RAREST_DROP_COUNT);
  const shown = isExpanded ? boss.loot : rarest;
  const hasMore = boss.loot.length > rarest.length;

  return (
    <Card className={isExpanded ? undefined : COLLAPSED_HEIGHT}>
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

      <CardContent className="space-y-4">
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
                    ? 'rounded bg-neutral-800 px-1 font-semibold'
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

        {boss.loot.length > 0 && (
          <div>
            <h3 className="text-muted-foreground text-xs uppercase">
              {isExpanded ? 'All drops' : 'Rarest drops'}
            </h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead>Chance</TableHead>
                  <TableHead>Max</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((entry) => (
                  <TableRow key={`${entry.itemKey}-${entry.chance}`}>
                    <TableCell className="flex items-center gap-2">
                      {/*
                      Drop tables are the well-covered half: 1,231 of the 1,235 distinct loot keys
                      have a sprite, so this cell is almost always filled.
                    */}
                      <Sprite kind="item" name={entry.itemKey} />
                      {entry.itemKey}
                    </TableCell>
                    <TableCell>{formatChance(entry.chance)}</TableCell>
                    <TableCell>{formatNumber(entry.maxAmount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {hasMore && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-2"
                onClick={() => setIsExpanded(!isExpanded)}
              >
                {isExpanded ? 'Show rarest only' : `Show all ${boss.loot.length} drops`}
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
