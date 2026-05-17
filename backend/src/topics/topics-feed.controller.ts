import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { ExamsService } from '../exams/exams.service';
import { CompleteOnboardingDto } from './dto/complete-onboarding.dto';
import { ListTopicsQuery } from './dto/list-topics.query';
import { TopicsService } from './topics.service';

/**
 * TopicsFeedController — student-facing endpoints for the topic follow
 * system. Separate from the admin TopicsController (which is permission-
 * gated for CMS CRUD) so we keep clear boundaries:
 *
 *   /topics                         (admin CRUD, @Permissions guarded)
 *   /topics/feed                    (student list, requires JWT)
 *   /topics/feed/me/...             (student's own follows + onboarding)
 *   /topics/feed/by-slug/:slug      (student detail by slug)
 *   /topics/feed/:id/follow         (follow / unfollow)
 *
 * Putting the new routes under `/topics/feed` avoids collision with the
 * admin `/topics/:id` route (which would otherwise capture `feed` as `:id`
 * and 404 on UUID parsing).
 */
@ApiTags('topics-feed')
@Controller('topics/feed')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class TopicsFeedController {
  constructor(
    private readonly topics: TopicsService,
    /**
     * Phase C — TopicsFeedController orchestrate giữa TopicsService (resolve
     * slug) và ExamsService (truy vấn đề theo topic). Tách như vậy để
     * TopicsService không phải biết shape exam, và ExamsService không phải
     * biết về slug.
     */
    private readonly exams: ExamsService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'List topics for learners — filter by category/q/followedByMe, sort by popular/name/newest, paginated',
  })
  list(@CurrentUser('id') userId: string, @Query() query: ListTopicsQuery) {
    return this.topics.listForLearners(userId, query);
  }

  @Get('me/followed')
  @ApiOperation({ summary: 'Topics I currently follow' })
  myFollowed(@CurrentUser('id') userId: string) {
    return this.topics.listMyFollowed(userId);
  }

  @Get('me/onboarding-status')
  @ApiOperation({
    summary:
      'Whether the current user must go through topic onboarding (mustOnboard=true → redirect to /onboarding/topics)',
  })
  onboardingStatus(@CurrentUser('id') userId: string) {
    return this.topics.getOnboardingStatus(userId);
  }

  @Post('me/onboarding')
  @Roles('STUDENT')
  @ApiOperation({
    summary:
      'Complete topic onboarding — body { subjectIds: [≥3 UUIDs] }. Sets hasCompletedTopicOnboarding=true. Student-only.',
  })
  completeOnboarding(
    @CurrentUser('id') userId: string,
    @Body() dto: CompleteOnboardingDto,
  ) {
    return this.topics.completeOnboarding(userId, dto);
  }

  @Get('by-slug/:slug')
  @ApiOperation({ summary: 'Topic detail by slug (ACTIVE/HIDDEN; ARCHIVED → 404)' })
  bySlug(@CurrentUser('id') userId: string, @Param('slug') slug: string) {
    return this.topics.getBySlugForLearners(slug, userId);
  }

  /**
   * Phase C — Đề thi của một chủ đề.
   *
   * Query params:
   *   `as`        — `primary` (đề chính) | `related` (đề liên quan, có chip phân bổ)
   *                | `all` (cả hai, primary trước). Mặc định `all`.
   *   `page`      — số trang (1-based). Mặc định 1.
   *   `pageSize`  — số mục/trang (1..50). Mặc định 20.
   *
   * Response shape: `{ items, page, pageSize, total, totalPages }`. Items có
   * cùng cột với `/exams` (ExamCard reuse 100%) + thêm `topicShare` cho item
   * trong nhóm "related" để FE render chip "Tiếng Anh 60%".
   */
  @Get('by-slug/:slug/exams')
  @ApiOperation({
    summary:
      'Đề thi của topic — as=primary|related|all, paginated. Phase C của Đề thi ↔ Chủ đề.',
  })
  async examsBySlug(
    @CurrentUser() user: AuthUser,
    @Param('slug') slug: string,
    @Query('as') as?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    const resolved = parseAs(as);
    const topic = await this.topics.resolveLearnerTopicBySlug(slug);
    return this.exams.listForTopic({
      user,
      topicId: topic.id,
      as: resolved,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  /**
   * Phase C — Counter cho header trang topic detail.
   * Returns: `{ primaryCount, relatedCount, totalQuestions }`.
   * Áp cùng visibility filter với `/by-slug/:slug/exams` để con số khớp với
   * danh sách (vd: STUDENT chỉ thấy PUBLISHED, scope theo dept).
   */
  @Get('by-slug/:slug/stats')
  @ApiOperation({
    summary: 'Đếm đề chính / đề liên quan / tổng câu hỏi của topic (Phase C)',
  })
  async statsBySlug(
    @CurrentUser() user: AuthUser,
    @Param('slug') slug: string,
  ) {
    const topic = await this.topics.resolveLearnerTopicBySlug(slug);
    return this.exams.statsForTopic({ user, topicId: topic.id });
  }

  @Post(':id/follow')
  @Roles('STUDENT')
  @ApiOperation({ summary: 'Follow a topic (idempotent — re-follow is a no-op). Student-only.' })
  follow(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) topicId: string,
  ) {
    return this.topics.follow(userId, topicId);
  }

  @Delete(':id/follow')
  @Roles('STUDENT')
  @ApiOperation({ summary: 'Unfollow a topic (idempotent). Student-only.' })
  unfollow(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) topicId: string,
  ) {
    return this.topics.unfollow(userId, topicId);
  }
}

/**
 * Validate `?as=` query param. Default 'all' để giữ default behaviour
 * thân thiện cho client không truyền (vd: trang topic detail load tất cả).
 * Throw 400 nếu giá trị không hợp lệ — fail-fast hơn là silent fallback.
 */
function parseAs(value: string | undefined): 'primary' | 'related' | 'all' {
  if (value == null || value === '') return 'all';
  if (value === 'primary' || value === 'related' || value === 'all') {
    return value;
  }
  throw new BadRequestException(
    `Query "as" phải là primary | related | all (nhận: "${value}")`,
  );
}
