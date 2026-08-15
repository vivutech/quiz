import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../common/decorators/current-user.decorator';
import { PlacementService } from './placement.service';

@ApiTags('placement')
@Controller('placement')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PlacementController {
  constructor(private readonly placement: PlacementService) {}

  @Get('status')
  @ApiOperation({
    summary: 'Trạng thái xếp Level của tôi trong khoá — hasLevel/currentLevel/đề Kiểm tra Level đang mở',
  })
  getStatus(@CurrentUser() user: AuthUser, @Query('courseId') courseId?: string) {
    return this.placement.getStatus(user, courseId);
  }
}
