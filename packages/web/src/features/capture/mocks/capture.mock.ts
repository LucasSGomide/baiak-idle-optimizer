import { HttpResponse, http } from 'msw';

import {
  getCaptureControllerListMockHandler,
  getCaptureControllerReportMockHandler,
} from '@/api/generated/captures/captures.msw';

import type { CaptureReport } from '../types/capture-report.type';
import type { Capture } from '../types/capture.type';

/**
 * Builders for the `GET /captures` shapes. Typed as the generated contract, so a change to the API
 * breaks the fixtures at compile time rather than leaving tests passing against a stale shape.
 */
export function aCapture(overrides: Partial<Capture> = {}): Capture {
  return {
    id: 1,
    name: null,
    kind: 'hunt',
    huntName: 'Troll Cave',
    startedAt: '2026-01-01T12:00:00.000Z',
    endedAt: '2026-01-01T13:58:00.000Z',
    isHeterogeneous: false,
    reason: null,
    heterogeneousAt: null,
    partyLevelRange: { min: 118, max: 120 },
    userscriptVersion: '2.7.0',
    ...overrides,
  };
}

/** A capture the party levelled up during — the flagged shape the list has to warn about. */
export function aFlaggedCapture(overrides: Partial<Capture> = {}): Capture {
  return aCapture({
    id: 2,
    isHeterogeneous: true,
    reason: 'levelup',
    heterogeneousAt: '2026-01-01T12:22:00.000Z',
    ...overrides,
  });
}

/** `GET /captures` returning exactly these rows, through the handler Orval generates. */
export function capturesHandler(captures: Capture[]) {
  return getCaptureControllerListMockHandler(captures);
}

/** `GET /captures/:id/report` returning one report, through the generated handler. */
export function captureReportHandler(report: CaptureReport) {
  return getCaptureControllerReportMockHandler(report);
}

/**
 * The report endpoint answering per id, 404 for anything else. Hand-written on purpose: Orval only
 * generates the 200, so a not-found path cannot come from the spec.
 */
export function captureReportByIdHandler(reports: CaptureReport[]) {
  return http.get('*/captures/:id/report', ({ params }) => {
    const report = reports.find((each) => String(each.id) === params['id']);

    return report === undefined
      ? HttpResponse.json({ message: 'No capture with that id' }, { status: 404 })
      : HttpResponse.json(report);
  });
}

/** `PATCH /captures/:id/name` refusing. Orval only generates the 204, so a failure is hand-written. */
export function captureRenameErrorHandler() {
  return http.patch('*/captures/:id/name', () =>
    HttpResponse.json({ message: 'boom' }, { status: 500 }),
  );
}

/** `DELETE /captures/:id` refusing, on the same terms. */
export function captureDeleteErrorHandler() {
  return http.delete('*/captures/:id', () =>
    HttpResponse.json({ message: 'boom' }, { status: 500 }),
  );
}

/**
 * The endpoints failing. The generated handlers only ever produce a 200, so an error state needs a
 * hand-written one — that is the whole reason this is not `server.use(generatedHandler(...))`.
 */
export function capturesErrorHandler() {
  return http.get('*/captures', () => HttpResponse.json({ message: 'boom' }, { status: 500 }));
}

/** `GET /captures/:id/report` for an id that does not exist. */
export function captureReportNotFoundHandler() {
  return http.get('*/captures/:id/report', () =>
    HttpResponse.json({ message: 'No capture with that id' }, { status: 404 }),
  );
}
