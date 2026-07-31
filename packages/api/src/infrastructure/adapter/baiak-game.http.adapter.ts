import {
  BadGatewayException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type {
  BaiakGamePort,
  ParsedCharacter,
  ParsedEquipmentPiece,
} from '../../application/port/baiak-game.port';
import type { EnvironmentConfig } from '../../config/environment.config';

/** Cloudflare 403s a default (`node`/`undici`) user agent — a browser UA is required. */
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

interface RawImbuement {
  id: string;
  tier: number;
  ms: number;
}

interface RawAttribute {
  id: number;
  level?: number;
}

/**
 * An empty slot on a piece arrives as a `null` **hole in the array**, not as a shorter array — a
 * two-slot helmet carrying one imbuement sends `[{...}, null]`. Same shape the equipment record
 * uses for an empty slot one level up.
 */
interface RawEquipmentPiece {
  name: string;
  tier?: number;
  attrs?: (RawAttribute | null)[];
  imbues?: (RawImbuement | null)[];
}

interface RawCharacter {
  id: string | number;
  name: string;
  vocation: string;
  level: number;
  experience?: number;
  gold?: number;
  state?: {
    skills?: Record<string, number>;
    tree?: Record<string, number>;
    equipment?: Record<string, RawEquipmentPiece | null>;
    stamina?: number;
  };
}

interface TrpcBatchEntry {
  result?: { data?: unknown };
  error?: unknown;
}

@Injectable()
export class BaiakGameHttpAdapter implements BaiakGamePort {
  private readonly logger = new Logger(BaiakGameHttpAdapter.name);

  // The explicit @Inject keeps the class a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(
    @Inject(ConfigService) private readonly config: ConfigService<EnvironmentConfig, true>,
  ) {}

  async listCharacters(): Promise<ParsedCharacter[]> {
    const token = this.config.get('BAIAK_TOKEN', { infer: true });

    if (token === '') {
      this.logger.warn('BAIAK_TOKEN is not configured', {
        hint: 'copy localStorage["baiak-idle-token"] from a logged-in browser session',
      });
      throw new UnauthorizedException('BAIAK_TOKEN is not configured');
    }

    const baseUrl = this.config.get('BAIAK_API_URL', { infer: true });
    const url = `${baseUrl}/characters.list?batch=1&input=%7B%7D`;

    const response = await fetch(url, {
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${token}`,
        'user-agent': BROWSER_USER_AGENT,
      },
    });

    if (response.status === 401) {
      this.logger.warn('Game API returned 401 — the token expired and needs refreshing', {
        hint: 're-copy localStorage["baiak-idle-token"] from the browser',
      });
      throw new UnauthorizedException('Baiak token expired');
    }

    if (!response.ok) {
      this.logger.error('Game API request failed', { status: response.status });
      throw new BadGatewayException(`Game API responded with HTTP ${response.status}`);
    }

    const payload = (await response.json()) as unknown;

    return this.unwrap(payload).map((raw) => this.parseCharacter(raw));
  }

  /** tRPC batch envelope — `[{"result":{"data":<characters>}}]` — into the character array. */
  private unwrap(payload: unknown): RawCharacter[] {
    const batch = Array.isArray(payload) ? payload : [payload];
    const [first] = batch as TrpcBatchEntry[];

    if (first === undefined || typeof first !== 'object' || first === null) {
      this.logger.error('Game API response is not a tRPC batch', { payloadType: typeof payload });
      throw new BadGatewayException('Unexpected game API response shape');
    }

    if (first.error !== undefined) {
      this.logger.error('Game API returned a tRPC error', { error: first.error });
      throw new BadGatewayException('Game API returned a tRPC error');
    }

    const data = first.result?.data;

    if (!Array.isArray(data)) {
      this.logger.error('Game API response carries no result.data array', {});
      throw new BadGatewayException('Unexpected game API response shape');
    }

    return data as RawCharacter[];
  }

  private parseCharacter(raw: RawCharacter): ParsedCharacter {
    const state = raw.state ?? {};

    return {
      gameId: String(raw.id),
      name: raw.name,
      vocation: raw.vocation,
      level: raw.level,
      skills: state.skills ?? {},
      treeRanks: state.tree ?? {},
      equipment: Object.entries(state.equipment ?? {}).flatMap(([slot, piece]) =>
        piece === null ? [] : [this.parseEquipmentPiece(slot, piece)],
      ),
      volatile: {
        exp: raw.experience ?? 0,
        gold: raw.gold ?? 0,
        stamina: state.stamina ?? 0,
      },
    };
  }

  private parseEquipmentPiece(slot: string, piece: RawEquipmentPiece): ParsedEquipmentPiece {
    return {
      slot,
      itemGameKey: piece.name,
      tier: piece.tier ?? 0,
      // `flatMap` over the holes rather than `map`: an empty slot is nothing to record, and
      // reading `.id` off one is what took the whole snapshot run down.
      attributes: (piece.attrs ?? []).flatMap((attribute) =>
        attribute === null ? [] : [{ attributeGameId: attribute.id, level: attribute.level ?? 1 }],
      ),
      imbuements: (piece.imbues ?? []).flatMap((imbuement) =>
        imbuement === null
          ? []
          : [{ gameId: imbuement.id, tier: imbuement.tier, msRemaining: imbuement.ms }],
      ),
    };
  }
}
