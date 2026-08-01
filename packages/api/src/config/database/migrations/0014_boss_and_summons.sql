CREATE TYPE "public"."BossRarity" AS ENUM('bane', 'archfoe', 'nemesis');--> statement-breakpoint
CREATE TABLE "boss" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "boss_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"game_key" text NOT NULL,
	"monster_id" bigint NOT NULL,
	"min_level" integer NOT NULL,
	"rarity" "BossRarity" NOT NULL,
	"summon_count" integer,
	"first_seen_snapshot_id" bigint NOT NULL,
	"last_seen_snapshot_id" bigint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "boss_game_key_key" UNIQUE("game_key")
);
--> statement-breakpoint
CREATE TABLE "boss_summon" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "boss_summon_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"boss_id" bigint NOT NULL,
	"monster_id" bigint NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "boss_summon_boss_monster_key" UNIQUE("boss_id","monster_id"),
	CONSTRAINT "boss_summon_boss_position_key" UNIQUE("boss_id","position")
);
--> statement-breakpoint
ALTER TABLE "boss" ADD CONSTRAINT "boss_monster_id_monster_id_fk" FOREIGN KEY ("monster_id") REFERENCES "public"."monster"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "boss" ADD CONSTRAINT "boss_first_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("first_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "boss" ADD CONSTRAINT "boss_last_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("last_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "boss_summon" ADD CONSTRAINT "boss_summon_boss_id_boss_id_fk" FOREIGN KEY ("boss_id") REFERENCES "public"."boss"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "boss_summon" ADD CONSTRAINT "boss_summon_monster_id_monster_id_fk" FOREIGN KEY ("monster_id") REFERENCES "public"."monster"("id") ON DELETE cascade ON UPDATE no action;