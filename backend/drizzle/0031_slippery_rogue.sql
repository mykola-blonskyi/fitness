CREATE TABLE "scheduled_workout_skips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"training_program_id" uuid NOT NULL,
	"date" date NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scheduled_workout_skips_user_id_training_program_id_date_unique" UNIQUE("user_id","training_program_id","date")
);
--> statement-breakpoint
ALTER TABLE "scheduled_workout_skips" ADD CONSTRAINT "scheduled_workout_skips_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheduled_workout_skips" ADD CONSTRAINT "scheduled_workout_skips_training_program_id_training_programs_id_fk" FOREIGN KEY ("training_program_id") REFERENCES "public"."training_programs"("id") ON DELETE cascade ON UPDATE no action;