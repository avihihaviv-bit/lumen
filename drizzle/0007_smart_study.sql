CREATE TABLE "concept_maps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"subject" text NOT NULL,
	"title" text NOT NULL,
	"nodes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"edges" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "study_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"subject" text NOT NULL,
	"method" text NOT NULL,
	"topic" text NOT NULL,
	"item_key" text NOT NULL,
	"correct" boolean NOT NULL,
	"score" real NOT NULL,
	"hints_used" integer DEFAULT 0 NOT NULL,
	"mistake" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "study_reviews" (
	"user_id" uuid NOT NULL,
	"item_key" text NOT NULL,
	"subject" text NOT NULL,
	"method" text NOT NULL,
	"topic" text NOT NULL,
	"label" text NOT NULL,
	"state" text DEFAULT 'new' NOT NULL,
	"interval_days" real DEFAULT 0 NOT NULL,
	"ease" real DEFAULT 2.5 NOT NULL,
	"reps" integer DEFAULT 0 NOT NULL,
	"lapses" integer DEFAULT 0 NOT NULL,
	"due_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_score" real,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "study_reviews_user_id_item_key_pk" PRIMARY KEY("user_id","item_key")
);
--> statement-breakpoint
ALTER TABLE "concept_maps" ADD CONSTRAINT "concept_maps_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_attempts" ADD CONSTRAINT "study_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_reviews" ADD CONSTRAINT "study_reviews_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "concept_maps_user_idx" ON "concept_maps" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "study_attempts_user_idx" ON "study_attempts" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "study_attempts_subject_idx" ON "study_attempts" USING btree ("user_id","subject");--> statement-breakpoint
CREATE INDEX "study_reviews_due_idx" ON "study_reviews" USING btree ("user_id","due_at");