# 05 — Capture ingestion when the API is not on your machine

**Depends on:** R20 · **Estimate:** 5 · **Verdict:** viable, not yet spiked

## Context
- Capture files land on your PC, in `tools/socket-capture/captures/`. Every ingestion path reads
  them off local disk. A Lambda has no such directory.
- Nothing deploys today — there is no `sst.config.ts` and no `entry-point/lambda/`. This is the
  question to answer *before* the first deploy, not a bug in anything running.

## Technical Details:
- **The question** — how does a capture recorded in your browser reach a database the API talks to,
  when the API is not on the machine holding the file.
- **Option A: browser upload.** The web app posts the `.ndjson` to the API, or straight to S3 with a
  presigned URL. Fits `CapturePort` as designed — it already anticipates S3 as "a new class plus a
  provider swap with no call-site change". Costs a multipart or presigned path and a 37 MB body.
- **Option B: the sink posts to the API.** `sink.py` sends the finished capture instead of only
  writing the file. Removes the file from the loop entirely, but couples the recorder to a running
  API and a token, which roadmap 19 deliberately avoids.
- **Option C: ingestion stays local, deployment is read-only.** `make load-capture` runs against the
  deployed database from your PC; the hosted API only ever reads. Cheapest, and honest about who
  actually uses this app.
- **Storage** — `CAPTURE_STORAGE_ROOT` is the copy the app keeps, `CAPTURE_SOURCE_ROOT` is where
  files are read from. Only the first needs to become S3 for a deploy; the second may simply not
  exist there.
- **Spike** — measure the real capture sizes in `tools/socket-capture/captures/` against Lambda's
  6 MB request body limit before assuming an upload endpoint is possible at all.
- **Back-end** — none until a direction is picked.
- **Database** — none.
- **Dependencies** — an S3 client only under option A.
- **Seeders** — none.

### Technical References:
- `packages/api/src/application/port/capture.port.ts` — the port's own comment: a 37 MB file must
  never be held in memory, the only supported read is a line stream, and S3 is a provider swap.
- `packages/api/src/config/environment.config.ts:42,52` — the two roots, and the comment noting
  `CAPTURE_SOURCE_ROOT` defaults inside the repo where `CAPTURE_STORAGE_ROOT` deliberately does not.
- `packages/api/src/infrastructure/adapter/capture.local.adapter.ts` — the local implementation an
  S3 one would sit beside.
- `docs/gotchas.md` #1 — the Lambda handler must point at built Nest output; the SST function is a
  thin re-export of `packages/api/dist/entry-point/lambda/main.js`. Neither file exists yet.
- `docs/roadmap/20-capture-refresh-button.md` — the refresh button whose local-disk dependency raised
  this, and whose blocker points here.
- `docs/roadmap/19-recorder-control.md` — the recorder stays a dumb file writer with no API
  dependency; option B contradicts that on purpose and should be weighed against it.
- `CLAUDE.md` — "Deploy: SST v3, Lambda entry-point via `@fastify/aws-lambda`" is the stated target,
  which is what makes this worth answering rather than ignoring.

## Blockers:
- **Nobody has decided the app is deployed at all.** Option C is only unattractive if there is a
  second user or a second machine, and that has never been stated. The answer changes which of the
  three options is even worth costing.
- **Lambda's request body limit is 6 MB**, and captures are sized in tens of megabytes
  (`capture.port.ts` names 37 MB as the case it was designed around). Option A therefore means
  presigned direct-to-S3, not an upload endpoint — a materially bigger piece of work than it sounds.
- A capture is loaded inside one transaction. Whatever path is chosen, the parse still streams a
  large file, and a 15-minute Lambda ceiling against a 37 MB `.ndjson` is unmeasured.

## Findings
Not yet spiked.

Established from the repo: nothing deploys today — no `sst.config.ts`, no `entry-point/lambda/` —
so this blocks nothing and breaks nothing right now. `CapturePort` was written with this exact move
in mind and names S3 as a provider swap with no call-site change, so the back-end cost of option A
is smaller than the transport cost. The two config roots are already separate, which means a
deployed environment can keep `CAPTURE_STORAGE_ROOT` and simply have no `CAPTURE_SOURCE_ROOT` —
directory-scan ingestion is inherently a local-only feature, and that is a fact about the feature
rather than a gap to close.

The cheapest honest answer is option C: ingest locally against the deployed database, and let the
hosted API read. It is only wrong if someone other than you needs to load a capture.
