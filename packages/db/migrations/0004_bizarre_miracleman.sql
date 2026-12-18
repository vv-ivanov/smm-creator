CREATE TABLE IF NOT EXISTS "app"."post_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"post_id" uuid NOT NULL,
	"channel_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"scheduled_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"external_message_id" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"lease_owner" text,
	"lease_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'post_deliveries_organization_id_organization_id_fk') THEN
    ALTER TABLE "app"."post_deliveries" ADD CONSTRAINT "post_deliveries_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'post_deliveries_post_id_posts_id_fk') THEN
    ALTER TABLE "app"."post_deliveries" ADD CONSTRAINT "post_deliveries_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "app"."posts"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'post_deliveries_channel_id_channels_id_fk') THEN
    ALTER TABLE "app"."post_deliveries" ADD CONSTRAINT "post_deliveries_channel_id_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "app"."channels"("id") ON DELETE restrict ON UPDATE no action;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'post_deliveries_channel_same_tenant_fk') THEN
    ALTER TABLE "app"."post_deliveries" ADD CONSTRAINT "post_deliveries_channel_same_tenant_fk" FOREIGN KEY ("organization_id","channel_id") REFERENCES "app"."channels"("organization_id","id") ON DELETE restrict ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "post_deliveries_post_idx" ON "app"."post_deliveries" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "post_deliveries_org_status_idx" ON "app"."post_deliveries" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "post_deliveries_due_idx" ON "app"."post_deliveries" USING btree ("status","scheduled_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "post_deliveries_post_channel_unique" ON "app"."post_deliveries" USING btree ("post_id","channel_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "post_deliveries_external_message_unique" ON "app"."post_deliveries" USING btree ("organization_id","channel_id","external_message_id") WHERE "external_message_id" is not null;
