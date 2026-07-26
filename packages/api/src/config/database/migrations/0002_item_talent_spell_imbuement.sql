CREATE TABLE "imbuement" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "imbuement_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"game_key" text NOT NULL,
	"name" text NOT NULL,
	"category" text,
	"tier" "ImbuementTier" NOT NULL,
	"effect_key" text,
	"value" double precision,
	"gold_cost" integer,
	"duration_ms" integer,
	"first_seen_snapshot_id" bigint NOT NULL,
	"last_seen_snapshot_id" bigint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "imbuement_game_key_key" UNIQUE("game_key")
);
--> statement-breakpoint
CREATE TABLE "item" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "item_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"game_key" text NOT NULL,
	"abbr" text,
	"color" text,
	"value" integer,
	"gold_cost" integer,
	"slot" "EquipSlot",
	"tier" "Tier",
	"vocs" "Vocation"[],
	"level" integer,
	"atk" integer,
	"def" integer,
	"wt" text,
	"two_handed" boolean,
	"range" integer,
	"ammo_type" text,
	"quiver" boolean,
	"stackable" boolean,
	"charges" integer,
	"duration_sec" integer,
	"break_chance" double precision,
	"hit_chance" double precision,
	"max_hit_chance" double precision,
	"mana_shot" integer,
	"move_speed" integer,
	"reflect" double precision,
	"cleave" double precision,
	"chain" integer,
	"area" integer,
	"missile" integer,
	"hit_effect" integer,
	"wand_min" integer,
	"wand_max" integer,
	"perfect_shot_dmg" double precision,
	"perfect_shot_range" integer,
	"hp_regen" double precision,
	"mp_regen" double precision,
	"mana_shield" boolean,
	"m_shield_flat" double precision,
	"m_shield_pct" double precision,
	"elemental_bond" "Element",
	"imb_slots" integer,
	"imb_cats" text[],
	"absorb" jsonb,
	"skills" jsonb,
	"bonus" jsonb,
	"element" jsonb,
	"augments" jsonb,
	"first_seen_snapshot_id" bigint NOT NULL,
	"last_seen_snapshot_id" bigint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_game_key_key" UNIQUE("game_key")
);
--> statement-breakpoint
CREATE TABLE "item_attr" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "item_attr_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"item_id" bigint NOT NULL,
	"attr_key" text NOT NULL,
	"value" double precision NOT NULL,
	CONSTRAINT "item_attr_item_key_key" UNIQUE("item_id","attr_key")
);
--> statement-breakpoint
CREATE TABLE "spell" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "spell_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"game_key" text NOT NULL,
	"name" text,
	"words" text,
	"vocs" "Vocation"[],
	"element" "Element",
	"level" integer,
	"mana_cost" integer,
	"cooldown_ms" integer,
	"group_cooldown_ms" integer,
	"group_name" text,
	"first_seen_snapshot_id" bigint NOT NULL,
	"last_seen_snapshot_id" bigint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "spell_game_key_key" UNIQUE("game_key")
);
--> statement-breakpoint
CREATE TABLE "talent_node" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "talent_node_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"game_key" text NOT NULL,
	"vocation" "Vocation" NOT NULL,
	"name" text NOT NULL,
	"tier" integer NOT NULL,
	"col" integer NOT NULL,
	"kind" text NOT NULL,
	"cost" integer NOT NULL,
	"max_rank" integer NOT NULL,
	"requires" text[] DEFAULT '{}' NOT NULL,
	"description" text,
	"special" jsonb,
	"first_seen_snapshot_id" bigint NOT NULL,
	"last_seen_snapshot_id" bigint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "talent_node_game_key_key" UNIQUE("game_key")
);
--> statement-breakpoint
CREATE TABLE "talent_node_effect" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "talent_node_effect_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"node_id" bigint NOT NULL,
	"effect_key" text NOT NULL,
	"value" double precision NOT NULL,
	"is_per_rank" boolean DEFAULT true NOT NULL,
	CONSTRAINT "talent_node_effect_node_key_key" UNIQUE("node_id","effect_key")
);
--> statement-breakpoint
ALTER TABLE "imbuement" ADD CONSTRAINT "imbuement_first_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("first_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imbuement" ADD CONSTRAINT "imbuement_last_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("last_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item" ADD CONSTRAINT "item_first_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("first_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item" ADD CONSTRAINT "item_last_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("last_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_attr" ADD CONSTRAINT "item_attr_item_id_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spell" ADD CONSTRAINT "spell_first_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("first_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spell" ADD CONSTRAINT "spell_last_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("last_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "talent_node" ADD CONSTRAINT "talent_node_first_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("first_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "talent_node" ADD CONSTRAINT "talent_node_last_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("last_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "talent_node_effect" ADD CONSTRAINT "talent_node_effect_node_id_talent_node_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."talent_node"("id") ON DELETE cascade ON UPDATE no action;