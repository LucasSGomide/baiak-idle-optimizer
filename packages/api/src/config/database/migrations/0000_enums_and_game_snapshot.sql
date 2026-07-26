CREATE TYPE "public"."CombatEventKind" AS ENUM('dealt', 'taken', 'healOther', 'healSelf', 'potion');--> statement-breakpoint
CREATE TYPE "public"."Element" AS ENUM('physical', 'energy', 'earth', 'fire', 'ice', 'holy', 'death');--> statement-breakpoint
CREATE TYPE "public"."EquipSlot" AS ENUM('weapon', 'ammo', 'shield', 'helmet', 'armor', 'legs', 'boots', 'amulet', 'ring', 'trinket');--> statement-breakpoint
CREATE TYPE "public"."ImbuementTier" AS ENUM('basic', 'intricate', 'powerful');--> statement-breakpoint
CREATE TYPE "public"."Tier" AS ENUM('common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical');--> statement-breakpoint
CREATE TYPE "public"."Vocation" AS ENUM('knight', 'paladin', 'sorcerer', 'druid', 'monk');--> statement-breakpoint
CREATE TABLE "game_snapshot" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "game_snapshot_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"bundle_url" text NOT NULL,
	"sha256" text NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL,
	"monster_mult" jsonb NOT NULL,
	"active_events" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_snapshot_sha256_key" UNIQUE("sha256")
);
