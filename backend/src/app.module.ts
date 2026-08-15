import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { join } from 'path';
import { AuthModule } from './auth/auth.module';
import { CategoriesModule } from './categories/categories.module';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './prisma/prisma.module';
import { CommonServicesModule } from './common/services/common-services.module';
import { QuestionsModule } from './questions/questions.module';
import { QueueModule } from './queue/queue.module';
import { RealtimeModule } from './realtime/realtime.module';
import { RedisModule } from './redis/redis.module';
import { StorageModule } from './storage/storage.module';
import { TagsModule } from './tags/tags.module';
import { TopicsModule } from './topics/topics.module';
import { ChaptersModule } from './chapters/chapters.module';
import { LevelsModule } from './levels/levels.module';
import { LevelAssessmentModule } from './level-assessment/level-assessment.module';
import { PlacementModule } from './placement/placement.module';
import { ExamsModule } from './exams/exams.module';
import { ExamAttemptsModule } from './exam-attempts/exam-attempts.module';
import { ContestsModule } from './contests/contests.module';
import { FeedbacksModule } from './feedbacks/feedbacks.module';
import { UsersModule } from './users/users.module';
import { CoursesModule } from './courses/courses.module';
import { ClassesModule } from './classes/classes.module';
import { CourseAssignmentsModule } from './course-assignments/course-assignments.module';
import { CourseWeeklyPlansModule } from './course-weekly-plans/course-weekly-plans.module';
import { MeModule } from './me/me.module';
import { SystemLogsModule } from './system-logs/system-logs.module';
import { MediaModule } from './media/media.module';
import { SettingsModule } from './settings/settings.module';
import { RbacModule } from './rbac/rbac.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { LearningProfileModule } from './learning-profile/learning-profile.module';
import { NotificationsModule } from './notifications/notifications.module';
import { LeaderboardsModule } from './leaderboards/leaderboards.module';
import { PracticeSessionsModule } from './practice-sessions/practice-sessions.module';
import { MasteryModule } from './mastery/mastery.module';
import { GamificationModule } from './gamification/gamification.module';
import { DailyQuestsModule } from './daily-quests/daily-quests.module';
import { PredictionsModule } from './predictions/predictions.module';
import { QuickTestModule } from './quick-test/quick-test.module';
import { AiGradingModule } from './ai-grading/ai-grading.module';
import { AiAuthoringModule } from './ai-authoring/ai-authoring.module';
import { ReportsModule } from './reports/reports.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Không phụ thuộc process.cwd() (tránh load nhầm .env khi chạy từ thư mục khác).
      // Thứ tự: file sau ghi đè file trước trong merge dotenv của Nest — đặt repo root trước, backend sau.
      envFilePath: [
        join(__dirname, '..', '..', '.env'),
        join(__dirname, '..', '.env'),
      ],
    }),
    // vbsec H1: cấu hình throttler. KHÔNG bật guard toàn cục (tránh phá lớp học
    // chung IP NAT + guard global chạy trước JwtAuth nên không key theo user).
    // Chỉ áp @UseGuards(ThrottlerGuard) + @Throttle trên endpoint auth nhạy cảm.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    PrismaModule,
    CommonServicesModule,
    RedisModule,
    HealthModule,
    AuthModule,
    CategoriesModule,
    TopicsModule,
    ChaptersModule,
    LevelsModule,
    LevelAssessmentModule,
    TagsModule,
    QuestionsModule,
    DashboardModule,
    LearningProfileModule,
    ExamsModule,
    ExamAttemptsModule,
    PlacementModule,
    ContestsModule,
    FeedbacksModule,
    UsersModule,
    CoursesModule,
    ClassesModule,
    CourseAssignmentsModule,
    CourseWeeklyPlansModule,
    MeModule,
    SettingsModule,
    RbacModule,
    SystemLogsModule,
    StorageModule,
    MediaModule,
    RealtimeModule,
    QueueModule,
    NotificationsModule,
    LeaderboardsModule,
    PracticeSessionsModule,
    MasteryModule,
    GamificationModule,
    DailyQuestsModule,
    PredictionsModule,
    QuickTestModule,
    AiGradingModule,
    AiAuthoringModule,
    ReportsModule,
  ],
})
export class AppModule {}
