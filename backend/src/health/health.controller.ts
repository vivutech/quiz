import { Controller, Get, NotFoundException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness — chỉ xác nhận API đã lắng nghe (Docker healthcheck)' })
  live() {
    return { ok: true };
  }

  @Get()
  @ApiOperation({ summary: 'Kiểm tra DB + Redis' })
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    let redisStatus: string | null = 'skipped';
    try {
      redisStatus = (await this.redis.ping()) ?? 'skipped';
    } catch {
      redisStatus = 'error';
    }
    return {
      ok: true,
      database: 'up',
      redis: redisStatus,
    };
  }

  @Get('auth-db')
  @ApiOperation({
    summary:
      'Chẩn đoán đăng nhập (dev): host DB, số user, email mẫu — gọi khi POST /auth/login trả 401',
  })
  async authDb() {
    // vbsec H2: FAIL-CLOSED — chỉ bật khi opt-in tường minh bằng env, KHÔNG
    // dựa vào NODE_ENV (tránh fail-open nếu deploy quên set NODE_ENV=production).
    const allowDiag =
      process.env.EXPOSE_AUTH_DB_HEALTH === '1' ||
      process.env.AUTH_DIAGNOSTICS === '1';
    if (!allowDiag) {
      throw new NotFoundException();
    }
    const url = process.env.DATABASE_URL || '';
    let databaseHost = 'unknown';
    let databaseName = '';
    try {
      const u = new URL(url.replace(/^postgresql:/i, 'http:'));
      databaseHost = u.hostname;
      databaseName = u.pathname.replace(/^\//, '').split('?')[0] || '';
    } catch {
      databaseHost = 'parse_error';
    }
    const userCount = await this.prisma.user.count();
    const sampleUsers = await this.prisma.user.findMany({
      take: 8,
      orderBy: { email: 'asc' },
      select: { email: true, status: true, role: true },
    });
    const seedHint =
      userCount === 0
        ? 'Không có user — chạy: cd backend && npm run prisma:setup  HOẶC  docker compose run --rm seed'
        : 'Nếu vẫn 401: kiểm tra email/mật khẩu seed trong tài liệu nội bộ hoặc reset mật khẩu trong DB.';
    // vbsec H2: KHÔNG bao giờ trả mật khẩu trong response (kể cả diagnostics).
    return {
      databaseHost,
      databaseName: databaseName || '(default)',
      userCount,
      sampleUsers,
      hint: seedHint,
    };
  }
}
