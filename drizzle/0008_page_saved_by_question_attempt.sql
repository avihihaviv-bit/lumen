ALTER TABLE "notebook_pages" ADD COLUMN "saved_by" text;--> statement-breakpoint
ALTER TABLE "quiz_questions" ADD COLUMN "attempt_id" uuid;