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
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ChapterStatus } from '@prisma/client';
import { Permissions } from '../common/decorators/permissions.decorator';
import { SubjectPermission } from '../common/decorators/subject-permission.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ChaptersService } from './chapters.service';
import { CreateChapterDto } from './dto/create-chapter.dto';
import { UpdateChapterDto } from './dto/update-chapter.dto';

@ApiTags('chapters')
@ApiBearerAuth()
@Controller('chapters')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ChaptersController {
  constructor(private readonly chapters: ChaptersService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo Chapter mới trong 1 Subject' })
  @Permissions('topics:write')
  @SubjectPermission('write', 'body.subjectId')
  create(@Body() dto: CreateChapterDto) {
    return this.chapters.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List chapters của 1 Subject' })
  @ApiQuery({ name: 'subjectId', required: true, type: String, format: 'uuid' })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['ACTIVE', 'HIDDEN', 'ARCHIVED', 'ALL'],
    description: 'Default: ACTIVE',
  })
  @Permissions('topics:read')
  list(
    @Query('subjectId', new ParseUUIDPipe()) subjectId: string,
    @Query('status') status?: ChapterStatus | 'ALL',
  ) {
    return this.chapters.list({ subjectId, status });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Lấy chi tiết 1 chapter' })
  @Permissions('topics:read')
  getById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.chapters.getById(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Sửa chapter (name, description, orderIndex, status)' })
  @Permissions('topics:write')
  @SubjectPermission('write', 'params.id', 'chapter')
  update(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateChapterDto) {
    return this.chapters.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Xoá chapter — RESTRICT nếu còn questions, hoặc là default chapter',
  })
  @Permissions('topics:write')
  @SubjectPermission('write', 'params.id', 'chapter')
  remove(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.chapters.remove(id);
  }
}
