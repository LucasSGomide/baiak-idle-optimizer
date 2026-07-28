CREATE TYPE "public"."CaptureSegment" AS ENUM('boss', 'trash', 'all');--> statement-breakpoint
CREATE TABLE "capture_stat" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "capture_stat_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"capture_id" bigint NOT NULL,
	"character_id" bigint,
	"element" "Element",
	"segment" "CaptureSegment" NOT NULL,
	"damage" integer DEFAULT 0 NOT NULL,
	"hits" integer DEFAULT 0 NOT NULL,
	"crits" integer DEFAULT 0 NOT NULL,
	"kills" integer DEFAULT 0 NOT NULL,
	"healing_done" integer DEFAULT 0 NOT NULL,
	"healing_received" integer DEFAULT 0 NOT NULL,
	"damage_taken" integer DEFAULT 0 NOT NULL,
	"mana_restored" integer DEFAULT 0 NOT NULL,
	"mana_drained" integer DEFAULT 0 NOT NULL,
	"duration_ms" integer DEFAULT 0 NOT NULL,
	"xp" integer DEFAULT 0 NOT NULL,
	"gold" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "capture_stat_capture_character_element_segment_key" UNIQUE NULLS NOT DISTINCT("capture_id","character_id","element","segment")
);
--> statement-breakpoint
ALTER TABLE "capture_stat" ADD CONSTRAINT "capture_stat_capture_id_capture_id_fk" FOREIGN KEY ("capture_id") REFERENCES "public"."capture"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capture_stat" ADD CONSTRAINT "capture_stat_character_id_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."character"("id") ON DELETE no action ON UPDATE no action;