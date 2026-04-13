import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { SystemLogsService } from './system-logs.service';

@ApiTags('system-logs')
@Controller('system-logs')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class SystemLogsController {
  constructor(private readonly logs: SystemLogsService) {}

  @Get()
  @Permissions('systemLogs:read')
  @ApiOperation({ summary: 'Nhật ký hệ thống (đăng nhập, …)' })
  findAll(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.logs.findAll(page ? parseInt(page, 10) : 1, limit ? parseInt(limit, 10) : 50);
  }
}
