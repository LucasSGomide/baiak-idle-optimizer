CREATE TYPE "public"."SpellElement" AS ENUM('physical', 'energy', 'earth', 'fire', 'ice', 'holy', 'death', 'healing');--> statement-breakpoint
ALTER TABLE "spell" DROP CONSTRAINT "spell_game_key_key";--> statement-breakpoint
ALTER TABLE "spell" ALTER COLUMN "name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "spell" ALTER COLUMN "words" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "spell" ALTER COLUMN "vocs" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "spell" ALTER COLUMN "element" SET DATA TYPE "public"."SpellElement" USING "element"::text::"public"."SpellElement";--> statement-breakpoint
ALTER TABLE "spell" ALTER COLUMN "element" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "spell" ALTER COLUMN "level" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "spell" ALTER COLUMN "mana_cost" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "spell" ALTER COLUMN "cooldown_ms" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "spell" ALTER COLUMN "group_cooldown_ms" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "spell" ALTER COLUMN "group_name" SET DATA TYPE "public"."SpellGroup" USING "group_name"::"public"."SpellGroup";--> statement-breakpoint
ALTER TABLE "spell" ALTER COLUMN "group_name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "spell" DROP COLUMN "game_key";--> statement-breakpoint
ALTER TABLE "spell" ADD CONSTRAINT "spell_words_key" UNIQUE("words");