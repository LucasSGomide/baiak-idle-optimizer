CREATE TYPE "public"."HeterogeneityReason" AS ENUM('levelup', 'imbuement_expiry', 'build_change');--> statement-breakpoint
ALTER TABLE "capture" ADD COLUMN "is_heterogeneous" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "capture" ADD COLUMN "heterogeneity_reason" "HeterogeneityReason";--> statement-breakpoint
ALTER TABLE "capture" ADD COLUMN "heterogeneous_at" timestamp with time zone;