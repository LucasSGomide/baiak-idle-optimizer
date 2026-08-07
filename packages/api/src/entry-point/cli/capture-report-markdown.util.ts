import { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import type {
  CaptureReportCharacterType,
  CaptureReportSegmentType,
  CaptureReportType,
} from '../../application/read/get-capture-report.use-case';

/**
 * Renders a capture report as the markdown a knowledge-base measurement record holds.
 *
 * This is the replacement for `report.py --measurement`: the roadmap commits to this feature
 * *generating* that folder, so deleting the script without it would drop the capability silently.
 * The sections mirror `to_markdown()`'s — damage by actor, per-element split, damage taken, sustain
 * — with boss and trash reported side by side, which the script could not do.
 */

function number(value: number): string {
  return value.toLocaleString('en-US');
}

/** A null ratio is *unknown*, not zero — an em dash, never `0%`, exactly as the screen renders it. */
function percent(value: number | null): string {
  return value === null ? '—' : `${(value * 100).toFixed(2)}%`;
}

function rate(value: number | null): string {
  return value === null ? '—' : number(Math.round(value));
}

function duration(ms: number): string {
  const minutes = Math.round(ms / 60_000);

  return `${number(minutes)} min`;
}

function actorRows(segment: CaptureReportSegmentType): string[] {
  return segment.characters.map((each) =>
    [
      '',
      `${each.name} (${each.vocation})`,
      number(each.damage),
      percent(each.damageShare),
      number(each.hits),
      percent(each.critRate),
      number(each.kills),
      '',
    ].join(' | '),
  );
}

function elementSection(character: CaptureReportCharacterType): string[] {
  if (character.elements.length === 0) return [];

  const ordered = [...character.elements].sort((left, right) => right.damage - left.damage);

  return [
    `#### ${character.name}`,
    '',
    '| Element | Damage | Share of actor | Hits | Kills |',
    '|---|---:|---:|---:|---:|',
    ...ordered.map((element) =>
      [
        '',
        element.element,
        number(element.damage),
        character.damage === 0 ? '—' : `${((100 * element.damage) / character.damage).toFixed(2)}%`,
        number(element.hits),
        number(element.kills),
        '',
      ].join(' | '),
    ),
    '',
  ];
}

function segmentSection(segment: CaptureReportSegmentType): string[] {
  const lines = [
    `## ${segment.segment}`,
    '',
    `${duration(segment.durationMs)} of waves · xp **${number(segment.xp)}** ` +
      `(${rate(segment.xpPerHour)}/h) · gold **${number(segment.gold)}** ` +
      `(${rate(segment.goldPerHour)}/h)`,
    '',
    '### Damage by actor',
    '',
    '| Actor | Damage | Share | Hits | Crit % | Kills |',
    '|---|---:|---:|---:|---:|---:|',
    ...actorRows(segment),
    '',
  ];

  if (segment.characters.length > 0) {
    lines.push('### Damage by element per actor', '');
    for (const character of segment.characters) lines.push(...elementSection(character));

    lines.push(
      '### Sustain and damage taken',
      '',
      '| Actor | Healing done | Heal share | Healing received | Damage taken | Mana restored | Mana drained |',
      '|---|---:|---:|---:|---:|---:|---:|',
      ...segment.characters.map((each) =>
        [
          '',
          each.name,
          number(each.healingDone),
          percent(each.healShare),
          number(each.healingReceived),
          number(each.damageTaken),
          number(each.manaRestored),
          number(each.manaDrained),
          '',
        ].join(' | '),
      ),
      '',
    );
  }

  return lines;
}

export function toMeasurementMarkdown(report: CaptureReportType): string {
  const all = report.segments.find((segment) => segment.segment === 'all');
  const lines = [
    // A boss run has no hunt and never will — it was fought outside every one of them, so its
    // null is a fact about the capture rather than a gap in the reference data.
    `# Combat log report — ${report.kind === CaptureKind.BOSS_RUN ? 'boss run' : (report.huntName ?? 'unknown hunt')}`,
    '',
    `Capture ${report.id} · started ${report.startedAt.toISOString()} · ` +
      `${all === undefined ? '—' : duration(all.durationMs)} of waves`,
    '',
  ];

  if (report.isHeterogeneous) {
    lines.push(
      `> ⚠️ The party's build did not hold still (${report.reason ?? 'unknown reason'}` +
        `${report.heterogeneousAt === null ? '' : ` at ${report.heterogeneousAt.toISOString()}`}). ` +
        'These numbers span a build change and are not safe to read as one configuration.',
      '',
    );
  }

  if (report.critRateIsDisputed) {
    lines.push(
      "> ⚠️ Crit rate is disputed: the game's bonuses panel disagrees with the measured rate. " +
        'Every crit figure below is what was measured, unadjusted — do not publish one bare.',
      '',
    );
  }

  // Boss beside trash, never blended: boss waves are 15.7% of all combat events, and averaging
  // them in is the specific error the whole rollup exists to prevent.
  for (const segment of report.segments) lines.push(...segmentSection(segment));

  lines.push(
    '---',
    '',
    'Damage is damage *inflicted*, not damage-to-kill — the measured baseline overkills by ~13%.',
    '',
  );

  return lines.join('\n');
}
