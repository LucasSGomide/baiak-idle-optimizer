ALTER TABLE "combat_event" ADD COLUMN "source_kind" "CombatSourceKind";--> statement-breakpoint
ALTER TABLE "combat_event" ADD COLUMN "ability_id" bigint;--> statement-breakpoint
ALTER TABLE "combat_event" ADD CONSTRAINT "combat_event_ability_id_missile_ability_id_fk" FOREIGN KEY ("ability_id") REFERENCES "public"."missile_ability"("id") ON DELETE no action ON UPDATE no action;