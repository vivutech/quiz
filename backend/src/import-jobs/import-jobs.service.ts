import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ImportJobStatus,
  Prisma,
  QuestionDifficulty,
  QuestionType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ImportJobsService {
  constructor(private readonly prisma: PrismaService) {}

  create(createdById: string, sourceFileUrl: string) {
    return this.prisma.importJob.create({
      data: {
        createdById,
        sourceFileUrl,
        status: ImportJobStatus.PENDING,
      },
      include: { createdBy: { select: { id: true, fullName: true, email: true } } },
    });
  }

  findAll() {
    return this.prisma.importJob.findMany({
      orderBy: { createdAt: 'desc' },
      include: { createdBy: { select: { id: true, fullName: true, email: true } } },
    });
  }

  /** Tải JSON mảng câu hỏi từ URL và insert (topicId, type, content, difficulty, …) */
  async processJob(jobId: string, userId: string, role: string) {
    const job = await this.prisma.importJob.findUnique({ where: { id: jobId } });
    if (!job) throw new NotFoundException('Không tìm thấy job');
    if (job.createdById !== userId && role !== 'ADMIN') {
      throw new ForbiddenException('Chỉ người tạo hoặc ADMIN xử lý job');
    }
    if (job.status === ImportJobStatus.PROCESSING) {
      throw new ForbiddenException('Job đang xử lý');
    }

    await this.prisma.importJob.update({
      where: { id: jobId },
      data: { status: ImportJobStatus.PROCESSING },
    });

    const errors: string[] = [];
    let imported = 0;

    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 120_000);
      const res = await fetch(job.sourceFileUrl, { signal: ctrl.signal });
      clearTimeout(t);
      if (!res.ok) {
        throw new Error(`Tải file: HTTP ${res.status}`);
      }
      const json = (await res.json()) as unknown;
      if (!Array.isArray(json)) {
        throw new Error('Nội dung phải là mảng JSON các câu hỏi');
      }

      for (let i = 0; i < json.length; i++) {
        const row = json[i] as Record<string, unknown>;
        try {
          if (!row.topicId || typeof row.topicId !== 'string') {
            throw new Error('topicId bắt buộc');
          }
          if (!row.type || typeof row.type !== 'string') {
            throw new Error('type bắt buộc');
          }
          if (!row.content || typeof row.content !== 'string') {
            throw new Error('content bắt buộc');
          }
          const difficulty = (row.difficulty as QuestionDifficulty) || QuestionDifficulty.MEDIUM;
          await this.prisma.question.create({
            data: {
              topicId: row.topicId,
              type: row.type as QuestionType,
              content: row.content,
              mediaUrls: (row.mediaUrls as Prisma.InputJsonValue) ?? [],
              difficulty,
              options: row.options as Prisma.InputJsonValue | undefined,
              correctAnswer: row.correctAnswer as Prisma.InputJsonValue | undefined,
              sampleAnswer: row.sampleAnswer != null ? String(row.sampleAnswer) : null,
              explanation: row.explanation != null ? String(row.explanation) : null,
              usageCount: 0,
            },
          });
          imported++;
        } catch (e) {
          errors.push(`Dòng ${i}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }

      const status =
        imported > 0 ? ImportJobStatus.DONE : errors.length ? ImportJobStatus.FAILED : ImportJobStatus.DONE;

      return this.prisma.importJob.update({
        where: { id: jobId },
        data: {
          status,
          resultSummary: { imported, total: json.length, errorCount: errors.length } as Prisma.InputJsonValue,
          errorReport: errors.length ? ({ messages: errors.slice(0, 100) } as Prisma.InputJsonValue) : undefined,
        },
        include: { createdBy: { select: { id: true, fullName: true, email: true } } },
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await this.prisma.importJob.update({
        where: { id: jobId },
        data: {
          status: ImportJobStatus.FAILED,
          errorReport: { message: msg, partialErrors: errors } as Prisma.InputJsonValue,
          resultSummary: { imported } as Prisma.InputJsonValue,
        },
      });
      throw e;
    }
  }
}
