import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateTopicDto } from './dto/create-topic.dto';
import { UpdateTopicDto } from './dto/update-topic.dto';
import { TopicsService } from './topics.service';

@ApiTags('topics')
@Controller('topics')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class TopicsController {
  constructor(private readonly topics: TopicsService) {}

  @Get()
  @Permissions('topics:read')
  @ApiOperation({ summary: 'Danh sách chủ đề (lọc ?categoryId=)' })
  findAll(@Query('categoryId') categoryId?: string) {
    return this.topics.findAll(categoryId);
  }

  @Get(':id')
  @Permissions('topics:read')
  @ApiOperation({ summary: 'Chi tiết chủ đề' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.topics.findOne(id);
  }

  @Post()
  @Permissions('topics:write')
  @ApiOperation({ summary: 'Tạo chủ đề' })
  create(@Body() dto: CreateTopicDto) {
    return this.topics.create(dto);
  }

  @Patch(':id')
  @Permissions('topics:write')
  @ApiOperation({ summary: 'Cập nhật chủ đề' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTopicDto) {
    return this.topics.update(id, dto);
  }

  @Delete(':id')
  @Permissions('topics:delete')
  @ApiOperation({ summary: 'Xóa chủ đề' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.topics.remove(id);
  }
}
