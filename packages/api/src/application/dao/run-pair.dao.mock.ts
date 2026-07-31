import {
  mockRunSide,
  mockRunSideWithTactics,
} from '../../domain/value-object/run-pair-comparability.vo.mock';
import type { RunPairDao } from './run-pair.dao';

export { mockRunSide, mockRunSideWithTactics };

export function mockRunPairDaoFactory() {
  const mockBeforeSide = mockRunSide();
  const mockAfterSide = mockRunSideWithTactics();

  const mockRunPairDao: jest.Mocked<RunPairDao> = {
    findRunSide: jest.fn(async (captureId: number) =>
      captureId === mockBeforeSide.captureId ? mockBeforeSide : mockAfterSide,
    ),
  };

  return { mockRunPairDao, mockBeforeSide, mockAfterSide };
}
