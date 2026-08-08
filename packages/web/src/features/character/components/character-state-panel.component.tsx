import { useState, type ReactNode } from 'react';

import { Badge } from '@/shared/ui/badge';
import { Card, CardContent, CardHeader } from '@/shared/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';
import { Sprite } from '@/shared/ui/sprite.component';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';
import { formatInstant } from '@/shared/lib/date.util';
import type { Character, CharacterSnapshot, SnapshotEquipment } from '../types/character.type';
import {
  formatHuntTime,
  groupStatsBySource,
  humanizeKey,
  statSourceLabel,
} from '../utils/character-format.util';

interface CharacterStatePanelProps {
  character: Character;
}

/**
 * Read-only view of one character's latest snapshot. Renders from props alone so a planner screen
 * can embed it inline next to whatever decision it is supporting; the page above it owns the query.
 *
 * The summary is always on; equipment, imbuements, talents and stats open on demand. Four of these
 * stacked was the densest always-on block in the app, and almost none of it is being read at once.
 */
export function CharacterStatePanel({ character }: CharacterStatePanelProps) {
  const { name, vocation, snapshot } = character;
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Card asChild>
      <article aria-label={`${name} character state`}>
        <Collapsible open={isOpen} onOpenChange={setIsOpen}>
          <CardHeader>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h2 className="text-base/6 font-semibold">{name}</h2>
              <Badge variant="secondary">{humanizeKey(vocation)}</Badge>
              {snapshot !== null && <Badge variant="outline">level {snapshot.level}</Badge>}

              {/*
                Two timestamps, both labelled. `capturedAt` is frozen at the moment this build was
                first seen, so on its own it reads as a stale snapshot; `lastSeenAt` is the one that
                answers "how current is this". Showing only one loses a fact the other carries.
              */}
              {snapshot !== null && (
                <div className="text-muted-foreground ml-auto text-right text-xs/4">
                  <p>build since {formatInstant(snapshot.capturedAt)}</p>
                  <p>last seen {formatInstant(snapshot.lastSeenAt)}</p>
                </div>
              )}
            </div>

            {snapshot === null ? (
              <p className="text-muted-foreground mt-2">
                No snapshot captured yet — run the character snapshot command to fill this in.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                <Badge variant="outline">{snapshot.equipment.length} equipped</Badge>
                <Badge variant="outline">{snapshot.talents.length} talents</Badge>
                <CollapsibleTrigger className="text-muted-foreground hover:text-foreground ml-auto rounded underline-offset-4 hover:underline">
                  {isOpen ? 'Hide snapshot detail' : 'Show snapshot detail'}
                </CollapsibleTrigger>
              </div>
            )}
          </CardHeader>

          {snapshot !== null && (
            <CollapsibleContent>
              <CardContent>
                <SnapshotSections snapshot={snapshot} />
              </CardContent>
            </CollapsibleContent>
          )}
        </Collapsible>
      </article>
    </Card>
  );
}

function SnapshotSections({ snapshot }: { snapshot: CharacterSnapshot }) {
  const skills = Object.entries(snapshot.skills);
  const statGroups = groupStatsBySource(snapshot.stats);

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Section title="Skills">
        {skills.length === 0 ? (
          <Empty>No skills reported</Empty>
        ) : (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
            {skills.map(([skill, level]) => (
              <div key={skill} className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{humanizeKey(skill)}</dt>
                <dd className="tabular-nums">{level}</dd>
              </div>
            ))}
          </dl>
        )}
      </Section>

      <Section title="Talents">
        {snapshot.talents.length === 0 ? (
          <Empty>No talent points spent</Empty>
        ) : (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1">
            {snapshot.talents.map((talent) => (
              <li key={talent.nodeGameKey} className="flex justify-between gap-2">
                <Abbreviated full={talent.nodeGameKey}>{talent.nodeName}</Abbreviated>
                <span className="tabular-nums">{talent.rank}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Equipment">
        {snapshot.equipment.length === 0 ? (
          <Empty>Nothing equipped</Empty>
        ) : (
          <ul className="space-y-3">
            {snapshot.equipment.map((piece) => (
              <EquipmentPiece key={`${piece.slot}-${piece.itemGameKey}`} piece={piece} />
            ))}
          </ul>
        )}
      </Section>

      <Section title="Stats">
        {statGroups.length === 0 ? (
          <Empty>No stats derived</Empty>
        ) : (
          <div className="space-y-3">
            {statGroups.map((group) => (
              <section key={group.source} aria-label={statSourceLabel(group.source)}>
                <h4 className="text-muted-foreground text-xs/4 tracking-wide uppercase">
                  {statSourceLabel(group.source)}
                </h4>
                <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1">
                  {group.stats.map((stat) => (
                    <div
                      key={`${stat.source}-${stat.statKey}`}
                      className="flex justify-between gap-2"
                    >
                      <dt className="text-muted-foreground">{humanizeKey(stat.statKey)}</dt>
                      <dd className="tabular-nums">{stat.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

function EquipmentPiece({ piece }: { piece: SnapshotEquipment }) {
  return (
    <li className="rounded-md border p-3">
      <p className="flex flex-wrap items-center gap-2">
        {/*
          Only 619 of the 1,688 equippable items have a sprite, so an empty slot here is the common
          case rather than the exception — it holds its width so a list of pieces stays aligned
          whether or not the game ships art for each one.
        */}
        <Sprite kind="item" name={piece.itemGameKey} />
        <span className="text-muted-foreground">{humanizeKey(piece.slot)}</span>
        <Abbreviated full={piece.itemGameKey}>{piece.itemGameKey}</Abbreviated>
        <Badge variant="secondary">{piece.tier}</Badge>
      </p>

      {piece.attributes.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1">
          {piece.attributes.map((attribute) => (
            <li key={attribute.attributeGameId}>
              <Badge variant="outline">
                {attribute.name} <span className="tabular-nums">+{attribute.level}</span>
              </Badge>
            </li>
          ))}
        </ul>
      )}

      <div className="text-muted-foreground mt-2">
        {/* Empty means no imbuement is applied. The endpoint does not know the piece's slot
            capacity, so this must never read as "no slots". */}
        {piece.imbuements.length === 0 ? (
          <p>Imbuements: none applied</p>
        ) : (
          <ul className="flex flex-wrap gap-1">
            {piece.imbuements.map((imbuement) => (
              <li key={imbuement.imbuementGameId}>
                <Badge variant="outline">
                  {humanizeKey(imbuement.imbuementGameId)} ({imbuement.tier}) —{' '}
                  {formatHuntTime(imbuement.msRemaining)}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

/**
 * A value the row is too narrow for is truncated with the game's own key one keyboard focus away,
 * rather than silently cut off at an ellipsis nobody can expand.
 */
function Abbreviated({ full, children }: { full: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger className="max-w-[18ch] truncate text-left font-medium">
        {children}
      </TooltipTrigger>
      <TooltipContent>{full}</TooltipContent>
    </Tooltip>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground">{children}</p>;
}
