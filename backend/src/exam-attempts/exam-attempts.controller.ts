import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { GradeAttemptDto } from './dto/grade-attempt.dto';
import { RegisterSubmissionDto } from './dto/register-submission.dto';
import { SaveAnswersDto } from './dto/save-answers.dto';
import { ExamAttemptsService } from './exam-attempts.service';

@ApiTags('exam-attempts')
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ExamAttemptsController {
  constructor(private readonly attempts: ExamAttemptsService) {}

  @Get('attempts/me')
  @ApiOperation({ summary: 'Lịch sử lượt thi của tôi' })
  listMine(@CurrentUser('id') userId: string) {
    return this.attempts.listMine(userId);
  }

  @Get('attempts/pending-grading')
  @Roles('ADMIN', 'TEACHER')
  @ApiOperation({ summary: 'Danh sách lượt chờ chấm tay' })
  listPendingGrading() {
    return this.attempts.listPendingGrading();
  }

  @Get('attempts/:id')
  @ApiOperation({ summary: 'Chi tiết lượt thi' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.attempts.findOne(id, user.id, user.role);
  }

  @Patch('attempts/:id/grade')
  @Roles('ADMIN', 'TEACHER')
  @ApiOperation({ summary: 'Chấm điểm các attempt_details + hoàn tất lượt (COMPLETED)' })
  grade(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GradeAttemptDto,
    @CurrentUser('id') graderId: string,
  ) {
    return this.attempts.gradeAttempt(id, dto.details, graderId);
  }

  @Post('exams/:examId/attempts/start')
  @Roles('STUDENT', 'ADMIN', 'TEACHER')
  @ApiOperation({ summary: 'Bắt đầu / tiếp tục lượt thi (materialize câu)' })
  start(@Param('examId', ParseUUIDPipe) examId: string, @CurrentUser('id') userId: string) {
    return this.attempts.start(examId, userId);
  }

  @Patch('attempts/:id/answers')
  @Roles('STUDENT', 'ADMIN', 'TEACHER')
  @ApiOperation({ summary: 'Autosave đáp án (merge answers_state)' })
  saveAnswers(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string, @Body() dto: SaveAnswersDto) {
    return this.attempts.saveAnswers(id, userId, dto.answersState);
  }

  @Post('attempts/:attemptId/submissions')
  @Roles('STUDENT', 'ADMIN', 'TEACHER')
  @ApiOperation({ summary: 'Đăng ký file nộp (sau khi upload qua presign MinIO/S3)' })
  registerSubmission(
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: RegisterSubmissionDto,
  ) {
    return this.attempts.registerSubmissionFile(attemptId, userId, dto);
  }

  @Post('attempts/:id/submit')
  @Roles('STUDENT', 'ADMIN', 'TEACHER')
  @ApiOperation({ summary: 'Nộp bài + chấm MC' })
  submit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.attempts.submit(id, userId);
  }

  @Get('exams/:examId/attempts')
  @Roles('ADMIN', 'TEACHER')
  @ApiOperation({ summary: 'Danh sách lượt thi theo đề (CMS)' })
  listByExam(@Param('examId', ParseUUIDPipe) examId: string) {
    return this.attempts.listByExam(examId);
  }
}
