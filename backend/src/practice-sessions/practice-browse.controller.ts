/**
 * Practice Browse Controller — endpoints duyệt theo Danh mục / Môn.
 *
 * Path: `/practice/*` (tách khỏi `/practice/sessions/*` để URL khớp với cấu
 * trúc front-end mới: `/learn/practice/c/[slug]`, `/learn/practice/s/[slug]`).
 *
 * MVP Phase 1 (PC-3 + PC-4):
 *   GET /practice/categories          — list cho sidebar + hub
 *   GET /practice/categories/:slug    — detail cho /learn/practice/c/[slug]
 *
 * Phase 2 sẽ thêm:
 *   GET /practice/subjects/:slug      — detail cho /learn/practice/s/[slug]
 *   GET /practice/subjects/:slug/wrong-count
 */

import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { PracticeBrowseService } from './practice-browse.service';

@ApiTags('practice-browse')
@Controller('practice')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class PracticeBrowseController {
  constructor(private readonly browse: PracticeBrowseService) {}

  @Get('categories')
  @ApiOperation({
    summary:
      'List Danh mục cho Practice sidebar/hub. Trả kèm subjectCount, examCount ' +
      '(đã scope STUDENT visibility), followedSubjectCount của user hiện tại.',
  })
  listCategories(@CurrentUser() user: AuthUser) {
    return this.browse.listCategories(user);
  }

  @Get('categories/:slug')
  @ApiOperation({
    summary:
      'Detail Danh mục theo slug. Trả category meta + list subjects (kèm ' +
      'mastery, weakChapter, isFollowed, examCount). 404 nếu slug không tồn tại.',
  })
  getCategoryBySlug(@CurrentUser() user: AuthUser, @Param('slug') slug: string) {
    return this.browse.getCategoryBySlug(user, slug);
  }

  @Get('recommendations')
  @ApiOperation({
    summary:
      'Đề ôn luyện đề xuất với "lý do". Mix 3 strategy: WEAK_CHAPTER (sửa ' +
      'điểm yếu), UNTRIED (chưa thử), NEW (mới). ?limit=6 (1..12).',
  })
  recommendations(
    @CurrentUser() user: AuthUser,
    @Query('limit') limit?: string,
  ) {
    const n = limit ? Number(limit) : 6;
    return this.browse.getRecommendations(user, Number.isFinite(n) ? n : 6);
  }

  // ── Phase 2 ──────────────────────────────────────────────────────────────

  @Get('subjects/:slug')
  @ApiOperation({
    summary:
      'PC-P2-1 — Subject detail. Trả meta + chapters (kèm mastery per chapter ' +
      '+ questionCount) + PRACTICE exams primary là môn này + isFollowed + ' +
      'subject mastery + weakChapterCode. 404 nếu slug không tồn tại hoặc ' +
      'subject ARCHIVED/HIDDEN.',
  })
  getSubjectBySlug(@CurrentUser() user: AuthUser, @Param('slug') slug: string) {
    return this.browse.getSubjectBySlug(user, slug);
  }

  @Get('subjects/:slug/wrong-count')
  @ApiOperation({
    summary:
      'PC-P2-2 — Số câu user cần ôn lại trong môn này (SM-2: masteryLevel<3, ' +
      'dueAt≤now). Dùng cho tab "Câu sai" trên subject detail page.',
  })
  getSubjectWrongCount(@CurrentUser() user: AuthUser, @Param('slug') slug: string) {
    return this.browse.getSubjectWrongCount(user, slug);
  }

  @Get('me/wrong-review/breakdown')
  @ApiOperation({
    summary:
      'PC-P2-4 — Tổng câu sai cần ôn của user + breakdown theo môn ' +
      '(descending). Dùng cho trang /learn/practice/wrong-review.',
  })
  getWrongReviewBreakdown(@CurrentUser() user: AuthUser) {
    return this.browse.getWrongReviewBreakdown(user);
  }
}
