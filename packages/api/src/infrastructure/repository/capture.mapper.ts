import type { Capture } from '../../domain/aggregate/capture.aggregate';
import type { Wave } from '../../domain/entity/wave.entity';

/**
 * Domain ↔ row mapping for captures (gotcha #3). Deliberately structural rather than importing the
 * Drizzle schema's inferred insert types: the domain must stay free of persistence, and the
 * repository is the one place allowed to know both shapes.
 */
export interface CaptureRowValuesType {
  fileSha256: string;
  filePath: string;
  userscriptVersion: string | null;
  startedAt: Date;
  endedAt: Date | null;
}

export interface WaveRowValuesType {
  captureId: number;
  cycle: number;
  waveNo: number;
  isBoss: boolean;
  startedAt: Date;
  endedAt: Date | null;
}

export function toCaptureValues(capture: Capture): CaptureRowValuesType {
  return {
    fileSha256: capture.fileSha256,
    filePath: capture.filePath,
    userscriptVersion: capture.userscriptVersion ?? null,
    startedAt: capture.startedAt,
    endedAt: capture.endedAt ?? null,
  };
}

export function toWaveValues(wave: Wave, captureId: number): WaveRowValuesType {
  return {
    captureId,
    cycle: wave.cycle,
    waveNo: wave.waveNo,
    isBoss: wave.isBoss,
    startedAt: wave.startedAt,
    endedAt: wave.endedAt ?? null,
  };
}
