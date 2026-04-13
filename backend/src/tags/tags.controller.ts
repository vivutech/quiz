import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateTagDto } from './dto/create-tag.dto';
import { UpdateTagDto } from './dto/update-tag.dto';
import { TagsService } from './tags.service';

@ApiTags('tags')
@Controller('tags')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class TagsController {
  constructor(private readonly tags: TagsService) {}

  @Get()
  @Permissions('tags:read')
  @ApiOperation({ summary: 'Danh sách tag' })
  findAll() {
    return this.tags.findAll();
  }

  @Get(':id')
  @Permissions('tags:read')
  @ApiOperation({ summary: 'Chi tiết tag' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.tags.findOne(id);
  }

  @Post()
  @Permissions('tags:write')
  @ApiOperation({ summary: 'Tạo tag' })
  create(@Body() dto: CreateTagDto) {
    return this.tags.create(dto);
  }

  @Patch(':id')
  @Permissions('tags:write')
  @ApiOperation({ summary: 'Cập nhật tag' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTagDto) {
    return this.tags.update(id, dto);
  }

  @Delete(':id')
  @Permissions('tags:delete')
  @ApiOperation({ summary: 'Xóa tag' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.tags.remove(id);
  }
}
