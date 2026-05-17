import {
  Body,
  Controller,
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
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateTopicSessionDto } from './dto/create-topic-session.dto';
import { SubmitAnswerDto } from './dto/submit-answer.dto';
import { PracticeSessionsService } from './practice-sessions.service';

@ApiTags('practice-sessions')
@Controller('practice/sessions')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class PracticeSessionsController {
  constructor(private readonly practice: PracticeSessionsService) {}

  @Get('topics')
  @ApiOperation({
    summary: 'Danh sách category + topic dùng cho trang setup phiên ôn luyện',
  })
  listTopics() {
    return this.practice.listTopicsForLearner();
  }

  @Get('questions/browse')
  @ApiOperation({
    summary: 'Browse câu hỏi cho học viên (pick câu khi tạo đề tự custom — Phase 3)',
  })
  browseQuestions(
    @Query('topicIds') topicIdsRaw?: string,
    @Query('difficulty') difficulty?: 'EASY' | 'MEDIUM' | 'HARD',
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const topicIds = topicIdsRaw
      ? topicIdsRaw.split(',').map((s) => s.trim()).filter(Boolean)
      : undefined;
    return this.practice.browseQuestions({
      subjectIds: topicIds,
      difficulty,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('by-topic')
  @ApiOperation({
    summary: 'Tạo phiên ôn luyện theo chủ đề (mode=TOPIC, lộ trình dễ→khó)',
  })
  createByTopic(@CurrentUser('id') userId: string, @Body() dto: CreateTopicSessionDto) {
    return this.practice.createTopicSession(userId, dto);
  }

  @Get('topics/recommended')
  @ApiOperation({
    summary: 'Top topic gợi ý ôn tiếp — dựa lịch sử 30d (weak topic ưu tiên)',
  })
  recommendedTopics(
    @CurrentUser('id') userId: string,
    @Query('limit') limit?: string,
  ) {
    const n = limit ? Math.min(20, Math.max(1, Number(limit))) : 4;
    return this.practice.listRecommendedTopics(userId, n);
  }

  @Get('wrong-review/count')
  @ApiOperation({
    summary: 'Số câu cần ôn lại hôm nay (cho widget trang chủ + nút "Ôn câu sai")',
  })
  wrongReviewCount(@CurrentUser('id') userId: string) {
    return this.practice.wrongReviewCount(userId);
  }

  @Post('wrong-review')
  @ApiOperation({
    summary: 'Tạo phiên ôn câu sai (mode=WRONG_REVIEW) — pick từ SM-2 mastery',
  })
  createWrongReview(
    @CurrentUser('id') userId: string,
    @Body() dto: { totalQuestions?: number; revealAnswers?: boolean },
  ) {
    return this.practice.createWrongReviewSession(userId, dto ?? {});
  }

  @Get('mine')
  @ApiOperation({ summary: 'Lịch sử phiên ôn luyện của tôi' })
  listMine(
    @CurrentUser('id') userId: string,
    @Query('limit') limit?: string,
  ) {
    return this.practice.listMine(userId, limit ? Number(limit) : undefined);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết phiên (gồm câu hiện tại)' })
  getOne(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) sessionId: string,
  ) {
    return this.practice.getSession(userId, sessionId);
  }

  @Post(':id/answer')
  @ApiOperation({
    summary: 'Nộp đáp án 1 câu — trả về kết quả + giải thích (nếu reveal=true)',
  })
  submitAnswer(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) sessionId: string,
    @Body() dto: SubmitAnswerDto,
  ) {
    return this.practice.submitAnswer(userId, sessionId, dto);
  }

  @Post(':id/finish')
  @ApiOperation({ summary: 'Kết thúc phiên — trả về tổng kết + breakdown theo chủ đề' })
  finish(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) sessionId: string,
  ) {
    return this.practice.finishSession(userId, sessionId);
  }
}
