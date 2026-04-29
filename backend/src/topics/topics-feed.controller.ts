import {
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
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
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
  constructor(private readonly topics: TopicsService) {}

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
      'Complete topic onboarding — body { topicIds: [≥3 UUIDs] }. Sets hasCompletedTopicOnboarding=true. Student-only.',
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
