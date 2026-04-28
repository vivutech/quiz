-- CreateTable
CREATE TABLE "exam_bookmarks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_bookmarks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exam_bookmarks_user_id_exam_id_key" ON "exam_bookmarks"("user_id", "exam_id");

-- CreateIndex
CREATE INDEX "exam_bookmarks_user_id_idx" ON "exam_bookmarks"("user_id");

-- CreateIndex
CREATE INDEX "exam_bookmarks_exam_id_idx" ON "exam_bookmarks"("exam_id");

-- AddForeignKey
ALTER TABLE "exam_bookmarks" ADD CONSTRAINT "exam_bookmarks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_bookmarks" ADD CONSTRAINT "exam_bookmarks_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;
