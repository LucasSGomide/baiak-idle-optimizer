CREATE TYPE "public"."CaptureKind" AS ENUM('hunt', 'boss_run');--> statement-breakpoint
ALTER TABLE "capture" ADD COLUMN "kind" "CaptureKind" DEFAULT 'hunt' NOT NULL;