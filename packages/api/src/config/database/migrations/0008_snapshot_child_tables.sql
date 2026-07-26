CREATE TABLE "snapshot_equipment" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "snapshot_equipment_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"snapshot_id" bigint NOT NULL,
	"slot" "EquipSlot" NOT NULL,
	"item_id" bigint NOT NULL,
	"tier" "Tier" NOT NULL,
	CONSTRAINT "snapshot_equipment_snapshot_slot_key" UNIQUE("snapshot_id","slot")
);
--> statement-breakpoint
CREATE TABLE "snapshot_equipment_attr" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "snapshot_equipment_attr_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"snapshot_equipment_id" bigint NOT NULL,
	"rarity_attribute_id" bigint NOT NULL,
	"level" integer NOT NULL,
	CONSTRAINT "snapshot_equipment_attr_equipment_attribute_key" UNIQUE("snapshot_equipment_id","rarity_attribute_id")
);
--> statement-breakpoint
CREATE TABLE "snapshot_imbuement" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "snapshot_imbuement_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"snapshot_equipment_id" bigint NOT NULL,
	"imbuement_id" bigint NOT NULL,
	"tier" "ImbuementTier" NOT NULL,
	"ms_remaining" integer NOT NULL,
	CONSTRAINT "snapshot_imbuement_equipment_imbuement_key" UNIQUE("snapshot_equipment_id","imbuement_id")
);
--> statement-breakpoint
CREATE TABLE "snapshot_talent" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "snapshot_talent_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"snapshot_id" bigint NOT NULL,
	"node_id" bigint NOT NULL,
	"rank" integer NOT NULL,
	CONSTRAINT "snapshot_talent_snapshot_node_key" UNIQUE("snapshot_id","node_id")
);
--> statement-breakpoint
ALTER TABLE "snapshot_equipment" ADD CONSTRAINT "snapshot_equipment_snapshot_id_character_snapshot_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."character_snapshot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshot_equipment" ADD CONSTRAINT "snapshot_equipment_item_id_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."item"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshot_equipment_attr" ADD CONSTRAINT "snapshot_equipment_attr_snapshot_equipment_id_snapshot_equipment_id_fk" FOREIGN KEY ("snapshot_equipment_id") REFERENCES "public"."snapshot_equipment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshot_equipment_attr" ADD CONSTRAINT "snapshot_equipment_attr_rarity_attribute_id_rarity_attribute_id_fk" FOREIGN KEY ("rarity_attribute_id") REFERENCES "public"."rarity_attribute"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshot_imbuement" ADD CONSTRAINT "snapshot_imbuement_snapshot_equipment_id_snapshot_equipment_id_fk" FOREIGN KEY ("snapshot_equipment_id") REFERENCES "public"."snapshot_equipment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshot_imbuement" ADD CONSTRAINT "snapshot_imbuement_imbuement_id_imbuement_id_fk" FOREIGN KEY ("imbuement_id") REFERENCES "public"."imbuement"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshot_talent" ADD CONSTRAINT "snapshot_talent_snapshot_id_character_snapshot_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."character_snapshot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshot_talent" ADD CONSTRAINT "snapshot_talent_node_id_talent_node_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."talent_node"("id") ON DELETE no action ON UPDATE no action;