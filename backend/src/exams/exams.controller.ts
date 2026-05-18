import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExamStatus, ExamType } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { AddExamQuestionDto } from './dto/add-exam-question.dto';
import { CreateExamDto } from './dto/create-exam.dto';
import { CreateExamSectionDto } from './dto/create-section.dto';
// Phase X — Pool group DTOs retired (no public endpoint).
import { CreateUserCustomExamDto } from './dto/create-user-custom-exam.dto';
import { UpdateExamDto } from './dto/update-exam.dto';
import { UpdateExamSectionDto } from './dto/update-section.dto';
import { ReorderSectionsDto } from './dto/reorder-sections.dto';
import { ExamsService } from './exams.service';
import { ExamSubjectStatsService } from './exam-topic-stats.service';
import { GovernanceService } from './governance.service';

@ApiTags('exams')
@Controller('exams')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ExamsController {
  constructor(
    private readonly exams: ExamsService,
    private readonly examSubjectStats: ExamSubjectStatsService,
    /**
     * Phase 5 — quy trình duyệt đề. Endpoint review/approve/reject ủy quyền
     * sang GovernanceService. Permission gating ở decorator của từng route.
     */
    private readonly governance: GovernanceService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'Danh sách đề (STUDENT: PUBLISHED + theo đơn vị; để trống đơn vị trên đề = mọi đơn vị). ' +
      '?followedOnly=true → chỉ đề liên quan tới topic user đang follow. ' +
      '?mixedOnly=true → chỉ đề tổng hợp (primary_topic_id IS NULL — Phase E). ' +
      '?subjectId=<uuid> → lọc đề có primarySubjectId chính xác = subjectId (PC-2). ' +
      '?categoryId=<uuid> → lọc đề có primarySubject thuộc category (PC-2). ' +
      'Lưu ý: subjectId/categoryId loại trừ với mixedOnly (mixedOnly yêu cầu primary NULL).',
  })
  findAll(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: ExamStatus,
    @Query('type') type?: ExamType,
    @Query('followedOnly') followedOnly?: string,
    @Query('mixedOnly') mixedOnly?: string,
    @Query('subjectId') subjectId?: string,
    @Query('categoryId') categoryId?: string,
  ) {
    return this.exams.findAllForUser(user, status, type, {
      followedOnly: parseBoolFlag(followedOnly),
      mixedOnly: parseBoolFlag(mixedOnly),
      subjectId: normalizeUuid(subjectId),
      categoryId: normalizeUuid(categoryId),
    });
  }

  @Get('bookmarks/me')
  @ApiOperation({ summary: 'Danh sách đề đã lưu của user hiện tại' })
  listBookmarks(@CurrentUser() user: AuthUser) {
    return this.exams.listBookmarks(user);
  }

  // ── Phase 3: User-created exams ─────────────────────────────────────────

  @Get('user-custom/mine')
  @ApiOperation({ summary: 'Đề tự tạo của tôi (USER_CUSTOM)' })
  listMyCustom(@CurrentUser('id') userId: string) {
    return this.exams.listMyCreatedExams(userId);
  }

  @Post('user-custom')
  @ApiOperation({
    summary: 'Tạo đề thi tự custom từ ngân hàng câu hỏi (auto PUBLISHED, type=USER_CUSTOM)',
  })
  createUserCustom(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateUserCustomExamDto,
  ) {
    return this.exams.createUserCustomExam({ ...dto, userId });
  }

  @Delete('user-custom/:id')
  @ApiOperation({ summary: 'Xoá đề tự tạo (chỉ creator)' })
  deleteUserCustom(
    @Param('id', ParseUUIDPipe) examId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.exams.deleteMyCustomExam(examId, userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết đề + phần + slot câu' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.exams.findOne(id, user);
  }

  @Get(':id/topic-stats')
  @ApiOperation({
    summary: 'Phân bổ chủ đề của đề (Phase B — admin widget + topic page)',
    description:
      'Trả về danh sách topic xuất hiện trong đề kèm sharePct, kèm primarySubjectId hiện tại. Cache (exam_topic_stats) tự refresh nếu phát hiện stale.',
  })
  subjectStats(@Param('id', ParseUUIDPipe) id: string) {
    return this.examSubjectStats.getDistribution(id);
  }

  @Post(':id/bookmark')
  @ApiOperation({ summary: 'Ghim/lưu đề để ôn tập sau (idempotent)' })
  bookmarkExam(
    @Param('id', ParseUUIDPipe) examId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.exams.bookmarkExam(userId, examId);
  }

  @Delete(':id/bookmark')
  @ApiOperation({ summary: 'Bỏ ghim đề (idempotent)' })
  unbookmarkExam(
    @Param('id', ParseUUIDPipe) examId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.exams.unbookmarkExam(userId, examId);
  }

  @Post()
  @Permissions('exams:write')
  @ApiOperation({ summary: 'Tạo đề (DRAFT)' })
  create(@Body() dto: CreateExamDto, @CurrentUser('id') userId: string) {
    return this.exams.create(dto, userId);
  }

  @Patch(':id')
  @Permissions('exams:write')
  @ApiOperation({ summary: 'Cập nhật đề' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateExamDto) {
    return this.exams.update(id, dto);
  }

  @Delete(':id')
  @Permissions('exams:delete')
  @ApiOperation({ summary: 'Xóa đề' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.exams.remove(id);
  }

  @Post(':id/publish')
  @Permissions('exams:publish')
  @ApiOperation({ summary: 'Xuất bản đề' })
  publish(@Param('id', ParseUUIDPipe) id: string) {
    return this.exams.publish(id);
  }

  @Get(':id/validate-publish')
  @Permissions('exams:write')
  @ApiOperation({
    summary:
      'Kiểm tra đề có publish được không (errors block, warnings là soft signal). Phase 6 — admin xem trước.',
  })
  validatePublish(@Param('id', ParseUUIDPipe) id: string) {
    return this.exams.validateForPublish(id);
  }

  // ── Phase 5 — Governance / quy trình duyệt đề ─────────────────────────

  @Post(':id/submit-review')
  @Permissions('exams:write')
  @ApiOperation({ summary: 'Author submit đề để duyệt (DRAFT/REJECTED → IN_REVIEW)' })
  submitExamReview(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.governance.submitExamForReview(id, userId);
  }

  @Post(':id/approve-review')
  @Permissions('exams:review')
  @ApiOperation({
    summary: 'Reviewer duyệt đề (IN_REVIEW → APPROVED). Cần quyền `exams:review`.',
  })
  approveExamReview(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.governance.approveExamReview(id, userId);
  }

  @Post(':id/reject-review')
  @Permissions('exams:review')
  @ApiOperation({
    summary: 'Reviewer reject đề với comment (IN_REVIEW → REJECTED)',
  })
  rejectExamReview(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @Body() body: { comment: string },
  ) {
    return this.governance.rejectExamReview(id, userId, body.comment);
  }

  @Get('governance/awaiting-review')
  @Permissions('exams:review')
  @ApiOperation({ summary: 'Queue: đề đang chờ duyệt (IN_REVIEW)' })
  listExamsAwaitingReview() {
    return this.governance.listExamsAwaitingReview();
  }

  @Post(':id/sections')
  @Permissions('exams:write')
  @ApiOperation({ summary: 'Thêm phần thi' })
  addSection(@Param('id', ParseUUIDPipe) examId: string, @Body() dto: CreateExamSectionDto) {
    return this.exams.addSection(examId, dto);
  }

  @Patch(':id/sections/reorder')
  @Permissions('exams:write')
  @ApiOperation({ summary: 'Sắp xếp lại thứ tự phần thi' })
  reorderSections(@Param('id', ParseUUIDPipe) examId: string, @Body() dto: ReorderSectionsDto) {
    return this.exams.reorderSections(examId, dto.sectionIds);
  }

  @Patch('sections/:sectionId')
  @Permissions('exams:write')
  @ApiOperation({ summary: 'Sửa phần thi' })
  updateSection(@Param('sectionId', ParseUUIDPipe) sectionId: string, @Body() dto: UpdateExamSectionDto) {
    return this.exams.updateSection(sectionId, dto);
  }

  @Delete('sections/:sectionId')
  @Permissions('exams:write')
  @ApiOperation({ summary: 'Xóa phần thi' })
  removeSection(@Param('sectionId', ParseUUIDPipe) sectionId: string) {
    return this.exams.removeSection(sectionId);
  }

  // Phase X — Pool group endpoints (sections/:id/groups, groups/*) đã xoá.
  // Mode RANDOM_CURATED thay thế hoàn toàn pool model: section editor mới
  // tự pick candidate qua questionIds[]; backend diff trong updateSection.

  @Post(':id/exam-questions')
  @Permissions('exams:write')
  @ApiOperation({ summary: 'Thêm slot câu (cố định hoặc pool)' })
  addExamQuestion(@Param('id', ParseUUIDPipe) examId: string, @Body() dto: AddExamQuestionDto) {
    return this.exams.addExamQuestion(examId, dto);
  }

  @Patch('exam-questions/:slotId')
  @Permissions('exams:write')
  @ApiOperation({ summary: 'Sửa slot câu trong đề' })
  patchExamQuestion(
    @Param('slotId', ParseUUIDPipe) slotId: string,
    @Body() body: { orderIndex?: number; points?: number },
  ) {
    return this.exams.updateExamQuestionSlot(slotId, body);
  }

  @Delete('exam-questions/:slotId')
  @Permissions('exams:write')
  @ApiOperation({ summary: 'Xóa slot câu' })
  deleteExamQuestion(@Param('slotId', ParseUUIDPipe) slotId: string) {
    return this.exams.removeExamQuestionSlot(slotId);
  }
}

/**
 * Coerce query-string boolean (`?flag=true`, `?flag=1`, missing) → boolean.
 * Common pattern across `?followedOnly`, `?mixedOnly`, etc. NestJS không có
 * ParseBoolPipe lý tưởng (nó ném 400 khi missing thay vì coerce false), nên
 * ta tự xử lý ở controller layer.
 */
function parseBoolFlag(value: string | undefined): boolean {
  return value === 'true' || value === '1';
}

/**
 * Validate + normalize UUID query param. Trả undefined nếu rỗng hoặc không
 * đúng format (tránh raise 500 từ Prisma khi DB cast UUID — UI có thể pass
 * chuỗi rỗng do bind URLSearchParams). Format chuẩn 36 ký tự với 4 dấu `-`.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function normalizeUuid(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed || !UUID_RE.test(trimmed)) return undefined;
  return trimmed.toLowerCase();
}
