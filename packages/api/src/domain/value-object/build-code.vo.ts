import { BadRequestException } from '@nestjs/common';

import { TalentAllocation, type TalentRanksType } from './talent-allocation.vo';
import { FULL_UNLOCK_LEVEL, type TalentLevelType, type TalentTree } from './talent-tree.vo';
import {
  codeLetterForVocation,
  vocationFromCodeLetter,
  VOCATION_CODE_LETTERS,
  type Vocation,
} from './vocation.enum';

/**
 * `BT1-<VOC><LEVEL>-<PAYLOAD>`, the string the simulator's "Carregar de um codigo" box accepts.
 *
 * - `VOC` — one of `K P S D M`.
 * - `LEVEL` — decimal digits, or `F` for "all points unlocked".
 * - `PAYLOAD` — one hex digit per node, **nodes sorted alphabetically by game key**, trailing zeros
 *   stripped, uppercase.
 *
 * The ordering is the whole game: one node out of place and every digit after it shifts, producing
 * a code that pastes cleanly and builds the wrong character. That is why the parity test against a
 * real exported code is the acceptance gate for this package rather than a nice-to-have.
 */
const CODE_PATTERN = /^BT1-([KPSDM])(F|\d{1,7})-([0-9A-Fa-f]*)$/;

/** One hex digit per node caps a rank at 15. Nothing in the game comes close (the max is 10). */
const MAX_ENCODABLE_RANK = 15;

export const BUILD_CODE_FORMAT = `BT1-<${VOCATION_CODE_LETTERS.join('')}><LEVEL|${FULL_UNLOCK_LEVEL}>-<PAYLOAD>`;

export type BuildCodePropsType = {
  vocation: Vocation;
  level: TalentLevelType;
  /** Hex digits, trailing zeros already stripped. Empty for an allocation that spends nothing. */
  payload: string;
};

export class BuildCode {
  private constructor(private readonly props: BuildCodePropsType) {}

  /**
   * Reads the header without needing a tree — the vocation letter is what tells the caller *which*
   * tree to load before {@link toAllocation} can expand the payload.
   */
  static parse(code: string): BuildCode {
    const match = CODE_PATTERN.exec(code.trim());

    if (match === null) {
      throw new BadRequestException(
        `"${code}" is not a build code (expected ${BUILD_CODE_FORMAT})`,
      );
    }

    const [, letter = '', level = '', payload = ''] = match;

    return new BuildCode({
      vocation: vocationFromCodeLetter(letter),
      level: level === FULL_UNLOCK_LEVEL ? FULL_UNLOCK_LEVEL : Number(level),
      payload: payload.toUpperCase(),
    });
  }

  static fromAllocation(
    tree: TalentTree,
    level: TalentLevelType,
    allocation: TalentAllocation,
  ): BuildCode {
    const unknown = Object.keys(allocation.ranks).filter(
      (gameKey) => tree.findNode(gameKey) === undefined,
    );

    if (unknown.length > 0) {
      throw new BadRequestException(
        `Cannot encode ${unknown.join(', ')} — not ${tree.vocation} node(s), and a code has nowhere to put them`,
      );
    }

    const payload = BuildCode.orderedNodeKeys(tree)
      .map((gameKey) => BuildCode.digitFor(tree, gameKey, allocation.rankOf(gameKey)))
      .join('')
      .replace(/0+$/, '');

    return new BuildCode({ vocation: tree.vocation, level, payload });
  }

  get vocation(): Vocation {
    return this.props.vocation;
  }

  get level(): TalentLevelType {
    return this.props.level;
  }

  get payload(): string {
    return this.props.payload;
  }

  get value(): string {
    return `BT1-${codeLetterForVocation(this.props.vocation)}${this.props.level}-${this.props.payload}`;
  }

  /**
   * Expands the payload against `tree`. A digit above a node's max is **rejected, never clamped**:
   * the game would not sell that rank, so a code carrying it is wrong, and quietly lowering it
   * hands back a build the caller did not ask for.
   */
  toAllocation(tree: TalentTree): TalentAllocation {
    if (tree.vocation !== this.props.vocation) {
      throw new BadRequestException(
        `Build code is for a ${this.props.vocation} but the tree is a ${tree.vocation} one`,
      );
    }

    const gameKeys = BuildCode.orderedNodeKeys(tree);

    if (this.props.payload.length > gameKeys.length) {
      throw new BadRequestException(
        `Build code has ${this.props.payload.length} digits but the ${tree.vocation} tree has ${gameKeys.length} nodes`,
      );
    }

    const ranks: Record<string, number> = {};

    for (const [index, digit] of [...this.props.payload].entries()) {
      const gameKey = gameKeys[index]!;
      const rank = Number.parseInt(digit, 16);
      const node = tree.findNode(gameKey)!;

      if (rank > node.maxRank) {
        throw new BadRequestException(
          `${node.name} (${gameKey}): build code holds rank ${rank}, above its max of ${node.maxRank}`,
        );
      }

      if (rank > 0) ranks[gameKey] = rank;
    }

    return TalentAllocation.create(ranks as TalentRanksType);
  }

  /** The payload's position order: node game keys sorted alphabetically. */
  private static orderedNodeKeys(tree: TalentTree): string[] {
    return tree.nodes.map((node) => node.gameKey).sort();
  }

  private static digitFor(tree: TalentTree, gameKey: string, rank: number): string {
    const node = tree.findNode(gameKey)!;

    if (rank > node.maxRank) {
      throw new BadRequestException(
        `${node.name} (${gameKey}): rank ${rank} exceeds its max of ${node.maxRank}`,
      );
    }

    if (rank > MAX_ENCODABLE_RANK) {
      throw new BadRequestException(
        `${node.name} (${gameKey}): rank ${rank} does not fit in one hex digit (max ${MAX_ENCODABLE_RANK})`,
      );
    }

    return rank.toString(16).toUpperCase();
  }
}
