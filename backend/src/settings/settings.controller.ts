import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { SettingsService } from './settings.service';
import { UpsertCmsRolePermissionsDto } from './dto/upsert-cms-role-permissions.dto';

@ApiTags('settings')
@Controller('settings')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get('cms-role-permissions')
  @Permissions('rbac:read')
  @ApiOperation({ summary: 'Lấy cấu hình roles/permissions của CMS' })
  getCmsRolePermissions() {
    return this.settings.getCmsRolePermissions();
  }

  @Put('cms-role-permissions')
  @Permissions('rbac:write')
  @ApiOperation({ summary: 'Cập nhật cấu hình roles/permissions của CMS' })
  upsertCmsRolePermissions(@Body() dto: UpsertCmsRolePermissionsDto) {
    return this.settings.upsertCmsRolePermissions(dto);
  }
}

