-- Serverless job mode (DEPLOY_TARGET=vercel): background jobs kept in Postgres instead of BullMQ/Redis.
CREATE TABLE "serverless_jobs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "queue" VARCHAR(64) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "job_key" VARCHAR(200) NOT NULL,
    "data" JSONB,
    "sealed_data" BYTEA,
    "status" VARCHAR(16) NOT NULL DEFAULT 'WAITING',
    "run_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts_made" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL,
    "backoff_type" VARCHAR(16) NOT NULL,
    "backoff_ms" INTEGER NOT NULL,
    "remove_on_complete" BOOLEAN NOT NULL DEFAULT false,
    "repeat_job_key" VARCHAR(100),
    "locked_until" TIMESTAMPTZ(6),
    "last_error" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(6),

    CONSTRAINT "serverless_jobs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "serverless_jobs_status_check" CHECK ("status" IN ('WAITING', 'ACTIVE', 'DONE', 'FAILED')),
    CONSTRAINT "serverless_jobs_attempts_check" CHECK ("max_attempts" >= 1 AND "attempts_made" >= 0)
);

CREATE TABLE "serverless_job_schedules" (
    "queue" VARCHAR(64) NOT NULL,
    "scheduler_id" VARCHAR(100) NOT NULL,
    "next_run_at" TIMESTAMPTZ(6) NOT NULL,
    "last_run_at" TIMESTAMPTZ(6),

    CONSTRAINT "serverless_job_schedules_pkey" PRIMARY KEY ("queue","scheduler_id")
);

CREATE UNIQUE INDEX "serverless_jobs_queue_job_key_key" ON "serverless_jobs"("queue", "job_key");
CREATE INDEX "serverless_jobs_status_run_at_idx" ON "serverless_jobs"("status", "run_at");
