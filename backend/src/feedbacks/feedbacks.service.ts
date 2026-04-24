import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { FeedbackStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Những trường tối thiểu của user cần kèm khi trả phản hồi. */
const userMini = { id: true, fullName: true, email: true } as const;

type CreateInput = {
  content: string;
  type?: string;
  subject?: string | null;
};

type ListFilter = {
  status?: FeedbackStatus;
  type?: string;
  q?: string;
};

@Injectable()
export class FeedbacksService {
  constructor(private readonly prisma: PrismaService) {}

  create(userId: string, input: CreateInput) {
    return this.prisma.feedback.create({
      data: {
        userId,
        content: input.content,
        type: input.type?.trim() || 'general',
        subject: input.subject?.trim() || null,
      },
      include: {
        user: { select: userMini },
        repliedBy: { select: userMini },
      },
    });
  }

  findAll(filter: ListFilter = {}) {
    const where: Prisma.FeedbackWhereInput = {};
    if (filter.status) where.status = filter.status;
    if (filter.type) where.type = filter.type;
    if (filter.q && filter.q.trim()) {
      const q = filter.q.trim();
      where.OR = [
        { content: { contains: q, mode: 'insensitive' } },
        { subject: { contains: q, mode: 'insensitive' } },
        { user: { fullName: { contains: q, mode: 'insensitive' } } },
        { user: { email:    { contains: q, mode: 'insensitive' } } },
      ];
    }
    return this.prisma.feedback.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: userMini },
        repliedBy: { select: userMini },
      },
    });
  }

  findMine(userId: string) {
    return this.prisma.feedback.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        repliedBy: { select: userMini },
      },
    });
  }

  async resolve(id: string) {
    const fb = await this.prisma.feedback.findUnique({ where: { id } });
    if (!fb) throw new NotFoundException();
    return this.prisma.feedback.update({
      where: { id },
      data: { status: FeedbackStatus.RESOLVED, resolvedAt: new Date() },
      include: {
        user: { select: userMini },
        repliedBy: { select: userMini },
      },
    });
  }

  async reply(id: string, adminId: string, reply: string) {
    const trimmed = (reply || '').trim();
    if (!trimmed) throw new BadRequestException('Nội dung phản hồi không được để trống');
    const fb = await this.prisma.feedback.findUnique({ where: { id } });
    if (!fb) throw new NotFoundException();
    return this.prisma.feedback.update({
      where: { id },
      data: {
        reply: trimmed,
        repliedAt: new Date(),
        repliedById: adminId,
        // Nếu đang PENDING thì chuyển sang REPLIED; nếu đã RESOLVED giữ nguyên.
        status:
          fb.status === FeedbackStatus.RESOLVED
            ? FeedbackStatus.RESOLVED
            : FeedbackStatus.REPLIED,
      },
      include: {
        user: { select: userMini },
        repliedBy: { select: userMini },
      },
    });
  }
}
