import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateQuestionDto } from './dto/create-question.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';
import { QuestionsService } from './questions.service';

@ApiTags('questions')
@Controller('questions')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class QuestionsController {
  constructor(private readonly questions: QuestionsService) {}

  @Get()
  @Permissions('questions:read')
  @ApiOperation({ summary: 'Danh sách câu hỏi (?topicId=)' })
  findAll(@Query('topicId') topicId?: string) {
    return this.questions.findAll(topicId);
  }

  @Get('stats')
  @Permissions('questions:read')
  @ApiOperation({ summary: 'Thống kê tổng: usage + tỉ lệ đúng, theo độ khó' })
  stats() {
    return this.questions.statsSummary();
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
}
