import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { StorageService } from './storage.service';

@ApiTags('storage')
@Controller('storage')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Get('presign')
  @Roles('ADMIN', 'TEACHER', 'STUDENT')
  @ApiOperation({ summary: 'Presigned PUT lên MinIO/S3 (upload trực tiếp từ client)' })
  presign(
    @Query('key') key: string,
    @Query('contentType') contentType: string,
    @Query('expires') expires?: string,
  ) {
    const exp = expires ? parseInt(expires, 10) : 3600;
    return this.storage.getPresignedPutUrl(key, contentType || 'application/octet-stream', exp);
  }
}
