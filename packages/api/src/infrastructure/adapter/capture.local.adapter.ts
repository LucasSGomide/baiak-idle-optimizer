import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { appendFile, copyFile, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { pipeline } from 'node:stream/promises';

import { Inject, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { CapturePort, StoredCaptureType } from '../../application/port/capture.port';
import type { EnvironmentConfig } from '../../config/environment.config';

/**
 * Local-disk `CapturePort`: kept files are content-addressed under `CAPTURE_STORAGE_ROOT` by their
 * own sha256, and in-flight recording windows are built up under `CAPTURE_TEMP_ROOT` by their
 * uuid. Both roots come from the config module rather than `process.env` (non-negotiable 4).
 *
 * The two roots are separate directories, which is what makes a uuid filename incapable of
 * colliding with a sha256 one — the naming schemes never have to be compared.
 *
 * An S3 implementation later is this class again with a different body — nothing that calls
 * `CapturePort` knows a filesystem is involved.
 */
@Injectable()
export class LocalCaptureAdapter implements CapturePort {
  private readonly logger = new Logger(LocalCaptureAdapter.name);
  private readonly root: string;
  private readonly tempRoot: string;

  // The explicit @Inject keeps the class a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(@Inject(ConfigService) config: ConfigService<EnvironmentConfig, true>) {
    this.root = resolve(config.get('CAPTURE_STORAGE_ROOT', { infer: true }));
    this.tempRoot = resolve(config.get('CAPTURE_TEMP_ROOT', { infer: true }));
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

  async appendTemp(uuid: string, lines: string[]): Promise<void> {
    if (lines.length === 0) return;

    try {
      await mkdir(this.tempRoot, { recursive: true });
      // `appendFile` creates the file when it is missing, so the first batch of a window needs no
      // separate open — and every later batch lands after what is already there.
      await appendFile(this.tempPathFor(uuid), `${lines.join('\n')}\n`, 'utf8');
    } catch (error) {
      this.logger.error('Failed to append to a recording window', { uuid, error });
      throw new InternalServerErrorException('Failed to append to the recording window');
    }
  }

  async deleteTemp(uuid: string): Promise<void> {
    try {
      // `force` makes a missing file a no-op: a window that closed without ever receiving a frame,
      // or a second close, must not fail here.
      await rm(this.tempPathFor(uuid), { force: true });
    } catch (error) {
      this.logger.error('Failed to delete a recording window file', { uuid, error });
      throw new InternalServerErrorException('Failed to delete the recording window file');
    }
  }

  tempPathFor(uuid: string): string {
    return join(this.tempRoot, `${uuid}.ndjson`);
  }

  async sweepTemp(): Promise<number> {
    try {
      const names = await readdir(this.tempRoot).catch(() => []);

      for (const name of names) {
        await rm(join(this.tempRoot, name), { force: true, recursive: true });
      }

      if (names.length > 0) {
        // One line after the loop, never one per file (architecture-api.md — never log in a loop).
        this.logger.warn('Discarded recording windows left behind by a previous run', {
          count: names.length,
        });
      }

      return names.length;
    } catch (error) {
      this.logger.error('Failed to sweep the recording window folder', {
        tempRoot: this.tempRoot,
        error,
      });
      throw new InternalServerErrorException('Failed to sweep the recording window folder');
    }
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
