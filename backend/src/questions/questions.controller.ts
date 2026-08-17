import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { QuestionOrigin } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { GovernanceService } from '../exams/governance.service';
import { BulkAssignLevelDto } from './dto/bulk-assign-level.dto';
import { CreateQuestionDto } from './dto/create-question.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';
import { QuestionsService } from './questions.service';

@ApiTags('questions')
@Controller('questions')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class QuestionsController {
  constructor(
    private readonly questions: QuestionsService,
    /** Phase 5 — vòng đời câu hỏi (DRAFT/IN_REVIEW/APPROVED/RETIRED). */
    private readonly governance: GovernanceService,
  ) {}

  @Get()
  @Permissions('questions:read')
  @ApiOperation({
    summary: 'Danh sách câu hỏi (?subjectId= hoặc ?topicId= legacy alias, ?origin=)',
    description:
      'Filter theo môn học. Hỗ trợ cả `subjectId` (chuẩn mới) và `topicId` (legacy — đồng nghĩa). ' +
      '`origin=AI_GENERATED` (Phase 5) cho tab "AI chờ duyệt" trong CMS.',
  })
  findAll(
    @Query('subjectId') subjectId?: string,
    @Query('topicId') topicIdLegacy?: string,
    @Query('origin') origin?: QuestionOrigin,
  ) {
    return this.questions.findAll(subjectId ?? topicIdLegacy, origin);
  }

  @Get('stats')
  @Permissions('questions:read')
  @ApiOperation({ summary: 'Thống kê tổng: usage + tỉ lệ đúng, theo độ khó' })
  stats() {
    return this.questions.statsSummary();
  }

  @Get('picker')
  @Permissions('questions:read')
  @ApiOperation({
    summary: 'Picker câu hỏi (paginated) — dùng cho exam-section editor',
    description:
      'Paginated, lightweight payload. Hỗ trợ cursor + filters + search. ' +
      'Caller có thể truyền `selectedIds` để resolve label cho các UUID đang chọn ' +
      'mà không cần load toàn bộ.',
  })
  pickerSearch(
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('categoryId') categoryId?: string,
    @Query('topicId') topicId?: string,
    @Query('type') type?: string,
    @Query('difficulty') difficulty?: string,
    @Query('levelId') levelId?: string,
    @Query('excludeIds') excludeIds?: string,
    @Query('selectedIds') selectedIds?: string,
  ) {
    const lim = limit ? Math.max(1, Math.min(100, Number(limit) || 30)) : 30;
    const splitCsv = (v?: string) =>
      v?.split(',').map((s) => s.trim()).filter(Boolean) ?? [];
    return this.questions.pickerSearch({
      cursor: cursor || null,
      limit: lim,
      search,
      categoryId,
      topicId,
      type,
      difficulty,
      levelId,
      excludeIds: splitCsv(excludeIds),
      selectedIds: splitCsv(selectedIds),
    });
  }

  @Get('duplicates')
  @Permissions('questions:read')
  @ApiOperation({ summary: 'Phát hiện câu hỏi trùng (id/fingerprint/fuzzy)' })
  findDuplicates(
    @Query('topicId') topicId?: string,
    @Query('mode') mode?: 'id' | 'fingerprint' | 'fuzzy' | 'all',
    @Query('threshold') threshold?: string,
    @Query('maxN') maxN?: string,
    @Query('maxPairs') maxPairs?: string,
  ) {
    const th = threshold != null ? Number(threshold) : undefined;
    const n = maxN != null ? Number(maxN) : undefined;
    const p = maxPairs != null ? Number(maxPairs) : undefined;
    return this.questions.findDuplicates({
      topicId: topicId || undefined,
      mode,
      threshold: Number.isFinite(th) ? th : undefined,
      maxN: Number.isFinite(n) ? n : undefined,
      maxPairs: Number.isFinite(p) ? p : undefined,
    });
  }

  @Get(':id')
  @Permissions('questions:read')
  @ApiOperation({ summary: 'Chi tiết câu hỏi' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.questions.findOne(id);
  }

  @Post()
  @Permissions('questions:write')
  @ApiOperation({ summary: 'Tạo câu hỏi' })
  create(@Body() dto: CreateQuestionDto) {
    return this.questions.create(dto);
  }

  @Patch(':id')
  @Permissions('questions:write')
  @ApiOperation({ summary: 'Cập nhật câu hỏi' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateQuestionDto) {
    return this.questions.update(id, dto);
  }

  @Delete(':id')
  @Permissions('questions:delete')
  @ApiOperation({ summary: 'Xóa câu hỏi' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.questions.remove(id);
  }

  // ── Phase 3 (taxonomy refactor) — Move câu hỏi giữa chapters ──────────────

  @Patch(':id/move-chapter')
  @Permissions('questions:write')
  @ApiOperation({
    summary: 'Di chuyển câu hỏi sang Chapter khác (có audit log)',
    description: 'Question.chapterId cập nhật + Question.topicId tự sync theo chapter.subjectId',
  })
  moveChapter(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: { chapterId: string },
    @CurrentUser('id') userId: string,
  ) {
    return this.questions.moveChapter(id, dto.chapterId, userId);
  }

  @Post('bulk-move')
  @Permissions('questions:write')
  @ApiOperation({
    summary: 'Di chuyển hàng loạt câu hỏi sang 1 Chapter — atomic',
  })
  bulkMove(
    @Body() dto: { questionIds: string[]; targetChapterId: string },
    @CurrentUser('id') userId: string,
  ) {
    return this.questions.bulkMoveChapter(dto.questionIds, dto.targetChapterId, userId);
  }

  @Post('bulk-level')
  @Permissions('questions:write')
  @ApiOperation({
    summary: 'Gán Level hàng loạt cho nhiều câu hỏi — atomic',
    description:
      'Dùng để phân loại nhanh kho câu hỏi theo Level. Gửi levelId = null để gỡ Level.',
  })
  bulkLevel(
    @Body() dto: BulkAssignLevelDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.questions.bulkAssignLevel(dto.questionIds, dto.levelId ?? null, userId);
  }

  // ── Phase 5 — Question lifecycle (governance) ──────────────────────────

  @Post(':id/submit-review')
  @Permissions('questions:write')
  @ApiOperation({ summary: 'Author submit câu hỏi để duyệt (DRAFT → IN_REVIEW)' })
  submitForReview(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.governance.submitQuestionForReview(id, userId);
  }

  @Post(':id/approve')
  @Permissions('questions:review')
  @ApiOperation({ summary: 'Reviewer duyệt câu (IN_REVIEW → APPROVED)' })
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.governance.approveQuestion(id, userId);
  }

  @Post(':id/reject')
  @Permissions('questions:review')
  @ApiOperation({ summary: 'Reviewer reject câu với comment (IN_REVIEW → DRAFT)' })
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @Body() body: { comment: string },
  ) {
    return this.governance.rejectQuestion(id, userId, body.comment);
  }

  @Post(':id/retire')
  @Permissions('questions:review')
  @ApiOperation({ summary: 'Retire câu hỏi đã APPROVED — ngừng dùng cho đề mới' })
  retire(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @Body() body: { comment?: string },
  ) {
    return this.governance.retireQuestion(id, userId, body.comment);
  }

  @Get('governance/awaiting-review')
  @Permissions('questions:review')
  @ApiOperation({ summary: 'Queue: câu hỏi chờ duyệt (IN_REVIEW)' })
  listAwaitingReview() {
    return this.governance.listQuestionsAwaitingReview();
  }

  // ── Phase 6 — Question usage tracking ──────────────────────────────────

  @Get(':id/usages')
  @Permissions('questions:read')
  @ApiOperation({
    summary:
      'Đề đang dùng câu này (direct + curated pool). Anti-cheat: admin xem mức độ tái sử dụng.',
  })
  usages(@Param('id', ParseUUIDPipe) id: string) {
    return this.questions.findUsages(id);
  }
}
