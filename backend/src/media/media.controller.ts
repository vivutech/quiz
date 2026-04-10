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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateMediaDto } from './dto/create-media.dto';
import { CreateFolderDto } from './dto/create-folder.dto';
import { UpdateFolderDto } from './dto/update-folder.dto';
import { MediaService } from './media.service';

@ApiTags('media')
@Controller('media')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Get('folders')
  @Roles('ADMIN', 'TEACHER')
  @ApiOperation({ summary: 'Danh sách thư mục media' })
  findFolders(@Query('parentId') parentId?: string, @Query('q') q?: string) {
    return this.media.findFolders(parentId, q);
  }

  @Post('folders')
  @Roles('ADMIN', 'TEACHER')
  @ApiOperation({ summary: 'Tạo thư mục media' })
  createFolder(@CurrentUser('id') userId: string, @Body() dto: CreateFolderDto) {
    return this.media.createFolder(userId, dto);
  }

  @Delete('folders/:id')
  @Roles('ADMIN', 'TEACHER')
  @ApiOperation({ summary: 'Xóa thư mục (phải rỗng)' })
  deleteFolder(@Param('id', ParseUUIDPipe) id: string) {
    return this.media.deleteFolder(id);
  }

  @Patch('folders/:id')
  @Roles('ADMIN', 'TEACHER')
  @ApiOperation({ summary: 'Rename folder' })
  renameFolder(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFolderDto) {
    return this.media.renameFolder(id, dto.name);
  }

  @Get()
  @Roles('ADMIN', 'TEACHER')
  @ApiOperation({ summary: 'Danh sách media (phân trang)' })
  findAll(
    @Query('folderId') folderId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('size') size?: string,
    @Query('sort') sort?: string,
  ) {
    const sortParam = sort === 'oldest' ? 'oldest' as const : 'newest' as const;
    return this.media.listMedia({ folderId, q, page: page ? parseInt(page, 10) : undefined, size: size ? parseInt(size, 10) : undefined, sort: sortParam });
  }

  @Post()
  @Roles('ADMIN', 'TEACHER')
  @ApiOperation({ summary: 'Đăng ký metadata file sau khi upload (presign flow)' })
  create(@CurrentUser('id') userId: string, @Body() dto: CreateMediaDto) {
    return this.media.createMedia(userId, dto);
  }

  @Delete(':id')
  @Roles('ADMIN', 'TEACHER')
  @ApiOperation({ summary: 'Xóa media và object trên storage' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.media.deleteMedia(id);
  }
}
