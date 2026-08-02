CREATE TABLE "filter_preset" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "filter_preset_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"key" text NOT NULL,
	"vocation" "Vocation",
	"name" text NOT NULL,
	"description" text NOT NULL,
	"objective" "PlannerObjective" NOT NULL,
	"emphasis" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "filter_preset_key_vocation_key" UNIQUE NULLS NOT DISTINCT("key","vocation")
);
