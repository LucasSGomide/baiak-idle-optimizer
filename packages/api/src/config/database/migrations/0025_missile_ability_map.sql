CREATE TYPE "public"."CombatSourceKind" AS ENUM('basic', 'spell', 'weapon_element');--> statement-breakpoint
CREATE TYPE "public"."MissileConfidence" AS ENUM('measured', 'unconfirmed');--> statement-breakpoint
CREATE TABLE "missile_ability" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "missile_ability_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"missile_id" integer NOT NULL,
	"source_kind" "CombatSourceKind" NOT NULL,
	"ability" text,
	"vocation" "Vocation",
	"confidence" "MissileConfidence" NOT NULL,
	"evidence" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "missile_ability_missile_id_key" UNIQUE("missile_id")
);
