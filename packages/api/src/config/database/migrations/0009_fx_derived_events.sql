CREATE TYPE "public"."MemberResolution" AS ENUM('cast_vote', 'heal_target', 'levelup');--> statement-breakpoint
CREATE TYPE "public"."SpellGroup" AS ENUM('attack', 'heal', 'support');--> statement-breakpoint
CREATE TYPE "public"."YieldKind" AS ENUM('xp', 'gold');--> statement-breakpoint
CREATE TABLE "attack_tick" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "attack_tick_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"wave_id" bigint NOT NULL,
	"character_id" bigint,
	"interval_ms" double precision NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "capture_member" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "capture_member_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"capture_id" bigint NOT NULL,
	"member_id" integer NOT NULL,
	"character_id" bigint NOT NULL,
	"resolved_by" "MemberResolution" NOT NULL,
	"vote_count" integer NOT NULL,
	CONSTRAINT "capture_member_capture_member_key" UNIQUE("capture_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "levelup_event" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "levelup_event_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"wave_id" bigint NOT NULL,
	"character_id" bigint,
	"level" integer,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "yield_event" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "yield_event_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"wave_id" bigint NOT NULL,
	"character_id" bigint,
	"kind" "YieldKind" NOT NULL,
	"amount" integer NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cast_event" ALTER COLUMN "group_name" SET DATA TYPE "public"."SpellGroup" USING "group_name"::"public"."SpellGroup";--> statement-breakpoint
ALTER TABLE "attack_tick" ADD CONSTRAINT "attack_tick_wave_id_wave_id_fk" FOREIGN KEY ("wave_id") REFERENCES "public"."wave"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attack_tick" ADD CONSTRAINT "attack_tick_character_id_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."character"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capture_member" ADD CONSTRAINT "capture_member_capture_id_capture_id_fk" FOREIGN KEY ("capture_id") REFERENCES "public"."capture"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capture_member" ADD CONSTRAINT "capture_member_character_id_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."character"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "levelup_event" ADD CONSTRAINT "levelup_event_wave_id_wave_id_fk" FOREIGN KEY ("wave_id") REFERENCES "public"."wave"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "levelup_event" ADD CONSTRAINT "levelup_event_character_id_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."character"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "yield_event" ADD CONSTRAINT "yield_event_wave_id_wave_id_fk" FOREIGN KEY ("wave_id") REFERENCES "public"."wave"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "yield_event" ADD CONSTRAINT "yield_event_character_id_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."character"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attack_tick_wave_idx" ON "attack_tick" USING btree ("wave_id");--> statement-breakpoint
CREATE INDEX "levelup_event_wave_idx" ON "levelup_event" USING btree ("wave_id");--> statement-breakpoint
CREATE INDEX "yield_event_wave_idx" ON "yield_event" USING btree ("wave_id");