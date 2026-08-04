-- `game_key` is `<game_id>:<tier>`, so the new column is recoverable from it on an existing
-- database — added nullable, backfilled, then tightened.
ALTER TABLE "imbuement" ADD COLUMN "game_id" text;--> statement-breakpoint
UPDATE "imbuement" SET "game_id" = split_part("game_key", ':', 1) WHERE "game_id" IS NULL;--> statement-breakpoint
ALTER TABLE "imbuement" ALTER COLUMN "game_id" SET NOT NULL;
