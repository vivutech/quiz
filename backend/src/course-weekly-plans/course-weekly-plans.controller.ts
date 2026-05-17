import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CourseWeeklyPlansService } from './course-weekly-plans.service';
import { CreateWeeklyPlanDto } from './dto/create-weekly-plan.dto';
import { UpdateWeeklyPlanDto } from './dto/update-weekly-plan.dto';

@ApiTags('course-weekly-plans')
@Controller('courses/:courseId/weekly-plans')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class CourseWeeklyPlansController {
  constructor(private readonly service: CourseWeeklyPlansService) {}

  @Get()
  @Permissions('departments:read')
  @ApiOperation({ summary: 'Danh sách lộ trình theo tuần (kèm assignments)' })
  list(@Param('courseId', ParseUUIDPipe) courseId: string) {
    return this.service.list(courseId);
  }

  @Post()
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Tạo tuần mới' })
  create(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Body() dto: CreateWeeklyPlanDto,
  ) {
    return this.service.create(courseId, dto);
  }

  @Patch(':id')
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Cập nhật metadata tuần' })
  update(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWeeklyPlanDto,
  ) {
    return this.service.update(courseId, id, dto);
  }

  @Delete(':id')
  @Permissions('departments:write')
  @ApiOperation({ summary: 'Xoá tuần' })
  remove(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(courseId, id);
  }
}
