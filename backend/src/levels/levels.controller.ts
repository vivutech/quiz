import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateLevelDto } from './dto/create-level.dto';
import { UpdateLevelDto } from './dto/update-level.dto';
import { LevelsService } from './levels.service';

@ApiTags('levels')
@Controller('levels')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class LevelsController {
  constructor(private readonly levels: LevelsService) {}

  @Get()
  @Permissions('levels:read')
  @ApiOperation({ summary: 'Danh sách Level (sắp theo orderIndex)' })
  findAll() {
    return this.levels.findAll();
  }

  @Get(':id')
  @Permissions('levels:read')
  @ApiOperation({ summary: 'Chi tiết 1 Level' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.levels.findOne(id);
  }

  @Post()
  @Permissions('levels:write')
  @ApiOperation({ summary: 'Tạo Level mới' })
  create(@Body() dto: CreateLevelDto) {
    return this.levels.create(dto);
  }

  @Patch(':id')
  @Permissions('levels:write')
  @ApiOperation({ summary: 'Cập nhật Level' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLevelDto) {
    return this.levels.update(id, dto);
  }

  @Delete(':id')
  @Permissions('levels:delete')
  @ApiOperation({ summary: 'Xoá Level — chặn nếu còn câu hỏi/phần thi đang dùng' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.levels.remove(id);
  }
}
