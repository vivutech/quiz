-- Backfill sectionId cho các EAQ thuộc section RANDOM_TOPIC.
-- Migration trước chỉ JOIN qua examQuestionId — fail với RANDOM_TOPIC vì
-- examQuestionId NULL. Map qua topic: section.randomTopicId = question.topicId.
--
-- Ổn định: nếu 1 exam có 2 section cùng topic, chọn section orderIndex nhỏ nhất.

UPDATE "exam_attempt_questions" eaq
SET "section_id" = sub.section_id
FROM (
  SELECT DISTINCT ON (eaq2.id)
    eaq2.id AS eaq_id,
    sec.id AS section_id
  FROM "exam_attempt_questions" eaq2
  JOIN "exam_attempts" att ON att.id = eaq2.attempt_id
  JOIN "questions" q ON q.id = eaq2.question_id
  JOIN "exam_sections" sec
    ON sec.exam_id = att.exam_id
   AND sec.mode = 'RANDOM_TOPIC'
   AND sec.random_topic_id = q.topic_id
  WHERE eaq2.section_id IS NULL
  ORDER BY eaq2.id, sec.order_index ASC
) sub
WHERE eaq.id = sub.eaq_id;

-- Backfill thêm cho RANDOM_CURATED: nếu legacy data có examQuestionId thì
-- migration trước đã fix. Trường hợp examQuestionId NULL của CURATED thì
-- map theo (section, questionId in pool):
UPDATE "exam_attempt_questions" eaq
SET "section_id" = sub.section_id
FROM (
  SELECT DISTINCT ON (eaq2.id)
    eaq2.id AS eaq_id,
    eq.section_id AS section_id
  FROM "exam_attempt_questions" eaq2
  JOIN "exam_attempts" att ON att.id = eaq2.attempt_id
  JOIN "exam_questions" eq
    ON eq.exam_id = att.exam_id
   AND eq.question_id = eaq2.question_id
  WHERE eaq2.section_id IS NULL
  ORDER BY eaq2.id, eq.order_index ASC
) sub
WHERE eaq.id = sub.eaq_id;
