import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { StorageService } from '../storage/storage.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { SetPasswordDto } from './dto/set-password.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

@ApiTags('users')
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly storage: StorageService,
  ) {}

  @Get('me')
  @ApiOperation({ summary: 'Thông tin tài khoản hiện tại' })
  me(@CurrentUser('id') userId: string) {
    return this.users.findMe(userId);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Cập nhật hồ sơ cá nhân' })
  updateMe(@CurrentUser('id') userId: string, @Body() dto: UpdateMeDto) {
    return this.users.updateMe(userId, dto);
  }

  @Post('me/password')
  @ApiOperation({ summary: 'Đổi mật khẩu (yêu cầu mật khẩu hiện tại)' })
  changePassword(@CurrentUser('id') userId: string, @Body() dto: ChangePasswordDto) {
    return this.users.changePassword(userId, dto);
  }

  // ── Media upload endpoints ─────────────────────────────────────────────────

  /** Upload avatar trực tiếp qua backend → MinIO. Trả về { avatarUrl } và update DB. */
  @Post('me/avatar')
  @ApiOperation({ summary: 'Upload ảnh đại diện (multipart/form-data, field: file)' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  async uploadAvatar(
    @CurrentUser('id') userId: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    @UploadedFile() file: any,
  ) {
    if (!file) throw new BadRequestException('Không có file được gửi lên');
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype))
      throw new BadRequestException('Chỉ chấp nhận ảnh JPG, PNG, WebP, GIF');
    if (file.size > MAX_IMAGE_BYTES)
      throw new BadRequestException('Ảnh tối đa 5 MB');

    const ext = file.mimetype.split('/')[1] ?? 'jpg';
    const key = `avatars/${userId}.${ext}`;
    let avatarUrl: string;
    try {
      avatarUrl = await this.storage.uploadBuffer(key, file.buffer, file.mimetype);
    } catch (e) {
      throw new HttpException(
        'Dịch vụ lưu trữ file chưa sẵn sàng — vui lòng kiểm tra cấu hình MinIO/S3',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    const updated = await this.users.updateMe(userId, { avatarUrl } as UpdateMeDto);
    return { avatarUrl, user: updated };
  }

  /** Upload ảnh bìa trực tiếp qua backend → MinIO. Trả về { coverUrl } và update DB. */
  @Post('me/cover')
  @ApiOperation({ summary: 'Upload ảnh bìa (multipart/form-data, field: file)' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  async uploadCover(
    @CurrentUser('id') userId: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    @UploadedFile() file: any,
  ) {
    if (!file) throw new BadRequestException('Không có file được gửi lên');
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype))
      throw new BadRequestException('Chỉ chấp nhận ảnh JPG, PNG, WebP, GIF');
    if (file.size > MAX_IMAGE_BYTES)
      throw new BadRequestException('Ảnh tối đa 5 MB');

    const ext = file.mimetype.split('/')[1] ?? 'jpg';
    const key = `covers/${userId}.${ext}`;
    let coverUrl: string;
    try {
      coverUrl = await this.storage.uploadBuffer(key, file.buffer, file.mimetype);
    } catch (e) {
      throw new HttpException(
        'Dịch vụ lưu trữ file chưa sẵn sàng — vui lòng kiểm tra cấu hình MinIO/S3',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    const updated = await this.users.updateMe(userId, { coverUrl } as UpdateMeDto);
    return { coverUrl, user: updated };
  }

  @Get('me/avatar-presign')
  @ApiOperation({ summary: 'Presigned PUT URL cho avatar (upload trực tiếp từ browser)' })
  avatarPresign(
    @CurrentUser('id') userId: string,
    @Query('contentType') contentType = 'image/jpeg',
  ) {
    return this.storage.getPresignedPutUrl(`avatars/${userId}`, contentType, 900);
  }

  // ── M2-5: Student-facing aggregation (course/class/feed/assignments) ──

  @Get('me/courses')
  @ApiOperation({ summary: 'Danh sách khoá học HV đang theo' })
  myCourses(@CurrentUser('id') userId: string) {
    return this.users.listMyCourses(userId);
  }

  @Get('me/classes')
  @ApiOperation({ summary: 'Danh sách lớp của HV (array để mở rộng tương lai)' })
  myClasses(@CurrentUser('id') userId: string) {
    return this.users.listMyClasses(userId);
  }

  @Get('me/class-feed')
  @ApiOperation({
    summary:
      'Hero data: tuần hiện tại + 3 assignments sắp đến hạn + 1 mock sắp diễn ra',
  })
  myClassFeed(@CurrentUser('id') userId: string) {
    return this.users.getMyClassFeed(userId);
  }

  @Get('me/assignments')
  @ApiOperation({
    summary: 'Bài giao của HV với computed status (upcoming/overdue/done)',
  })
  myAssignments(
    @CurrentUser('id') userId: string,
    @Query('status') status?: 'upcoming' | 'overdue' | 'done',
  ) {
    return this.users.listMyAssignments(userId, status);
  }

  // ── Admin endpoints ────────────────────────────────────────────────────────

  @Get()
  @Permissions('users:read')
  @ApiOperation({ summary: 'Danh sách người dùng (filter search/role/courseId/limit)' })
  findAll(
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('courseId') courseId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.users.findAll({
      search,
      role,
      courseId,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get(':id')
  @Permissions('users:read')
  @ApiOperation({ summary: 'Chi tiết người dùng' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.findOne(id);
  }

  @Post()
  @Permissions('users:write')
  @ApiOperation({ summary: 'Tạo người dùng' })
  create(@Body() dto: CreateUserDto) {
    return this.users.create(dto);
  }

  @Patch(':id')
  @Permissions('users:write')
  @ApiOperation({ summary: 'Cập nhật người dùng' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto) {
    return this.users.update(id, dto);
  }

  @Delete(':id')
  @Permissions('users:write')
  @ApiOperation({ summary: 'Xóa người dùng' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.remove(id);
  }

  @Post(':id/password')
  @Permissions('users:write')
  @ApiOperation({ summary: 'Reset mật khẩu người dùng' })
  setPassword(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetPasswordDto) {
    return this.users.setPassword(id, dto.password);
  }
}
