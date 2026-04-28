-- Allow teachers/admins to take an exam attempt as a "preview" so they can
-- verify the exam they just authored without polluting student stats /
-- leaderboards. A preview attempt is excluded from leaderboard scoring,
-- per-exam stats, and the user's own results summary.

ALTER TABLE "exam_attempts"
  ADD COLUMN "is_preview" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "exam_attempts_is_preview_idx" ON "exam_attempts" ("is_preview");
