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
import { ContestStatus } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { ContestsService } from './contests.service';
import { CreateContestDto } from './dto/create-contest.dto';
import { UpdateContestDto } from './dto/update-contest.dto';
import {
  AddContestQuestionDto,
  BulkAddContestQuestionsDto,
  ReorderContestQuestionsDto,
  UpdateContestQuestionDto,
} from './dto/contest-question.dto';

@ApiTags('contests')
@Controller('contests')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ContestsController {
  constructor(private readonly contests: ContestsService) {}

  // ─── Learner ──────────────────────────────────────────
  // (đặt trước route :id để không bị nuốt bởi ParseUUIDPipe)

  @Get('available')
  @ApiOperation({
    summary: 'Cuộc thi khả dụng cho học viên (đang diễn ra + sắp mở)',
  })
  available(
    @CurrentUser() user: AuthUser,
    @Query('level') level?: string,
  ) {
    const lv = level ? Number(level) : undefined;
    return this.contests.listForLearner(user, {
      level: Number.isFinite(lv) ? lv : undefined,
    });
  }

  @Get('me/registered')
  @ApiOperation({ summary: 'Danh sách cuộc thi tôi đã ghi danh' })
  myRegistered(@CurrentUser() user: AuthUser) {
    return this.contests.listMyRegistered(user);
  }

  @Get(':id/learner-detail')
  @ApiOperation({ summary: 'Chi tiết cuộc thi cho học viên (PUBLISHED only)' })
  learnerDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contests.findByIdForLearner(id, user);
  }

  @Post(':id/attempts/start')
  @Permissions('attempts:start')
  @ApiOperation({ summary: 'Bắt đầu / tiếp tục lượt thi trong cuộc thi' })
  startAttempt(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contests.startAttempt(id, user);
  }

  // ─── Learner: ghi danh trước ───────────────────────────

  @Post(':id/register')
  @ApiOperation({ summary: 'Ghi danh trước cuộc thi' })
  register(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contests.register(id, user);
  }

  @Delete(':id/register')
  @ApiOperation({ summary: 'Huỷ ghi danh cuộc thi' })
  unregister(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contests.unregister(id, user);
  }

  @Get(':id/my-registration')
  @ApiOperation({ summary: 'Trạng thái ghi danh của chính tôi' })
  myRegistration(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contests.getMyRegistrationStatus(id, user);
  }

  @Get(':id/registrations')
  @ApiOperation({
    summary:
      'Danh sách người ghi danh (admin luôn xem được; học viên cần showRegistrants=true)',
  })
  listRegistrations(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Query('includeCancelled') includeCancelled?: string,
  ) {
    return this.contests.listRegistrations(id, user, {
      activeOnly: includeCancelled !== '1',
    });
  }

  // ─── Admin CRUD ───────────────────────────────────────

  @Get()
  @Permissions('contests:view')
  @ApiOperation({ summary: 'Danh sách cuộc thi (CMS)' })
  list(
    @Query('status') status?: ContestStatus,
    @Query('q') q?: string,
  ) {
    return this.contests.listForAdmin({ status, q });
  }

  @Get(':id')
  @Permissions('contests:view')
  @ApiOperation({ summary: 'Chi tiết cuộc thi' })
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.contests.findById(id);
  }

  @Post()
  @Permissions('contests:create')
  @ApiOperation({ summary: 'Tạo cuộc thi (DRAFT)' })
  create(@Body() dto: CreateContestDto, @CurrentUser('id') userId: string) {
    return this.contests.create(dto, userId);
  }

  @Patch(':id')
  @Permissions('contests:update')
  @ApiOperation({ summary: 'Cập nhật cuộc thi' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateContestDto) {
    return this.contests.update(id, dto);
  }

  @Delete(':id')
  @Permissions('contests:delete')
  @ApiOperation({ summary: 'Xoá cuộc thi' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.contests.remove(id);
  }

  @Post(':id/publish')
  @Permissions('contests:publish')
  @ApiOperation({ summary: 'Publish cuộc thi' })
  publish(@Param('id', ParseUUIDPipe) id: string) {
    return this.contests.publish(id);
  }

  @Post(':id/archive')
  @Permissions('contests:publish')
  @ApiOperation({ summary: 'Lưu trữ cuộc thi' })
  archive(@Param('id', ParseUUIDPipe) id: string) {
    return this.contests.archive(id);
  }

  // ─── Admin: quản lý câu hỏi trong cuộc thi ────────────

  @Get(':id/questions')
  @Permissions('contests:view')
  @ApiOperation({ summary: 'Danh sách câu hỏi trong cuộc thi' })
  listQuestions(@Param('id', ParseUUIDPipe) id: string) {
    return this.contests.listQuestions(id);
  }

  @Post(':id/questions')
  @Permissions('contests:update')
  @ApiOperation({ summary: 'Thêm 1 câu hỏi vào cuộc thi' })
  addQuestion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddContestQuestionDto,
  ) {
    return this.contests.addQuestions(id, [dto.questionId], dto.points);
  }

  @Post(':id/questions/bulk')
  @Permissions('contests:update')
  @ApiOperation({ summary: 'Thêm nhiều câu hỏi vào cuộc thi' })
  addQuestionsBulk(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BulkAddContestQuestionsDto,
  ) {
    return this.contests.addQuestions(id, dto.questionIds, dto.points);
  }

  @Patch(':id/questions/:slotId')
  @Permissions('contests:update')
  @ApiOperation({ summary: 'Cập nhật điểm của 1 câu trong cuộc thi' })
  updateQuestion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('slotId', ParseUUIDPipe) slotId: string,
    @Body() dto: UpdateContestQuestionDto,
  ) {
    return this.contests.updateQuestion(id, slotId, { points: dto.points });
  }

  @Delete(':id/questions/:slotId')
  @Permissions('contests:update')
  @ApiOperation({ summary: 'Gỡ 1 câu khỏi cuộc thi' })
  removeQuestion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('slotId', ParseUUIDPipe) slotId: string,
  ) {
    return this.contests.removeQuestion(id, slotId);
  }

  @Post(':id/questions/reorder')
  @Permissions('contests:update')
  @ApiOperation({ summary: 'Đổi thứ tự câu hỏi trong cuộc thi' })
  reorderQuestions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReorderContestQuestionsDto,
  ) {
    return this.contests.reorderQuestions(id, dto.slotIds);
  }
}
