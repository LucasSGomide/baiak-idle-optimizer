CREATE TABLE "hunt" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "hunt_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"game_key" text NOT NULL,
	"name" text NOT NULL,
	"min_level" integer NOT NULL,
	"max_alive" integer,
	"spawn_ms" integer,
	"boss_monster_id" bigint,
	"first_seen_snapshot_id" bigint NOT NULL,
	"last_seen_snapshot_id" bigint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hunt_game_key_key" UNIQUE("game_key")
);
--> statement-breakpoint
CREATE TABLE "hunt_monster" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "hunt_monster_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"hunt_id" bigint NOT NULL,
	"monster_id" bigint NOT NULL,
	"position" integer NOT NULL,
	"weight" integer,
	CONSTRAINT "hunt_monster_hunt_monster_key" UNIQUE("hunt_id","monster_id"),
	CONSTRAINT "hunt_monster_hunt_position_key" UNIQUE("hunt_id","position")
);
--> statement-breakpoint
CREATE TABLE "monster" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "monster_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"game_key" text NOT NULL,
	"name" text NOT NULL,
	"hp" integer NOT NULL,
	"exp" integer NOT NULL,
	"armor" integer,
	"speed" integer,
	"size" integer,
	"dmg_min" integer,
	"dmg_max" integer,
	"ranged" boolean,
	"missile" text,
	"hit_effect" text,
	"look_type" integer,
	"look_type_ex" integer,
	"color" text,
	"outfit" jsonb,
	"abilities" jsonb,
	"first_seen_snapshot_id" bigint NOT NULL,
	"last_seen_snapshot_id" bigint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "monster_game_key_key" UNIQUE("game_key")
);
--> statement-breakpoint
CREATE TABLE "monster_loot" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "monster_loot_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"monster_id" bigint NOT NULL,
	"entry_index" integer NOT NULL,
	"item_key" text NOT NULL,
	"chance" integer NOT NULL,
	"max_amount" integer,
	CONSTRAINT "monster_loot_monster_entry_key" UNIQUE("monster_id","entry_index")
);
--> statement-breakpoint
CREATE TABLE "monster_resist" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "monster_resist_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"monster_id" bigint NOT NULL,
	"element" "Element" NOT NULL,
	"value" integer NOT NULL,
	CONSTRAINT "monster_resist_monster_element_key" UNIQUE("monster_id","element")
);
--> statement-breakpoint
ALTER TABLE "hunt" ADD CONSTRAINT "hunt_boss_monster_id_monster_id_fk" FOREIGN KEY ("boss_monster_id") REFERENCES "public"."monster"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hunt" ADD CONSTRAINT "hunt_first_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("first_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hunt" ADD CONSTRAINT "hunt_last_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("last_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hunt_monster" ADD CONSTRAINT "hunt_monster_hunt_id_hunt_id_fk" FOREIGN KEY ("hunt_id") REFERENCES "public"."hunt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hunt_monster" ADD CONSTRAINT "hunt_monster_monster_id_monster_id_fk" FOREIGN KEY ("monster_id") REFERENCES "public"."monster"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monster" ADD CONSTRAINT "monster_first_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("first_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monster" ADD CONSTRAINT "monster_last_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("last_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monster_loot" ADD CONSTRAINT "monster_loot_monster_id_monster_id_fk" FOREIGN KEY ("monster_id") REFERENCES "public"."monster"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monster_resist" ADD CONSTRAINT "monster_resist_monster_id_monster_id_fk" FOREIGN KEY ("monster_id") REFERENCES "public"."monster"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "monster_name_idx" ON "monster" USING btree ("name");--> statement-breakpoint
CREATE INDEX "monster_loot_item_key_idx" ON "monster_loot" USING btree ("item_key");