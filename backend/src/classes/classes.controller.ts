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
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { ClassesService } from './classes.service';
import { CreateClassDto } from './dto/create-class.dto';
import { ManageClassMembersDto } from './dto/manage-members.dto';
import { UpdateClassDto } from './dto/update-class.dto';

/**
 * ClassesController — quản lớp (cohort) trong một Course.
 *
 * RBAC tái sử dụng permission `departments:*` (tương đương "khoá học") cho
 * đến khi chia tách quyền finer-grained.
 */
@ApiTags('classes')
@Controller('classes')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ClassesController {
  constructor(private readonly classes: ClassesService) {}

  @Get()
  @Permissions('departments:read')
  @ApiOperation({ summary: 'Danh sách lớp' })
  @ApiQuery({ name: 'courseId', required: false })
  findAll(@Query('courseId') courseId?: string) {
    return this.classes.findAll(courseId);
  }

  @Get(':id')
  @Permissions('departments:read')
  @ApiOperation({ summary: 'Chi tiết lớp + thành viên' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.classes.findOne(id);
  }

  @Post()
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Tạo lớp trong một khoá học' })
  create(@Body() dto: CreateClassDto) {
    return this.classes.create(dto);
  }

  @Patch(':id')
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Cập nhật lớp' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateClassDto) {
    return this.classes.update(id, dto);
  }

  @Delete(':id')
  @Permissions('departments:delete')
  @ApiOperation({ summary: 'Xóa lớp' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.classes.remove(id);
  }

  @Post(':id/members')
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Thêm thành viên vào lớp' })
  addMembers(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ManageClassMembersDto) {
    return this.classes.addMembers(id, dto.userIds);
  }

  @Delete(':id/members')
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Xóa thành viên khỏi lớp' })
  removeMembers(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ManageClassMembersDto) {
    return this.classes.removeMembers(id, dto.userIds);
  }

  @Get(':id/progress')
  @Permissions('departments:read')
  @ApiOperation({ summary: 'Tổng quan tiến độ học của lớp + per-student' })
  progress(@Param('id', ParseUUIDPipe) id: string) {
    return this.classes.getProgress(id);
  }

  @Get(':id/leaderboard')
  @Permissions('departments:read')
  @ApiOperation({ summary: 'Bảng xếp hạng theo điểm TB của lớp' })
  leaderboard(@Param('id', ParseUUIDPipe) id: string) {
    return this.classes.getLeaderboard(id);
  }
}
