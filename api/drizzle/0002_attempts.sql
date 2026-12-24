CREATE TABLE "attempts" (
	"user_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"kind" text NOT NULL,
	"paper_id" text NOT NULL,
	"title" text NOT NULL,
	"role" text NOT NULL,
	"minutes" integer NOT NULL,
	"score" integer NOT NULL,
	"total" integer NOT NULL,
	"duration_secs" integer NOT NULL,
	"items" jsonb NOT NULL,
	"finished_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attempts_user_id_id_pk" PRIMARY KEY("user_id","id"),
	CONSTRAINT "attempts_kind_ok" CHECK ("attempts"."kind" in ('mcq', 'coding'))
);
--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;