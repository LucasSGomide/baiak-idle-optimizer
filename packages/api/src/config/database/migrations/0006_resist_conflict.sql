CREATE TABLE "resist_conflict" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "resist_conflict_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"monster_id" bigint NOT NULL,
	"element" "Element" NOT NULL,
	"base_value" integer NOT NULL,
	CONSTRAINT "resist_conflict_monster_element_key" UNIQUE("monster_id","element")
);
--> statement-breakpoint
ALTER TABLE "resist_conflict" ADD CONSTRAINT "resist_conflict_monster_id_monster_id_fk" FOREIGN KEY ("monster_id") REFERENCES "public"."monster"("id") ON DELETE cascade ON UPDATE no action;