import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateFeedbackDto } from './dto/create-feedback.dto';
import { FeedbacksService } from './feedbacks.service';

@ApiTags('feedbacks')
@Controller('feedbacks')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class FeedbacksController {
  constructor(private readonly feedbacks: FeedbacksService) {}

  @Post()
  @ApiOperation({ summary: 'Gửi phản hồi' })
  create(@CurrentUser('id') userId: string, @Body() dto: CreateFeedbackDto) {
    return this.feedbacks.create(userId, dto.content);
  }

  @Get()
  @Permissions('feedbacks:read')
  @ApiOperation({ summary: 'Danh sách phản hồi' })
  findAll() {
    return this.feedbacks.findAll();
  }

  @Patch(':id/resolve')
  @Permissions('feedbacks:resolve')
  @ApiOperation({ summary: 'Đánh dấu đã xử lý' })
  resolve(@Param('id', ParseUUIDPipe) id: string) {
    return this.feedbacks.resolve(id);
  }
}
