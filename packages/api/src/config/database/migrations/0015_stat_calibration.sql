CREATE TYPE "public"."CalibrationObservable" AS ENUM('damage_rate', 'damage_per_hit', 'crit_rate', 'attack_interval', 'party_damage_rate');--> statement-breakpoint
CREATE TYPE "public"."PlannerObjective" AS ENUM('dps', 'sustain', 'ehp', 'xp_per_hour', 'gold_per_hour');--> statement-breakpoint
CREATE TABLE "stat_calibration" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "stat_calibration_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"stat_key" text NOT NULL,
	"objective" "PlannerObjective" NOT NULL,
	"vocation" "Vocation",
	"weight" double precision NOT NULL,
	"interval_low" double precision,
	"interval_high" double precision,
	"observable" "CalibrationObservable" NOT NULL,
	"measured_from" double precision NOT NULL,
	"measured_to" double precision NOT NULL,
	"capture_ids" integer[] DEFAULT '{}' NOT NULL,
	"is_explained" boolean DEFAULT true NOT NULL,
	"measured_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stat_calibration_stat_key_objective_vocation_key" UNIQUE NULLS NOT DISTINCT("stat_key","objective","vocation")
);
