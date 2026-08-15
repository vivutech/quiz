import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { LevelsService } from '../levels/levels.service';
import { AddCourseUsersDto } from './dto/add-users.dto';
import { AssignMemberLevelDto } from './dto/assign-member-level.dto';
import { CreateCourseDto } from './dto/create-course.dto';
import { SetCourseLevelBandsDto } from './dto/set-level-bands.dto';
import { UpdateCourseDto } from './dto/update-course.dto';
import { CoursesService } from './courses.service';

/**
 * CoursesController — đổi tên từ DepartmentsController.
 *
 * Permissions giữ nguyên prefix `departments:*` để tương thích RBAC dữ liệu cũ.
 */
@ApiTags('courses')
@Controller('courses')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class CoursesController {
  constructor(
    private readonly courses: CoursesService,
    /** Phase 2 — gán Level cho thành viên khoá học. */
    private readonly levels: LevelsService,
  ) {}

  @Get()
  @Permissions('departments:read')
  @ApiOperation({ summary: 'Danh sách khoá học' })
  findAll() {
    return this.courses.findAll();
  }

  @Get(':id')
  @Permissions('departments:read')
  @ApiOperation({ summary: 'Chi tiết khoá học' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.courses.findOne(id);
  }

  @Post()
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Tạo khoá học' })
  create(@Body() dto: CreateCourseDto) {
    return this.courses.create(dto);
  }

  @Patch(':id')
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Cập nhật khoá học' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCourseDto) {
    return this.courses.update(id, dto);
  }

  @Delete(':id')
  @Permissions('departments:delete')
  @ApiOperation({ summary: 'Xóa khoá học' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.courses.remove(id);
  }

  @Post(':id/users')
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Gán user vào khoá học (set users.course_id)' })
  addUsers(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddCourseUsersDto) {
    return this.courses.addUsers(id, dto.userIds);
  }

  @Delete(':id/users')
  @Permissions('departments:write')
  @ApiOperation({
    summary: 'Gỡ user khỏi khoá (cascade: clear classId + ClassMember nếu thuộc khoá này)',
  })
  removeUsers(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddCourseUsersDto) {
    return this.courses.removeUsers(id, dto.userIds);
  }

  // ── Phase 2 (Level axis) — gán Level cho 1 thành viên trong khoá ────────

  @Put(':id/members/:userId/level')
  @Permissions('departments:write')
  @ApiOperation({
    summary: 'Gán/đổi Level cho 1 học viên trong khoá — dùng để gate đề theo ExamLevelScope',
  })
  assignMemberLevel(
    @Param('id', ParseUUIDPipe) courseId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: AssignMemberLevelDto,
  ) {
    return this.levels.setUserCourseLevel(userId, courseId, dto.levelId);
  }

  // ── Phase 3 (Level axis) — thang điểm→Level + lịch sử lên/xuống ─────────

  @Get(':id/level-bands')
  @Permissions('departments:read')
  @ApiOperation({ summary: 'Thang điểm→Level của khoá (dùng cho đề Kiểm tra Level)' })
  getLevelBands(@Param('id', ParseUUIDPipe) courseId: string) {
    return this.levels.getCourseLevelBands(courseId);
  }

  @Put(':id/level-bands')
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Cấu hình lại toàn bộ thang điểm→Level của khoá' })
  setLevelBands(@Param('id', ParseUUIDPipe) courseId: string, @Body() dto: SetCourseLevelBandsDto) {
    return this.levels.setCourseLevelBands(courseId, dto.bands);
  }

  @Get(':id/level-history')
  @Permissions('departments:read')
  @ApiOperation({ summary: 'Lịch sử lên/xuống Level của học viên trong khoá (audit cho HR)' })
  getLevelHistory(@Param('id', ParseUUIDPipe) courseId: string) {
    return this.levels.getCourseLevelHistory(courseId);
  }
}
