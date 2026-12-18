ALTER TABLE app.organization_settings ADD COLUMN stripe_subscription_id text UNIQUE, ADD UNIQUE(checkout_id);
--> statement-breakpoint
CREATE TABLE app.stripe_events(event_id text PRIMARY KEY, processed_at timestamptz NOT NULL DEFAULT now());
