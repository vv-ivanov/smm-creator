ALTER TABLE "app"."posts" ADD COLUMN IF NOT EXISTS "media_prompt" text DEFAULT '' NOT NULL;
