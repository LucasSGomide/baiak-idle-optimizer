-- Roadmap 54. `captured_at` becomes frozen — when this build was first seen — and `last_seen_at`
-- absorbs the refresh the dedupe path used to write onto `captured_at`.
--
-- Added nullable, backfilled, then set NOT NULL: drizzle-kit emits a bare `ADD COLUMN ... NOT NULL`
-- which cannot apply to a table that already has rows, and this one has every snapshot ever taken.
-- The backfill is `= captured_at` because that is the last thing the old code wrote there.
ALTER TABLE "character_snapshot" ADD COLUMN "last_seen_at" timestamp with time zone;--> statement-breakpoint
UPDATE "character_snapshot" SET "last_seen_at" = "captured_at" WHERE "last_seen_at" IS NULL;--> statement-breakpoint
ALTER TABLE "character_snapshot" ALTER COLUMN "last_seen_at" SET NOT NULL;
