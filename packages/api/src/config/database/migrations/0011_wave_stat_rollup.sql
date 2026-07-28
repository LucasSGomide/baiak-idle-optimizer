CREATE TABLE "wave_stat" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "wave_stat_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"wave_id" bigint NOT NULL,
	"character_id" bigint NOT NULL,
	"element" "Element",
	"damage" integer DEFAULT 0 NOT NULL,
	"hits" integer DEFAULT 0 NOT NULL,
	"crits" integer DEFAULT 0 NOT NULL,
	"kills" integer DEFAULT 0 NOT NULL,
	"healing_done" integer DEFAULT 0 NOT NULL,
	"healing_received" integer DEFAULT 0 NOT NULL,
	"damage_taken" integer DEFAULT 0 NOT NULL,
	"mana_restored" integer DEFAULT 0 NOT NULL,
	"mana_drained" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "wave_stat_wave_character_element_key" UNIQUE NULLS NOT DISTINCT("wave_id","character_id","element")
);
--> statement-breakpoint
ALTER TABLE "combat_event" ADD COLUMN "target_character_id" bigint;--> statement-breakpoint
ALTER TABLE "wave_stat" ADD CONSTRAINT "wave_stat_wave_id_wave_id_fk" FOREIGN KEY ("wave_id") REFERENCES "public"."wave"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wave_stat" ADD CONSTRAINT "wave_stat_character_id_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."character"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "combat_event" ADD CONSTRAINT "combat_event_target_character_id_character_id_fk" FOREIGN KEY ("target_character_id") REFERENCES "public"."character"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wave_capture_boss_idx" ON "wave" USING btree ("capture_id","is_boss");