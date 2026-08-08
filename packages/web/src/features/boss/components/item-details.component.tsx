import { Badge } from '@/shared/ui/badge';
import { Sprite } from '@/shared/ui/sprite.component';

import type { BossLootItem } from '../types/boss.type';
import {
  formatDropPercent,
  formatItemAttrValue,
  formatNumber,
  itemAttrLabel,
} from '../utils/boss-format.util';

/**
 * What a loot key resolves to in the item catalog, rendered inside the hover card on a drop row.
 *
 * Every section is absent when the item has nothing to fill it: 330 of the 754 loot items are coins,
 * potions and materials carrying a `value` and nothing else, and a panel of blank labels is what the
 * card already refuses to draw. Nothing here is computed — the percentage was divided by the API
 * (non-negotiable 9) and every other field is printed as it arrived.
 */

interface ItemDetailsProps {
  item: BossLootItem;
  /** From the loot row, not the item: the same sword drops at a different rate off two bosses. */
  dropPercent: number;
}

/** A stat worth a line only if the item states it — `0 def` on a coin is noise, not information. */
interface StatLine {
  label: string;
  value: string;
}

function statLines(item: BossLootItem): StatLine[] {
  const lines: StatLine[] = [];

  if (item.atk !== null) lines.push({ label: 'Attack', value: formatNumber(item.atk) });
  if (item.def !== null) lines.push({ label: 'Defence', value: formatNumber(item.def) });
  if (item.range !== null) lines.push({ label: 'Range', value: formatNumber(item.range) });
  if (item.twoHanded === true) lines.push({ label: 'Hands', value: 'Two-handed' });

  return lines;
}

/**
 * A slot with no vocations listed is usable by everyone — the absence is a statement. A slot-less
 * item is not equipment at all, so it says nothing about vocations either way.
 */
function vocationLine(item: BossLootItem): string | null {
  if (item.slot === null) return null;
  if (item.vocs === null || item.vocs.length === 0) return 'Any vocation';

  return item.vocs.join(', ');
}

export function ItemDetails({ item, dropPercent }: ItemDetailsProps) {
  const stats = statLines(item);
  const vocations = vocationLine(item);

  return (
    <div className="space-y-2 text-sm">
      <div className="flex items-center gap-2">
        <Sprite kind="item" name={item.gameKey} />
        <h4 className="min-w-0 flex-1 font-semibold">{item.gameKey}</h4>
        {item.tier !== null && <Badge variant="secondary">{item.tier}</Badge>}
      </div>

      <dl className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {item.slot !== null && (
          <div className="flex gap-1">
            <dt>Slot</dt>
            <dd className="text-foreground">{item.slot}</dd>
          </div>
        )}
        {/* `wt` is the weapon type — which skill the weapon trains — and not a weight. */}
        {item.wt !== null && (
          <div className="flex gap-1">
            <dt>Type</dt>
            <dd className="text-foreground">{item.wt}</dd>
          </div>
        )}
        {vocations !== null && (
          <div className="flex gap-1">
            <dt>For</dt>
            <dd className="text-foreground">{vocations}</dd>
          </div>
        )}
        {item.level !== null && (
          <div className="flex gap-1">
            <dt>Level</dt>
            <dd className="text-foreground">{formatNumber(item.level)}</dd>
          </div>
        )}
      </dl>

      {stats.length > 0 && (
        <dl aria-label="Stats" className="grid grid-cols-2 gap-x-3 text-xs">
          {stats.map((stat) => (
            <div key={stat.label} className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{stat.label}</dt>
              <dd>{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {item.attrs.length > 0 && (
        <ul aria-label="Attributes" className="text-xs">
          {item.attrs.map((attr) => (
            <li key={attr.key} className="flex justify-between gap-2">
              <span className="text-muted-foreground">{itemAttrLabel(attr.key)}</span>
              <span>{formatItemAttrValue(attr.key, attr.value)}</span>
            </li>
          ))}
        </ul>
      )}

      {item.imbSlots !== null && (
        <p className="text-muted-foreground text-xs">
          <span className="text-foreground">{formatNumber(item.imbSlots)}</span> imbuement slots
          {item.imbCats !== null && item.imbCats.length > 0 && ` · ${item.imbCats.join(', ')}`}
        </p>
      )}

      <p className="text-muted-foreground text-xs">
        Drops at <span className="text-foreground">{formatDropPercent(dropPercent)}</span>
        {item.value !== null && ` · worth ${formatNumber(item.value)} gold`}
      </p>
    </div>
  );
}
