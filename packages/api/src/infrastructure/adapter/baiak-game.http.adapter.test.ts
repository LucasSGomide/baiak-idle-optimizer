import { Logger, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';

import type { EnvironmentConfig } from '../../config/environment.config';
import { BaiakGameHttpAdapter } from './baiak-game.http.adapter';
import { mockCharactersListResponseFactory } from './baiak-game.http.adapter.mock';

type MakeSutPropsType = {
  token?: string;
  responseStatus?: number;
  responseBody?: unknown;
};

function makeSut(props?: MakeSutPropsType) {
  const configValues: Record<string, string> = {
    BAIAK_API_URL: 'https://any-host.example/api/trpc',
    BAIAK_TOKEN: props?.token ?? 'any-token',
  };

  const mockConfig = {
    get: jest.fn((key: string) => configValues[key]),
  } as unknown as ConfigService<EnvironmentConfig, true>;

  const { mockCharactersListResponse } = mockCharactersListResponseFactory();
  const responseBody = props?.responseBody ?? mockCharactersListResponse;
  const responseStatus = props?.responseStatus ?? 200;

  const mockFetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify(responseBody), {
      status: responseStatus,
      headers: { 'content-type': 'application/json' },
    }),
  );

  const sut = new BaiakGameHttpAdapter(mockConfig);

  return { sut, mockConfig, mockFetch, mockCharactersListResponse };
}

describe('BaiakGameHttpAdapter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('listCharacters', () => {
    it('should send the browser user agent and the bearer token from config', async () => {
      const { sut, mockFetch, mockConfig } = makeSut();

      await sut.listCharacters();

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://any-host.example/api/trpc/characters.list?batch=1&input=%7B%7D');
      expect(init.headers).toEqual(
        expect.objectContaining({
          authorization: 'Bearer any-token',
          'user-agent': expect.stringContaining('Mozilla/5.0'),
        }),
      );
      expect(mockConfig.get).toHaveBeenCalledWith('BAIAK_TOKEN', { infer: true });
    });

    it('should unwrap the tRPC batch envelope into one parsed character per entry', async () => {
      const { sut } = makeSut();

      const result = await sut.listCharacters();

      expect(result).toHaveLength(2);
      expect(result.map((character) => character.name)).toEqual(['Finorio', 'Fineco']);
    });

    it('should parse level, skills, tree ranks and equipment with tier, attributes and imbuements', async () => {
      const { sut } = makeSut();

      const [character] = await sut.listCharacters();

      expect(character).toEqual(
        expect.objectContaining({
          gameId: '42',
          vocation: 'paladin',
          level: 120,
          skills: expect.objectContaining({ distance: 95 }),
          treeRanks: { p_might: 10, p_aim: 5, p_marksman: 1 },
          volatile: { exp: 1_234_567, gold: 89_000, stamina: 2_520 },
        }),
      );

      const weapon = character?.equipment.find((piece) => piece.slot === 'weapon');
      expect(weapon).toEqual({
        slot: 'weapon',
        itemGameKey: 'falcon bow',
        tier: 3,
        attributes: [
          { attributeGameId: 5, level: 3 },
          { attributeGameId: 18, level: 2 },
          { attributeGameId: 1, level: 1 },
        ],
        imbuements: [
          { gameId: 'strike', tier: 3, msRemaining: 7_200_000 },
          { gameId: 'vampirism', tier: 2, msRemaining: 3_600_000 },
        ],
      });
    });

    it('should skip an empty imbuement slot rather than dereference the null hole', async () => {
      const { sut } = makeSut();

      const [character] = await sut.listCharacters();

      // The helmet has two slots and one imbuement, so the payload holds `[{...}, null]`. Reading
      // `.id` off that hole crashed every snapshot run on 2026-07-31 — including the one
      // `POST /captures/recording` takes, which made recording impossible.
      const helmet = character?.equipment.find((piece) => piece.slot === 'helmet');
      expect(helmet?.imbuements).toEqual([
        { gameId: 'precision', tier: 3, msRemaining: 84_653_961 },
      ]);
    });

    it('should skip an empty attribute slot the same way', async () => {
      const { sut } = makeSut();

      const [character] = await sut.listCharacters();

      const helmet = character?.equipment.find((piece) => piece.slot === 'helmet');
      expect(helmet?.attributes).toEqual([{ attributeGameId: 9, level: 1 }]);
    });

    it('should parse a piece with empty attribute and imbuement arrays as none applied', async () => {
      const { sut } = makeSut();

      const [character] = await sut.listCharacters();

      const boots = character?.equipment.find((piece) => piece.slot === 'boots');
      expect(boots?.imbuements).toEqual([]);
      expect(boots?.attributes).toEqual([]);
    });

    it('should throw UnauthorizedException when the API responds 401', async () => {
      const { sut } = makeSut({ responseStatus: 401, responseBody: {} });

      await expect(sut.listCharacters()).rejects.toThrow(UnauthorizedException);
    });

    it('should log the expired token through Logger with structured context', async () => {
      const { sut } = makeSut({ responseStatus: 401, responseBody: {} });
      const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      await expect(sut.listCharacters()).rejects.toThrow(UnauthorizedException);

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('needs refreshing'),
        expect.objectContaining({ hint: expect.any(String) }),
      );
    });

    it('should throw UnauthorizedException without calling the API when no token is configured', async () => {
      const { sut, mockFetch } = makeSut({ token: '' });

      await expect(sut.listCharacters()).rejects.toThrow(UnauthorizedException);

      expect(mockFetch).not.toHaveBeenCalled();
    });
  });
});
