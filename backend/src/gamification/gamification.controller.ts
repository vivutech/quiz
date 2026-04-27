import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { GamificationService } from './gamification.service';

@ApiTags('gamification')
@Controller('gamification')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class GamificationController {
  constructor(private readonly svc: GamificationService) {}

  @Get('me')
  @ApiOperation({ summary: 'XP / level / streak hiện tại của tôi' })
  myStats(@CurrentUser('id') userId: string) {
    return this.svc.getStats(userId);
  }
}
