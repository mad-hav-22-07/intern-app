CREATE INDEX "forum_comments_author_idx" ON "forum_comments" USING btree ("author_id","created_at");--> statement-breakpoint
CREATE INDEX "forum_posts_author_idx" ON "forum_posts" USING btree ("author_id","created_at");--> statement-breakpoint
CREATE INDEX "forum_posts_accepted_idx" ON "forum_posts" USING btree ("accepted_comment_id");--> statement-breakpoint
CREATE INDEX "forum_reports_post_idx" ON "forum_reports" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "forum_reports_comment_idx" ON "forum_reports" USING btree ("comment_id");--> statement-breakpoint
CREATE INDEX "forum_votes_post_idx" ON "forum_votes" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "forum_votes_comment_idx" ON "forum_votes" USING btree ("comment_id");--> statement-breakpoint
CREATE INDEX "friendships_requester_idx" ON "friendships" USING btree ("requester_id");