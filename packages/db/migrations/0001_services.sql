ALTER TABLE app.posts ADD COLUMN media_url text, ADD COLUMN media_kind text;
--> statement-breakpoint
ALTER TABLE app.organization_settings ADD COLUMN checkout_id text, ADD COLUMN paid_until timestamptz;
--> statement-breakpoint
CREATE TABLE app.review_replies (
 organization_id text NOT NULL, channel_id uuid NOT NULL, review_id text NOT NULL,
 actor text NOT NULL, state text NOT NULL DEFAULT 'unknown', created_at timestamptz DEFAULT now(),
 PRIMARY KEY(organization_id,channel_id,review_id),
 FOREIGN KEY (organization_id,channel_id) REFERENCES app.channels(organization_id,id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE app.generated_files (
 organization_id text NOT NULL REFERENCES auth.organization(id) ON DELETE CASCADE,
 run_id uuid PRIMARY KEY REFERENCES app.ai_runs(id) ON DELETE CASCADE,
 mime text NOT NULL, content bytea NOT NULL
);
