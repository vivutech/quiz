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
import { ExamThemesService } from './exam-themes.service';
import { CreateExamThemeDto } from './dto/create-exam-theme.dto';
import { UpdateExamThemeDto } from './dto/update-exam-theme.dto';
import { ReorderExamThemesDto } from './dto/reorder-exam-themes.dto';

@ApiTags('exam-themes')
@Controller('exam-themes')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ExamThemesController {
  constructor(private readonly service: ExamThemesService) {}

  @Get()
  @Permissions('settings:read')
  @ApiOperation({ summary: 'Danh sách theme exam (sort theo sortOrder)' })
  findAll() {
    return this.service.findAll(false);
  }

  @Get(':id')
  @Permissions('settings:read')
  @ApiOperation({ summary: 'Chi tiết theme' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @Permissions('settings:write')
  @ApiOperation({ summary: 'Tạo theme custom' })
  create(@Body() dto: CreateExamThemeDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.service.create(dto, user.id, `${req.method} ${req.path}`);
  }

  @Patch(':id')
  @Permissions('settings:write')
  @ApiOperation({ summary: 'Cập nhật theme' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateExamThemeDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.update(id, dto, user.id, `${req.method} ${req.path}`);
  }

  @Delete(':id')
  @Permissions('settings:delete')
  @ApiOperation({ summary: 'Xoá theme custom (built-in không xoá được)' })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.remove(id, user.id, `${req.method} ${req.path}`);
  }

  @Post('reorder')
  @Permissions('settings:write')
  @ApiOperation({ summary: 'Sắp xếp lại theme theo danh sách id' })
  reorder(
    @Body() dto: ReorderExamThemesDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.service.reorder(dto.ids, user.id, `${req.method} ${req.path}`);
  }
}
