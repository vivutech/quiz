import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ContestStatus } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Nhắc người đã ghi danh trước khi cuộc thi bắt đầu.
 *
 * Poll định kỳ (mỗi phút). Với mỗi cuộc thi sẽ bắt đầu trong khoảng cửa sổ
 * nhắc (mặc định 30 phút), tìm các đăng ký còn hiệu lực (cancelledAt=null,
 * notifiedStartAt=null) và phát `CONTEST_STARTING` rồi stamp notifiedStartAt
 * để tránh gửi trùng.
 *
 * Chạy in-process để tránh phụ thuộc @nestjs/schedule. Nếu chạy nhiều
 * instance backend, nên chuyển sang 1 worker riêng + lock hàng đợi.
 */
@Injectable()
export class ContestsRegistrationNotifier
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(ContestsRegistrationNotifier.name);
  private readonly pollMs = 60 * 1000;
  private readonly reminderWindowMs = 30 * 60 * 1000; // 30 phút trước khi bắt đầu
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit() {
    // Chạy 1 lần ngay khi khởi động (không block), rồi lặp mỗi phút.
    void this.tick();
    this.timer = setInterval(() => void this.tick(), this.pollMs);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async tick() {
    if (this.running) return; // tránh re-entrancy nếu 1 vòng chạy lâu
    this.running = true;
    try {
      const now = new Date();
      const windowEnd = new Date(now.getTime() + this.reminderWindowMs);

      const contests = await this.prisma.contest.findMany({
        where: {
          status: ContestStatus.PUBLISHED,
          startAt: { gte: now, lte: windowEnd },
        },
        select: { id: true, title: true, startAt: true },
      });
      if (contests.length === 0) return;

      for (const c of contests) {
        const regs = await this.prisma.contestRegistration.findMany({
          where: {
            contestId: c.id,
            cancelledAt: null,
            notifiedStartAt: null,
          },
          select: { id: true, userId: true },
        });
        if (regs.length === 0) continue;

        const userIds = regs.map((r) => r.userId);
        const minsLeft = Math.max(
          1,
          Math.round((c.startAt.getTime() - now.getTime()) / 60000),
        );
        await this.notifications.tryCreateMany(userIds, {
          type: 'CONTEST_STARTING',
          title: `Cuộc thi sắp bắt đầu: ${c.title}`,
          body: `Còn khoảng ${minsLeft} phút nữa là cuộc thi bắt đầu. Hãy chuẩn bị sẵn sàng!`,
          link: '/learn/contest',
          data: { contestId: c.id, minsLeft },
        });

        await this.prisma.contestRegistration.updateMany({
          where: { id: { in: regs.map((r) => r.id) } },
          data: { notifiedStartAt: now },
        });
      }
    } catch (err) {
      this.logger.warn(
        `Lỗi khi nhắc giờ cuộc thi: ${(err as Error).message}`,
      );
    } finally {
      this.running = false;
    }
  }
}
