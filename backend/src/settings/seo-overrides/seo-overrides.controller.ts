import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { SeoOverridesService } from './seo-overrides.service';
import { CreateSeoOverrideDto } from './dto/create-seo-override.dto';
import { UpdateSeoOverrideDto } from './dto/update-seo-override.dto';

@ApiTags('seo-overrides')
@Controller('seo-overrides')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class SeoOverridesController {
  constructor(private readonly service: SeoOverridesService) {}

  @Get()
  @Permissions('settings:read')
  @ApiOperation({ summary: 'Danh sách SEO override' })
  findAll() {
    return this.service.findAll();
  }

  @Get(':id')
  @Permissions('settings:read')
  @ApiOperation({ summary: 'Chi tiết SEO override' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @Permissions('settings:write')
  @ApiOperation({ summary: 'Tạo SEO override' })
  create(
    @Body() dto: CreateSeoOverrideDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.create(dto, user.id, `${req.method} ${req.path}`);
  }

  @Patch(':id')
  @Permissions('settings:write')
  @ApiOperation({ summary: 'Cập nhật SEO override' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSeoOverrideDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.update(id, dto, user.id, `${req.method} ${req.path}`);
  }

  @Delete(':id')
  @Permissions('settings:delete')
  @ApiOperation({ summary: 'Xoá SEO override' })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.remove(id, user.id, `${req.method} ${req.path}`);
  }
}
