import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { NavMenusService, type ReorderItemDto, type UpsertItemDto } from './nav-menus.service';

@ApiTags('settings-nav-menus')
@Controller('settings/nav-menus')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class NavMenusController {
  constructor(private readonly service: NavMenusService) {}

  @Get()
  @Permissions('settings:read')
  @ApiOperation({ summary: 'Danh sách tất cả nav menus của tenant' })
  listMenus() {
    return this.service.listMenus();
  }

  @Get(':code')
  @Permissions('settings:read')
  @ApiOperation({ summary: 'Full tree của 1 menu theo code' })
  getMenuTree(@Param('code') code: string) {
    return this.service.getMenuTree(code, false);
  }

  @Patch(':code')
  @Permissions('settings:write')
  @ApiOperation({ summary: 'Cập nhật meta menu (label, isActive)' })
  updateMenu(
    @Param('code') code: string,
    @Body() body: { label?: string; isActive?: boolean },
  ) {
    return this.service.updateMenu(code, body);
  }

  @Post(':code/items')
  @Permissions('settings:write')
  @ApiOperation({ summary: 'Thêm hoặc update 1 item (upsert by id)' })
  upsertItem(@Param('code') code: string, @Body() body: UpsertItemDto) {
    return this.service.upsertItem(code, body);
  }

  @Delete(':code/items/:itemId')
  @Permissions('settings:write')
  @ApiOperation({ summary: 'Xoá item (+ children cascade)' })
  deleteItem(@Param('code') code: string, @Param('itemId') itemId: string) {
    return this.service.deleteItem(code, itemId);
  }

  @Post(':code/items/reorder')
  @Permissions('settings:write')
  @ApiOperation({ summary: 'Reorder items — batch update parentId + orderIndex' })
  reorder(@Param('code') code: string, @Body() body: ReorderItemDto[]) {
    return this.service.reorder(code, body);
  }
}
