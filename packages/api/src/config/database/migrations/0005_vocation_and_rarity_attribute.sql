CREATE TABLE "rarity_attribute" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "rarity_attribute_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"game_id" integer NOT NULL,
	"name" text NOT NULL,
	"per_level" double precision NOT NULL,
	"is_pct" boolean NOT NULL,
	"first_seen_snapshot_id" bigint NOT NULL,
	"last_seen_snapshot_id" bigint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rarity_attribute_game_id_key" UNIQUE("game_id")
);
--> statement-breakpoint
CREATE TABLE "vocation" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "vocation_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"vocation" "Vocation" NOT NULL,
	"hp_per_level" integer NOT NULL,
	"mana_per_level" integer NOT NULL,
	"first_seen_snapshot_id" bigint NOT NULL,
	"last_seen_snapshot_id" bigint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vocation_vocation_key" UNIQUE("vocation")
);
--> statement-breakpoint
ALTER TABLE "rarity_attribute" ADD CONSTRAINT "rarity_attribute_first_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("first_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rarity_attribute" ADD CONSTRAINT "rarity_attribute_last_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("last_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vocation" ADD CONSTRAINT "vocation_first_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("first_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vocation" ADD CONSTRAINT "vocation_last_seen_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("last_seen_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;