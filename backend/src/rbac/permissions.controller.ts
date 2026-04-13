import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';
import { PermissionsService } from './permissions.service';

@ApiTags('permissions')
@Controller('permissions')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class PermissionsController {
  constructor(private readonly perms: PermissionsService) {}

  @Get()
  @Permissions('rbac:read')
  @ApiOperation({ summary: 'Danh sách permission' })
  findAll() {
    return this.perms.findAll();
  }

  @Post()
  @Permissions('rbac:write')
  @ApiOperation({ summary: 'Tạo permission' })
  create(@Body() dto: CreatePermissionDto) {
    return this.perms.create(dto);
  }

  @Patch(':id')
  @Permissions('rbac:write')
  @ApiOperation({ summary: 'Cập nhật permission' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePermissionDto) {
    return this.perms.update(id, dto);
  }

  @Delete(':id')
  @Permissions('rbac:write')
  @ApiOperation({ summary: 'Xóa permission' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.perms.remove(id);
  }
}

