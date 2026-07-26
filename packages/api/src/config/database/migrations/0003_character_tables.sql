CREATE TABLE "character" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "character_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"game_id" text NOT NULL,
	"name" text NOT NULL,
	"vocation" "Vocation" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "character_game_id_key" UNIQUE("game_id")
);
--> statement-breakpoint
CREATE TABLE "character_snapshot" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "character_snapshot_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"character_id" bigint NOT NULL,
	"game_snapshot_id" bigint NOT NULL,
	"captured_at" timestamp with time zone NOT NULL,
	"level" integer NOT NULL,
	"build_hash" text NOT NULL,
	"skills" jsonb,
	"volatile" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "snapshot_stat" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "snapshot_stat_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"snapshot_id" bigint NOT NULL,
	"stat_key" text NOT NULL,
	"value" double precision NOT NULL,
	"source" text NOT NULL,
	CONSTRAINT "snapshot_stat_snapshot_key_source_key" UNIQUE("snapshot_id","stat_key","source")
);
--> statement-breakpoint
ALTER TABLE "character_snapshot" ADD CONSTRAINT "character_snapshot_character_id_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."character"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_snapshot" ADD CONSTRAINT "character_snapshot_game_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("game_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshot_stat" ADD CONSTRAINT "snapshot_stat_snapshot_id_character_snapshot_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."character_snapshot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "character_snapshot_character_captured_idx" ON "character_snapshot" USING btree ("character_id","captured_at");