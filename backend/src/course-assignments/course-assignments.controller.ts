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
import { CourseAssignmentType } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CourseAssignmentsService } from './course-assignments.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';

@ApiTags('course-assignments')
@Controller('courses/:courseId/assignments')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class CourseAssignmentsController {
  constructor(private readonly service: CourseAssignmentsService) {}

  @Get()
  @Permissions('departments:read')
  @ApiOperation({ summary: 'Danh sách đề được gán cho khoá' })
  @ApiQuery({ name: 'type', required: false, enum: CourseAssignmentType })
  @ApiQuery({ name: 'status', required: false, enum: ['upcoming', 'past', 'all'] })
  list(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Query('type') type?: CourseAssignmentType,
    @Query('status') status?: 'upcoming' | 'past' | 'all',
  ) {
    return this.service.list(courseId, { type, status });
  }

  @Get(':id')
  @Permissions('departments:read')
  @ApiOperation({ summary: 'Chi tiết assignment' })
  findOne(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(courseId, id);
  }

  @Post()
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Gán đề cho khoá (assignment / weekly / pool / mock)' })
  create(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateAssignmentDto,
  ) {
    return this.service.create(courseId, userId, dto);
  }

  @Patch(':id')
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Cập nhật assignment (không đổi examId/type)' })
  update(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAssignmentDto,
  ) {
    return this.service.update(courseId, id, dto);
  }

  @Delete(':id')
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Gỡ assignment khỏi khoá' })
  remove(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(courseId, id);
  }
}
