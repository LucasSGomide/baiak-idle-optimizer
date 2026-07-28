import { HttpResponse, http } from 'msw';

import { environment } from '@/config/environment.config';
import type { CaptureReport } from '../types/capture-report.type';
import type { Capture } from '../types/capture.type';

/** `GET /captures` served from fixtures — the one request this feature makes. */
export function capturesHandler(captures: Capture[]) {
  return http.get(`${environment.apiUrl}/captures`, () => HttpResponse.json(captures));
}

/** The same endpoint failing, for the page's error state. */
export function capturesErrorHandler() {
  return http.get(`${environment.apiUrl}/captures`, () =>
    HttpResponse.json({ message: 'boom' }, { status: 500 }),
  );
}

/** `GET /captures/:id/report` served from a fixture — the report and diff screens' one request. */
export function captureReportHandler(reports: CaptureReport[]) {
  return http.get(`${environment.apiUrl}/captures/:id/report`, ({ params }) => {
    const report = reports.find((each) => String(each.id) === params['id']);

    return report === undefined
      ? HttpResponse.json({ message: 'No capture with that id' }, { status: 404 })
      : HttpResponse.json(report);
  });
}
