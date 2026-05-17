import { Body, Controller, Get, Param, Patch, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { SystemSettingsService } from './system-settings.service';

/**
 * SystemSettingsController — quản lý KV settings (general/branding/seo/maintenance).
 *
 * Permissions: `settings:read` cho GET, `settings:write` cho PATCH.
 */
@ApiTags('settings-system')
@Controller('settings/system')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class SystemSettingsController {
  constructor(private readonly service: SystemSettingsService) {}

  @Get()
  @Permissions('settings:read')
  @ApiOperation({ summary: 'Toàn bộ system settings, group theo category' })
  getAll() {
    return this.service.getAll();
  }

  @Get(':category')
  @Permissions('settings:read')
  @ApiOperation({ summary: 'Settings của 1 category (general | branding | seo | maintenance)' })
  getByCategory(@Param('category') category: string) {
    return this.service.findByCategory(category);
  }

  @Patch(':category')
  @Permissions('settings:write')
  @ApiOperation({ summary: 'Bulk upsert settings cho 1 category' })
  upsertCategory(
    @Param('category') category: string,
    @Body() body: Record<string, unknown>,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    const endpoint = `${req.method} ${req.path}`.slice(0, 500);
    return this.service.bulkUpsert(category, body ?? {}, user.id, endpoint);
  }
}
