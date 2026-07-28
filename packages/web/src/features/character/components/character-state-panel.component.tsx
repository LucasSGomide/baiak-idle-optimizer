import type { ReactNode } from 'react';

import {
  formatCapturedAt,
  formatHuntTime,
  groupStatsBySource,
  humanizeKey,
  statSourceLabel,
} from '../utils/character-format.util';
import type { Character, CharacterSnapshot, SnapshotEquipment } from '../types/character.type';

interface CharacterStatePanelProps {
  character: Character;
}

/**
 * Read-only view of one character's latest snapshot. Renders from props alone so a planner screen
 * can embed it inline next to whatever decision it is supporting; the page above it owns the query.
 */
export function CharacterStatePanel({ character }: CharacterStatePanelProps) {
  const { name, vocation, snapshot } = character;

  return (
    <article
      aria-label={`${name} character state`}
      className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-5"
    >
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-lg font-semibold">{name}</h2>
        <p className="text-sm text-neutral-400">
          {humanizeKey(vocation)}
          {snapshot !== null && <> · level {snapshot.level}</>}
        </p>
        {snapshot !== null && (
          <p className="ml-auto text-xs text-neutral-500">
            captured {formatCapturedAt(snapshot.capturedAt)}
          </p>
        )}
      </header>

      {snapshot === null ? (
        <p className="mt-4 text-sm text-neutral-400">
          No snapshot captured yet — run the character snapshot command to fill this in.
        </p>
      ) : (
        <SnapshotSections snapshot={snapshot} />
      )}
    </article>
  );
}

function SnapshotSections({ snapshot }: { snapshot: CharacterSnapshot }) {
  const skills = Object.entries(snapshot.skills);
  const statGroups = groupStatsBySource(snapshot.stats);

  return (
    <div className="mt-5 grid gap-6 md:grid-cols-2">
      <Section title="Skills">
        {skills.length === 0 ? (
          <Empty>No skills reported</Empty>
        ) : (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            {skills.map(([skill, level]) => (
              <div key={skill} className="flex justify-between gap-2">
                <dt className="text-neutral-400">{humanizeKey(skill)}</dt>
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
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            {snapshot.talents.map((talent) => (
              <li key={talent.nodeGameKey} className="flex justify-between gap-2">
                <span className="text-neutral-400">{talent.nodeName}</span>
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
                <h4 className="text-xs uppercase tracking-wide text-neutral-500">
                  {statSourceLabel(group.source)}
                </h4>
                <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  {group.stats.map((stat) => (
                    <div
                      key={`${stat.source}-${stat.statKey}`}
                      className="flex justify-between gap-2"
                    >
                      <dt className="text-neutral-400">{humanizeKey(stat.statKey)}</dt>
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
    <li className="rounded border border-neutral-800 p-3 text-sm">
      <p className="flex flex-wrap items-baseline gap-2">
        <span className="text-neutral-400">{humanizeKey(piece.slot)}</span>
        <span className="font-medium">{piece.itemGameKey}</span>
        <span className="text-xs uppercase tracking-wide text-neutral-500">{piece.tier}</span>
      </p>

      {piece.attributes.length > 0 && (
        <ul className="mt-2 text-neutral-300">
          {piece.attributes.map((attribute) => (
            <li key={attribute.attributeGameId}>
              {attribute.name} <span className="tabular-nums">+{attribute.level}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-2 text-neutral-400">
        {/* Empty means no imbuement is applied. The endpoint does not know the piece's slot
            capacity, so this must never read as "no slots". */}
        {piece.imbuements.length === 0 ? (
          <p>Imbuements: none applied</p>
        ) : (
          <ul>
            {piece.imbuements.map((imbuement) => (
              <li key={imbuement.imbuementGameId}>
                {humanizeKey(imbuement.imbuementGameId)} ({imbuement.tier}) —{' '}
                {formatHuntTime(imbuement.msRemaining)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold text-neutral-200">{title}</h3>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-neutral-500">{children}</p>;
}
