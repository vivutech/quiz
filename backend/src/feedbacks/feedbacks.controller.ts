import {
  Body,
  Controller,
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
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateFeedbackDto } from './dto/create-feedback.dto';
import { ListFeedbackDto } from './dto/list-feedback.dto';
import { ReplyFeedbackDto } from './dto/reply-feedback.dto';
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
    return this.feedbacks.create(userId, {
      content: dto.content,
      type: dto.type,
      subject: dto.subject,
    });
  }

  @Get('me')
  @ApiOperation({ summary: 'Phản hồi của tôi' })
  findMine(@CurrentUser('id') userId: string) {
    return this.feedbacks.findMine(userId);
  }

  @Get()
  @Permissions('feedbacks:read')
  @ApiOperation({ summary: 'Danh sách phản hồi (CMS)' })
  findAll(@Query() query: ListFeedbackDto) {
    return this.feedbacks.findAll({
      status: query.status,
      type: query.type,
      q: query.q,
    });
  }

  @Patch(':id/reply')
  @Permissions('feedbacks:resolve')
  @ApiOperation({ summary: 'Trả lời phản hồi' })
  reply(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: ReplyFeedbackDto,
  ) {
    return this.feedbacks.reply(id, adminId, dto.reply);
  }

  @Patch(':id/resolve')
  @Permissions('feedbacks:resolve')
  @ApiOperation({ summary: 'Đánh dấu đã xử lý' })
  resolve(@Param('id', ParseUUIDPipe) id: string) {
    return this.feedbacks.resolve(id);
  }
}
