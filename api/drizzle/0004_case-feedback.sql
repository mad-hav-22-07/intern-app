ALTER TABLE "ai_usage" ADD COLUMN "checks" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD COLUMN "failed_checks" integer DEFAULT 0 NOT NULL;