import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateImportJobDto } from './dto/create-import-job.dto';
import { ImportJobsService } from './import-jobs.service';

@ApiTags('import-jobs')
@Controller('import-jobs')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ImportJobsController {
  constructor(private readonly jobs: ImportJobsService) {}

  @Post()
  @Permissions('importJobs:write')
  @ApiOperation({ summary: 'Tạo job import (worker xử lý sau)' })
  create(@CurrentUser('id') userId: string, @Body() dto: CreateImportJobDto) {
    return this.jobs.create(userId, dto.sourceFileUrl);
  }

  @Get()
  @Permissions('importJobs:read')
  @ApiOperation({ summary: 'Danh sách job import' })
  findAll() {
    return this.jobs.findAll();
  }

  @Post(':id/process')
  @Permissions('importJobs:write')
  @ApiOperation({ summary: 'Xử lý job: GET JSON từ sourceFileUrl và tạo câu hỏi' })
  process(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.jobs.processJob(id, user.id, user.role);
  }
}
