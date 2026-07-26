CREATE TABLE "capture" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "capture_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"file_sha256" text NOT NULL,
	"file_path" text NOT NULL,
	"userscript_version" text,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"hunt_id" bigint,
	"game_snapshot_id" bigint NOT NULL,
	"start_snapshot_id" bigint,
	"end_snapshot_id" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "capture_file_sha256_key" UNIQUE("file_sha256")
);
--> statement-breakpoint
CREATE TABLE "cast_event" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "cast_event_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"wave_id" bigint NOT NULL,
	"character_id" bigint,
	"words" text NOT NULL,
	"cd_ms" integer,
	"gcd_ms" integer,
	"group_name" text,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "combat_event" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "combat_event_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"wave_id" bigint NOT NULL,
	"character_id" bigint,
	"kind" "CombatEventKind" NOT NULL,
	"foe_name" text,
	"monster_id" bigint,
	"element" "Element",
	"amount" integer,
	"hp" integer,
	"mana" integer,
	"crit" boolean DEFAULT false NOT NULL,
	"fatal" boolean DEFAULT false NOT NULL,
	"killed" boolean DEFAULT false NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wave" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "wave_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"capture_id" bigint NOT NULL,
	"cycle" integer NOT NULL,
	"wave_no" integer NOT NULL,
	"is_boss" boolean DEFAULT false NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "wave_capture_cycle_no_key" UNIQUE("capture_id","cycle","wave_no")
);
--> statement-breakpoint
ALTER TABLE "capture" ADD CONSTRAINT "capture_hunt_id_hunt_id_fk" FOREIGN KEY ("hunt_id") REFERENCES "public"."hunt"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capture" ADD CONSTRAINT "capture_game_snapshot_id_game_snapshot_id_fk" FOREIGN KEY ("game_snapshot_id") REFERENCES "public"."game_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capture" ADD CONSTRAINT "capture_start_snapshot_id_character_snapshot_id_fk" FOREIGN KEY ("start_snapshot_id") REFERENCES "public"."character_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capture" ADD CONSTRAINT "capture_end_snapshot_id_character_snapshot_id_fk" FOREIGN KEY ("end_snapshot_id") REFERENCES "public"."character_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cast_event" ADD CONSTRAINT "cast_event_wave_id_wave_id_fk" FOREIGN KEY ("wave_id") REFERENCES "public"."wave"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cast_event" ADD CONSTRAINT "cast_event_character_id_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."character"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "combat_event" ADD CONSTRAINT "combat_event_wave_id_wave_id_fk" FOREIGN KEY ("wave_id") REFERENCES "public"."wave"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "combat_event" ADD CONSTRAINT "combat_event_character_id_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."character"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "combat_event" ADD CONSTRAINT "combat_event_monster_id_monster_id_fk" FOREIGN KEY ("monster_id") REFERENCES "public"."monster"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wave" ADD CONSTRAINT "wave_capture_id_capture_id_fk" FOREIGN KEY ("capture_id") REFERENCES "public"."capture"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cast_event_wave_idx" ON "cast_event" USING btree ("wave_id");--> statement-breakpoint
CREATE INDEX "combat_event_wave_idx" ON "combat_event" USING btree ("wave_id");--> statement-breakpoint
CREATE INDEX "combat_event_wave_character_kind_idx" ON "combat_event" USING btree ("wave_id","character_id","kind");