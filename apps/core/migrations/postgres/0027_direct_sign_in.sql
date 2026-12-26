CREATE TABLE "direct_sessions" (
	"session_id" text PRIMARY KEY NOT NULL,
	"client_id" text NOT NULL,
	"scopes" text NOT NULL,
	"opened_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "direct_sign_ins" (
	"id" text PRIMARY KEY NOT NULL,
	"client_id" text NOT NULL,
	"two_factor" text NOT NULL,
	"request" text NOT NULL,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "direct_sessions" ADD CONSTRAINT "direct_sessions_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "direct_sessions_client_idx" ON "direct_sessions" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "direct_sign_ins_expires_idx" ON "direct_sign_ins" USING btree ("expires_at");