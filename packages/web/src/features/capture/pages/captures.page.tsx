import { Link } from '@tanstack/react-router';

import { useCaptureControllerList } from '@/api/generated/captures/captures';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { CaptureRow } from '../components/capture-row.component';
import { formatHuntName } from '../utils/capture-format.util';

/**
 * The only read surface roadmap 04 owns: which captures exist, what they cover, and which ones are
 * unsafe to compare. The query lives here, not in the row, so a later detail screen can reuse the
 * row with a capture it already holds.
 */
export function CapturesPage() {
  const { data: captures, isPending, isError, error } = useCaptureControllerList();

  return (
    <section>
      <h1 className="text-xl font-semibold">Captures</h1>
      <p className="text-muted-foreground mt-1">
        Every loaded capture, newest first. A flagged capture had its party state move mid-run.
      </p>

      <div className="mt-6 space-y-4">
        {isPending && <p className="text-muted-foreground">Loading captures…</p>}

        {isError && (
          <p role="alert" className="text-destructive">
            Could not load captures: {error instanceof Error ? error.message : 'unknown error'}
          </p>
        )}

        {captures?.length === 0 && (
          <p className="text-muted-foreground">No captures have been loaded yet.</p>
        )}

        {captures !== undefined && captures.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Loaded captures</CardTitle>
              <CardDescription>{captures.length} in total</CardDescription>
            </CardHeader>
            <CardContent>
              {/* `Table` brings its own scroll container, so a wide row scrolls here and never
                  pushes the page body sideways. */}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Hunt</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Party levels</TableHead>
                    <TableHead>State</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {captures.map((capture) => (
                    <CaptureRow key={capture.id} capture={capture}>
                      {/*
                        The link lives here rather than inside the row: a row renders from props and
                        stays router-free, so a component test can pass it a capture without
                        mounting a route tree (architecture-web.md, Data access).
                      */}
                      <Link
                        to="/captures/$captureId"
                        params={{ captureId: String(capture.id) }}
                        className="underline-offset-4 hover:underline"
                      >
                        {formatHuntName(capture)}
                      </Link>
                    </CaptureRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>
    </section>
  );
}
