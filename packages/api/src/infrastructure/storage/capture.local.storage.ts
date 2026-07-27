import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { pipeline } from 'node:stream/promises';

import { Inject, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { CaptureStorage, StoredCaptureType } from '../../application/storage/capture.storage';
import type { EnvironmentConfig } from '../../config/environment.config';

/**
 * Local-disk `CaptureStorage`: files are content-addressed under `CAPTURE_STORAGE_ROOT` by their
 * own sha256. The root comes from the config module rather than `process.env` (non-negotiable 4).
 *
 * An S3 implementation later is this class again with a different body — nothing that calls
 * `CaptureStorage` knows a filesystem is involved.
 */
@Injectable()
export class LocalCaptureStorage implements CaptureStorage {
  private readonly logger = new Logger(LocalCaptureStorage.name);
  private readonly root: string;

  // The explicit @Inject keeps the class a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(@Inject(ConfigService) config: ConfigService<EnvironmentConfig, true>) {
    this.root = resolve(config.get('CAPTURE_STORAGE_ROOT', { infer: true }));
  }

  async store(sourcePath: string): Promise<StoredCaptureType> {
    try {
      const sha256 = await this.hash(sourcePath);
      const path = this.pathFor(sha256);

      await mkdir(this.root, { recursive: true });

      // Content-addressed: a file already here has, by definition, identical bytes.
      if (!(await this.exists(path))) {
        await copyFile(sourcePath, path);
      }

      return { sha256, path };
    } catch (error) {
      this.logger.error('Failed to store capture file', { sourcePath, error });
      throw new InternalServerErrorException('Failed to store capture file');
    }
  }

  /**
   * `readline` over a read stream, so a 37 MB capture is walked in constant memory. Returning the
   * interface directly makes it `for await`-able without buffering a single extra line.
   */
  readLines(sha256: string): AsyncIterable<string> {
    return createInterface({
      input: createReadStream(this.pathFor(sha256), 'utf8'),
      crlfDelay: Number.POSITIVE_INFINITY,
    });
  }

  private pathFor(sha256: string): string {
    return join(this.root, `${sha256}.ndjson`);
  }

  private async hash(sourcePath: string): Promise<string> {
    const digest = createHash('sha256');

    await pipeline(createReadStream(sourcePath), digest);

    return digest.digest('hex');
  }

  private async exists(path: string): Promise<boolean> {
    try {
      await stat(path);
      return true;
    } catch {
      return false;
    }
  }
}
