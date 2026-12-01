CREATE TABLE "ai_provider_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"op" text NOT NULL,
	"provider" text NOT NULL,
	"key_id" text NOT NULL,
	"model" text NOT NULL,
	"tier" text NOT NULL,
	"ok" boolean NOT NULL,
	"kind" text,
	"status" integer,
	"latency_ms" integer NOT NULL,
	"attempt" integer NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_router_settings" (
	"id" integer PRIMARY KEY NOT NULL,
	"order" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"disabled" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "ai_events_time_idx" ON "ai_provider_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "ai_events_key_idx" ON "ai_provider_events" USING btree ("key_id","created_at");