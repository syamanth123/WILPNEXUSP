-- CreateIndex
CREATE INDEX "idx_doubts_status" ON "doubts"("status");

-- CreateIndex
CREATE INDEX "idx_doubts_topic" ON "doubts"("topic");

-- CreateIndex
CREATE INDEX "idx_doubts_category_status" ON "doubts"("category", "status");

-- CreateIndex
CREATE INDEX "idx_doubts_is_faq" ON "doubts"("is_faq") WHERE "is_faq" = true;

-- CreateIndex
CREATE INDEX "idx_doubts_created_at_desc" ON "doubts"("created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_doubts_author_email_created_at" ON "doubts"("author_email", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_doubts_subject_status_created" ON "doubts"("subject_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_doubts_subject_status" ON "doubts"("subject_id", "status");

-- CreateIndex
CREATE INDEX "idx_responses_doubt_uuid" ON "responses"("doubt_uuid");

-- CreateIndex
CREATE INDEX "idx_responses_is_faculty_verified" ON "responses"("is_faculty_verified") WHERE "is_faculty_verified" = true;

-- CreateIndex
CREATE INDEX "idx_responses_is_resolved" ON "responses"("is_resolved") WHERE "is_resolved" = true;

-- CreateIndex
CREATE INDEX "idx_responses_helpful_count_desc" ON "responses"("helpful_count" DESC);

-- CreateIndex
CREATE INDEX "idx_responses_created_at_desc" ON "responses"("created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_responses_responser_email_created" ON "responses"("responser_email", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_responses_doubt_verified_created" ON "responses"("doubt_uuid", "is_faculty_verified", "created_at" DESC);

-- CreateIndex (redundant with FK but explicit for queries)
CREATE INDEX "idx_doubts_author_email" ON "doubts"("author_email");

-- CreateIndex (redundant with FK but explicit for queries)
CREATE INDEX "idx_responses_responser_email" ON "responses"("responser_email");

-- CreateIndex (redundant with FK but explicit for queries)
CREATE INDEX "idx_doubts_subject_id" ON "doubts"("subject_id");

-- CreateIndex
CREATE INDEX "idx_subjects_is_active" ON "subjects"("is_active") WHERE "is_active" = true;

-- CreateIndex
CREATE INDEX "idx_doubts_subject_is_faq" ON "doubts"("subject_id", "is_faq") WHERE "is_faq" = true;

-- CreateIndex
CREATE INDEX "idx_doubts_collaborative_answer" ON "doubts"("subject_id", "created_at" DESC) WHERE "collaborative_answer_content" IS NOT NULL;

-- CreateIndex
CREATE INDEX "idx_knowledge_base_parse_status" ON "knowledge_base"("parse_status") WHERE "parse_status" IN ('completed', 'cached');

-- CreateIndex
CREATE INDEX "idx_knowledge_base_file_type" ON "knowledge_base"("file_type");

-- CreateIndex
CREATE INDEX "idx_knowledge_base_created_at_desc" ON "knowledge_base"("created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_quiz_results_student_name" ON "quiz_results"("student_name");

-- CreateIndex
CREATE INDEX "idx_quiz_results_workspace" ON "quiz_results"("workspace");

-- CreateIndex
CREATE INDEX "idx_quiz_results_created_at" ON "quiz_results"("created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_faculty_activities_faculty_id_created" ON "faculty_activities"("faculty_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_notifications_user_id_is_read" ON "notifications"("user_id", "is_read");
