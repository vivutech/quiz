import { Injectable, NotFoundException } from '@nestjs/common';
import { FeedbackStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FeedbacksService {
  constructor(private readonly prisma: PrismaService) {}

  create(userId: string, content: string) {
    return this.prisma.feedback.create({
      data: { userId, content },
      include: { user: { select: { id: true, fullName: true, email: true } } },
    });
  }

  findAll() {
    return this.prisma.feedback.findMany({
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { id: true, fullName: true, email: true } } },
    });
  }

  async resolve(id: string) {
    const fb = await this.prisma.feedback.findUnique({ where: { id } });
    if (!fb) throw new NotFoundException();
    return this.prisma.feedback.update({
      where: { id },
      data: { status: FeedbackStatus.RESOLVED, resolvedAt: new Date() },
    });
  }
}
