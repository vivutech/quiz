/**
 * WIPE content data — production fresh start.
 *
 * KHÔNG ĐƯỢC chạy trên production có dữ liệu thật.
 * Script này chỉ dùng để chuẩn bị deploy lần đầu hoặc reset môi trường staging.
 *
 * GIỮ:
 *   - users + user_roles
 *   - departments
 *   - roles + permissions + role_permissions
 *   - app_settings
 *
 * WIPE (cascading order — tránh FK violation):
 *   1. attempt_details, exam_attempt_questions, submission_files, exam_attempts
 *   2. practice_session_questions, practice_sessions
 *   3. user_question_mastery, user_tag_mastery, daily_quests
 *   4. exam_topic_stats, exam_bookmarks, exam_departments
 *   5. exam_questions, exam_sections, contest_registrations, contests, exams
 *   6. question_tags, questions
 *   7. user_topic_follows, topics, categories, tags
 *   8. notifications, feedbacks, system_logs (audit history -> cleared)
 *   9. media (file refs), media_folders
 *
 * Cách chạy:
 *   CONFIRM_WIPE=YES_I_UNDERSTAND node scripts/wipe-content-data.cjs
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

if (process.env.CONFIRM_WIPE !== 'YES_I_UNDERSTAND') {
  console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.error('  WIPE script requires CONFIRM_WIPE=YES_I_UNDERSTAND');
  console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.error('Set the env var to acknowledge this is a destructive op:');
  console.error('  CONFIRM_WIPE=YES_I_UNDERSTAND node scripts/wipe-content-data.cjs');
  process.exit(1);
}

async function main() {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  Wiping content data...');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  const ops = [
    ['attempt_details', () => prisma.attemptDetail.deleteMany()],
    ['exam_attempt_questions', () => prisma.examAttemptQuestion.deleteMany()],
    ['submission_files', () => prisma.submissionFile.deleteMany()],
    ['exam_attempts', () => prisma.examAttempt.deleteMany()],

    ['practice_session_questions', () => prisma.practiceSessionQuestion.deleteMany()],
    ['practice_sessions', () => prisma.practiceSession.deleteMany()],

    ['user_question_mastery', () => prisma.userQuestionMastery.deleteMany()],
    ['user_tag_mastery', () => prisma.userTagMastery.deleteMany()],
    ['daily_quests', () => prisma.dailyQuest.deleteMany()],

    ['exam_topic_stats', () => prisma.examTopicStat.deleteMany()],
    ['exam_bookmarks', () => prisma.examBookmark.deleteMany()],
    ['exam_departments', () => prisma.examDepartment.deleteMany()],

    ['exam_questions', () => prisma.examQuestion.deleteMany()],
    ['exam_sections', () => prisma.examSection.deleteMany()],
    ['contest_registrations', () => prisma.contestRegistration.deleteMany()],
    ['contests', () => prisma.contest.deleteMany()],
    ['exams', () => prisma.exam.deleteMany()],

    ['question_tags', () => prisma.questionTag.deleteMany()],
    ['questions', () => prisma.question.deleteMany()],

    ['user_topic_follows', () => prisma.userTopicFollow.deleteMany()],
    ['topics', () => prisma.topic.deleteMany()],
    ['categories', () => prisma.category.deleteMany()],
    ['tags', () => prisma.tag.deleteMany()],

    ['notifications', () => prisma.notification.deleteMany()],
    ['feedbacks', () => prisma.feedback.deleteMany()],
    ['system_logs', () => prisma.systemLog.deleteMany()],

    ['media', () => prisma.media.deleteMany()],
    ['media_folders', () => prisma.mediaFolder.deleteMany()],
  ];

  for (const [name, op] of ops) {
    try {
      const r = await op();
      console.log(`  ${name.padEnd(35)} -${r.count}`);
    } catch (e) {
      console.error(`  ${name.padEnd(35)} FAIL: ${e.message}`);
      throw e;
    }
  }

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  Done. Final state:');
  const remaining = {
    users: await prisma.user.count(),
    roles: await prisma.role.count(),
    permissions: await prisma.permission.count(),
    departments: await prisma.department.count(),
    appSettings: await prisma.appSetting.count(),
    exams: await prisma.exam.count(),
    questions: await prisma.question.count(),
    topics: await prisma.topic.count(),
  };
  console.table(remaining);
}

main()
  .catch((e) => { console.error('FAILED:', e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
