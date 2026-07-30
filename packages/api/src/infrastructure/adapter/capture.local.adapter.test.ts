import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import type { EnvironmentConfig } from '../../config/environment.config';
import { LocalCaptureAdapter } from './capture.local.adapter';

const MOCK_CAPTURE_BODY = ['{"kind":"meta","t":1}', '{"kind":"msg","type":"fx","t":2}'].join('\n');

const MOCK_UUID = '0f3c1d9e-6a2b-4c8f-9d10-7e5b4a2c1f66';

async function makeSut() {
  const workspace = await mkdtemp(join(tmpdir(), 'capture-storage-'));
  const mockRoot = join(workspace, 'captures');
  const mockTempRoot = join(workspace, 'temp');
  const mockSourcePath = join(workspace, 'inbox.ndjson');

  await writeFile(mockSourcePath, `${MOCK_CAPTURE_BODY}\n`, 'utf8');

  // The real ConfigService, so the test proves both roots are read through the config module
  // rather than from process.env at the call site (non-negotiable 4).
  const module = await Test.createTestingModule({
    providers: [
      LocalCaptureAdapter,
      {
        provide: ConfigService,
        useValue: new ConfigService<EnvironmentConfig, true>({
          CAPTURE_STORAGE_ROOT: mockRoot,
          CAPTURE_TEMP_ROOT: mockTempRoot,
        } as unknown as Record<string, unknown>),
      },
    ],
  }).compile();

  const mockSha256 = createHash('sha256').update(`${MOCK_CAPTURE_BODY}\n`).digest('hex');

  return {
    sut: module.get(LocalCaptureAdapter),
    mockRoot,
    mockTempRoot,
    mockSourcePath,
    mockSha256,
  };
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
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

  describe('appendTemp', () => {
    it('should create the window file under the temp root and write the lines as NDJSON', async () => {
      const { sut, mockTempRoot } = await makeSut();

      await sut.appendTemp(MOCK_UUID, ['{"seq":0}', '{"seq":1}']);

      const written = await readFile(join(mockTempRoot, `${MOCK_UUID}.ndjson`), 'utf8');
      expect(written).toBe('{"seq":0}\n{"seq":1}\n');
    });

    it('should add to the same file on a second batch rather than truncating it', async () => {
      const { sut } = await makeSut();

      await sut.appendTemp(MOCK_UUID, ['{"seq":0}']);
      await sut.appendTemp(MOCK_UUID, ['{"seq":1}', '{"seq":2}']);

      const written = await readFile(sut.tempPathFor(MOCK_UUID), 'utf8');
      expect(written).toBe('{"seq":0}\n{"seq":1}\n{"seq":2}\n');
    });

    it('should write nothing at all for an empty batch', async () => {
      const { sut } = await makeSut();

      await sut.appendTemp(MOCK_UUID, []);

      // Not an empty file: a window that has taken no frames yet must stay absent, so the loader
      // fails loudly rather than storing zero bytes.
      await expect(exists(sut.tempPathFor(MOCK_UUID))).resolves.toBe(false);
    });
  });

  describe('deleteTemp', () => {
    it('should delete the window file', async () => {
      const { sut } = await makeSut();
      await sut.appendTemp(MOCK_UUID, ['{"seq":0}']);

      await sut.deleteTemp(MOCK_UUID);

      await expect(exists(sut.tempPathFor(MOCK_UUID))).resolves.toBe(false);
    });

    it('should not throw for a uuid that has no file', async () => {
      const { sut } = await makeSut();

      await expect(sut.deleteTemp(MOCK_UUID)).resolves.toBeUndefined();
    });
  });

  describe('tempPathFor', () => {
    it('should never collide with the sha256 path store writes to', async () => {
      const { sut, mockSourcePath, mockSha256 } = await makeSut();

      const stored = await sut.store(mockSourcePath);

      // Separate roots, so the two naming schemes never have to be compared.
      expect(sut.tempPathFor(MOCK_UUID)).not.toBe(stored.path);
      expect(sut.tempPathFor(mockSha256)).not.toBe(stored.path);
    });
  });

  describe('sweepTemp', () => {
    it('should delete every temp file and leave the storage root untouched', async () => {
      const { sut, mockRoot, mockTempRoot, mockSourcePath, mockSha256 } = await makeSut();
      await sut.store(mockSourcePath);
      await sut.appendTemp(MOCK_UUID, ['{"seq":0}']);
      await sut.appendTemp('a-second-window', ['{"seq":0}']);

      await expect(sut.sweepTemp()).resolves.toBe(2);

      await expect(readdir(mockTempRoot)).resolves.toEqual([]);
      await expect(readdir(mockRoot)).resolves.toEqual([`${mockSha256}.ndjson`]);
    });

    it('should report nothing swept when the temp root has never been created', async () => {
      const { sut } = await makeSut();

      await expect(sut.sweepTemp()).resolves.toBe(0);
    });
  });
});
