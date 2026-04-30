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
import { CreateQuestionGroupDto } from './dto/create-question-group.dto';
import { CreateUserCustomExamDto } from './dto/create-user-custom-exam.dto';
import { PatchQuestionGroupDto } from './dto/patch-question-group.dto';
import { UpdateExamDto } from './dto/update-exam.dto';
import { UpdateExamSectionDto } from './dto/update-section.dto';
import { ReorderSectionsDto } from './dto/reorder-sections.dto';
import { ExamsService } from './exams.service';
import { ExamTopicStatsService } from './exam-topic-stats.service';

@ApiTags('exams')
@Controller('exams')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ExamsController {
  constructor(
    private readonly exams: ExamsService,
    private readonly examTopicStats: ExamTopicStatsService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'Danh sách đề (STUDENT: PUBLISHED + theo đơn vị; để trống đơn vị trên đề = mọi đơn vị). ' +
      '?followedOnly=true → chỉ đề liên quan tới topic user đang follow. ' +
      '?mixedOnly=true → chỉ đề tổng hợp (primary_topic_id IS NULL — Phase E).',
  })
  findAll(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: ExamStatus,
    @Query('type') type?: ExamType,
    @Query('followedOnly') followedOnly?: string,
    @Query('mixedOnly') mixedOnly?: string,
  ) {
    return this.exams.findAllForUser(user, status, type, {
      followedOnly: parseBoolFlag(followedOnly),
      mixedOnly: parseBoolFlag(mixedOnly),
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
      'Trả về danh sách topic xuất hiện trong đề kèm sharePct, kèm primaryTopicId hiện tại. Cache (exam_topic_stats) tự refresh nếu phát hiện stale.',
  })
  topicStats(@Param('id', ParseUUIDPipe) id: string) {
    return this.examTopicStats.getDistribution(id);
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

  @Post('sections/:sectionId/groups')
  @Permissions('exams:write')
  @ApiOperation({ summary: 'Tạo pool câu trong phần' })
  addGroup(@Param('sectionId', ParseUUIDPipe) sectionId: string, @Body() dto: CreateQuestionGroupDto) {
    return this.exams.addQuestionGroup(sectionId, dto);
  }

  @Post('groups/:groupId/members')
  @Permissions('exams:write')
  @ApiOperation({ summary: 'Thêm câu vào pool' })
  addMember(@Param('groupId', ParseUUIDPipe) groupId: string, @Body() body: { questionId: string }) {
    return this.exams.addGroupMember(groupId, body.questionId);
  }

  @Delete('groups/:groupId/members/:questionId')
  @Permissions('exams:write')
  @ApiOperation({ summary: 'Xóa câu khỏi pool' })
  removeMember(
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
  ) {
    return this.exams.removeGroupMember(groupId, questionId);
  }

  @Delete('groups/:groupId')
  @Permissions('exams:write')
  @ApiOperation({ summary: 'Xóa pool (và slot trỏ tới pool)' })
  removeQuestionGroup(@Param('groupId', ParseUUIDPipe) groupId: string) {
    return this.exams.removeQuestionGroup(groupId);
  }

  @Patch('groups/:groupId')
  @Permissions('exams:write')
  @ApiOperation({ summary: 'Cập nhật pool (pickCount, ...)' })
  patchQuestionGroup(@Param('groupId', ParseUUIDPipe) groupId: string, @Body() dto: PatchQuestionGroupDto) {
    return this.exams.patchQuestionGroup(groupId, dto);
  }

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
    @Body() body: { orderIndex?: number; points?: number; snapshot?: unknown },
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
