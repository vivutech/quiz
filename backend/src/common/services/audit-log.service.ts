import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * AuditLogService — ghi audit log vào bảng system_logs.
 *
 * Dùng cho các thao tác cấu hình quan trọng để có lịch sử before/after.
 * Lỗi ghi log không throw ra ngoài, chỉ warn vào logger.
 */
@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(args: {
    userId: string;
    action: string; // vd "settings.general.update", "exam_themes.create"
    endpoint: string; // request path
    payload?: unknown; // before/after diff
  }): Promise<void> {
    try {
      await this.prisma.systemLog.create({
        data: {
          userId: args.userId,
          action: args.action.slice(0, 100),
          endpoint: args.endpoint.slice(0, 500),
          payload: (args.payload ?? null) as never,
        },
      });
    } catch (err) {
      this.logger.warn(`Không ghi audit log (${args.action}): ${String(err)}`);
    }
  }
}
