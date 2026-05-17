import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * Prisma client wrapper với NestJS lifecycle hooks.
 *
 * Lịch sử: Trong Phase 5b (pre-DROP `questions.topic_id`), file này có chứa
 * `installPhase5bAudit` — runtime hook log warning mỗi khi query Question chạm
 * legacy `topicId` / `subject` relation. Sau khi DROP COLUMN hoàn tất
 * (2026-05-17), Prisma client không còn expose 2 field này, code sẽ fail
 * compile-time nếu ai đó reintroduces — audit hook không còn ý nghĩa và đã
 * được gỡ bỏ.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
