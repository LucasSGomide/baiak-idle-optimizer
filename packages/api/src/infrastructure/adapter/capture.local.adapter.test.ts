import { createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import type { EnvironmentConfig } from '../../config/environment.config';
import { LocalCaptureAdapter } from './capture.local.adapter';

const MOCK_CAPTURE_BODY = ['{"kind":"meta","t":1}', '{"kind":"msg","type":"fx","t":2}'].join('\n');

async function makeSut() {
  const workspace = await mkdtemp(join(tmpdir(), 'capture-storage-'));
  const mockRoot = join(workspace, 'captures');
  const mockSourcePath = join(workspace, 'inbox.ndjson');

  await writeFile(mockSourcePath, `${MOCK_CAPTURE_BODY}\n`, 'utf8');

  // The real ConfigService, so the test proves the root is read through the config module rather
  // than from process.env at the call site (non-negotiable 4).
  const module = await Test.createTestingModule({
    providers: [
      LocalCaptureAdapter,
      {
        provide: ConfigService,
        useValue: new ConfigService<EnvironmentConfig, true>({
          CAPTURE_STORAGE_ROOT: mockRoot,
        } as unknown as Record<string, unknown>),
      },
    ],
  }).compile();

  const mockSha256 = createHash('sha256').update(`${MOCK_CAPTURE_BODY}\n`).digest('hex');

  return { sut: module.get(LocalCaptureAdapter), mockRoot, mockSourcePath, mockSha256 };
}

describe('LocalCaptureAdapter', () => {
  describe('store', () => {
    it('should store the file under its own sha256 beneath the configured root', async () => {
      const { sut, mockRoot, mockSourcePath, mockSha256 } = await makeSut();

      const stored = await sut.store(mockSourcePath);

      expect(stored.sha256).toBe(mockSha256);
      expect(stored.path).toBe(join(mockRoot, `${mockSha256}.ndjson`));
      await expect(readFile(stored.path, 'utf8')).resolves.toBe(`${MOCK_CAPTURE_BODY}\n`);
    });

    it('should be idempotent, because identical bytes address the same path', async () => {
      const { sut, mockSourcePath } = await makeSut();

      const first = await sut.store(mockSourcePath);
      const second = await sut.store(mockSourcePath);

      expect(second).toEqual(first);
    });

    it('should fail with an internal error when the source file does not exist', async () => {
      const { sut } = await makeSut();

      await expect(sut.store('/no-such-capture.ndjson')).rejects.toThrow(
        'Failed to store capture file',
      );
    });
  });

  describe('readLines', () => {
    it('should stream the stored file back one line at a time', async () => {
      const { sut, mockSourcePath } = await makeSut();
      const { sha256 } = await sut.store(mockSourcePath);

      const lines: string[] = [];
      for await (const line of sut.readLines(sha256)) {
        lines.push(line);
      }

      expect(lines).toEqual(MOCK_CAPTURE_BODY.split('\n'));
    });
  });
});
