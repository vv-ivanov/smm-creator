ALTER TABLE "app"."posts" ADD COLUMN IF NOT EXISTS "media_kinds" jsonb DEFAULT '["text"]'::jsonb NOT NULL;
--> statement-breakpoint
UPDATE "app"."posts"
SET "media_kinds" = CASE
  WHEN "media_kind" = 'image' THEN '["text","image"]'::jsonb
  WHEN "media_kind" = 'video' THEN '["text","video"]'::jsonb
  ELSE '["text"]'::jsonb
END
WHERE "media_kind" IS NOT NULL;
