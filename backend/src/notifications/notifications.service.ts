import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type CreateNotificationInput = {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string | null;
  link?: string | null;
  data?: Prisma.InputJsonValue | null;
};

type ListFilter = {
  type?: NotificationType;
  unreadOnly?: boolean;
  limit?: number;
};

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Tạo 1 thông báo cho 1 người dùng. Dùng bởi các module khác thông qua
   * `NotificationsService` (đã export qua `NotificationsModule`).
   */
  create(input: CreateNotificationInput) {
    return this.prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title.trim(),
        body: input.body?.trim() || null,
        link: input.link?.trim() || null,
        data: (input.data ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  }

  /**
   * Fan-out: cùng nội dung cho nhiều user. Dùng khi publish đề hoặc phát
   * announcement tới nhóm học viên. Không ném lỗi nếu mảng rỗng.
   */
  async createMany(userIds: string[], payload: Omit<CreateNotificationInput, 'userId'>) {
    const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
    if (uniqueIds.length === 0) return { count: 0 };
    const title = payload.title.trim();
    const body = payload.body?.trim() || null;
    const link = payload.link?.trim() || null;
    const data = (payload.data ?? undefined) as Prisma.InputJsonValue | undefined;
    const rows = uniqueIds.map((userId) => ({
      userId,
      type: payload.type,
      title,
      body,
      link,
      data,
    }));
    return this.prisma.notification.createMany({ data: rows, skipDuplicates: true });
  }

  /** Đếm nhanh số thông báo chưa đọc — cho badge ở chuông header. */
  unreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({
      where: { userId, isRead: false },
    });
  }

  /** Danh sách thông báo của user, mới nhất trước. */
  listForUser(userId: string, filter: ListFilter = {}) {
    const where: Prisma.NotificationWhereInput = { userId };
    if (filter.type) where.type = filter.type;
    if (filter.unreadOnly) where.isRead = false;
    return this.prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: filter.limit ?? 20,
    });
  }

  async markRead(id: string, userId: string) {
    const row = await this.prisma.notification.findUnique({ where: { id } });
    if (!row || row.userId !== userId) {
      throw new NotFoundException('Không tìm thấy thông báo');
    }
    if (row.isRead) return row;
    return this.prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
    });
  }

  /** Đánh dấu tất cả đã đọc — trả về số dòng được cập nhật. */
  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return { count: result.count };
  }

  /**
   * Gửi thông báo an toàn — log lỗi nhưng không ném ra ngoài. Dùng trong các
   * flow nghiệp vụ chính (grade, publish…) để không phá transaction vì lỗi gửi
   * thông báo.
   */
  async tryCreate(input: CreateNotificationInput): Promise<void> {
    try {
      await this.create(input);
    } catch (err) {
      this.logger.warn(
        `Không thể tạo thông báo (${input.type}) cho user ${input.userId}: ${(err as Error).message}`,
      );
    }
  }

  async tryCreateMany(
    userIds: string[],
    payload: Omit<CreateNotificationInput, 'userId'>,
  ): Promise<void> {
    try {
      await this.createMany(userIds, payload);
    } catch (err) {
      this.logger.warn(
        `Không thể fan-out thông báo (${payload.type}) tới ${userIds.length} user: ${
          (err as Error).message
        }`,
      );
    }
  }
}
