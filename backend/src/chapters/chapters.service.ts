import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ChapterStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateChapterDto } from './dto/create-chapter.dto';
import { UpdateChapterDto } from './dto/update-chapter.dto';

@Injectable()
export class ChaptersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Sinh chapter code "CHnn" tiếp theo cho 1 subject.
   * Cần truyền tx khi gọi trong transaction để tránh race.
   */
  private async generateNextCode(
    subjectId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<string> {
    const client = tx ?? this.prisma;
    const existing = await client.chapter.findMany({
      where: { subjectId },
      select: { code: true },
    });
    const numbers = existing
      .map((c) => /^CH(\d+)$/.exec(c.code))
      .filter((m): m is RegExpExecArray => !!m)
      .map((m) => Number(m[1]));
    const next = numbers.length > 0 ? Math.max(...numbers) + 1 : 1;
    return `CH${String(next).padStart(2, '0')}`;
  }

  async create(dto: CreateChapterDto) {
    return this.prisma.$transaction(async (tx) => {
      // Verify subject exists
      const subject = await tx.subject.findUnique({
        where: { id: dto.subjectId },
        select: { id: true },
      });
      if (!subject) {
        throw new NotFoundException('Môn học không tồn tại');
      }

      const code = dto.code?.trim() || (await this.generateNextCode(dto.subjectId, tx));

      // Verify code uniqueness in subject
      const codeExists = await tx.chapter.findUnique({
        where: { subjectId_code: { subjectId: dto.subjectId, code } },
      });
      if (codeExists) {
        throw new ConflictException(`Mã chương "${code}" đã tồn tại trong môn học`);
      }

      return tx.chapter.create({
        data: {
          subjectId: dto.subjectId,
          code,
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          orderIndex: dto.orderIndex ?? 0,
          status: (dto.status as ChapterStatus) ?? ChapterStatus.ACTIVE,
          isDefault: false, // KHÔNG cho phép set isDefault qua API
        },
      });
    });
  }

  async list(params: { subjectId: string; status?: ChapterStatus | 'ALL' }) {
    const where: Prisma.ChapterWhereInput = { subjectId: params.subjectId };
    if (params.status && params.status !== 'ALL') {
      where.status = params.status;
    } else if (!params.status) {
      // Default: chỉ ACTIVE
      where.status = ChapterStatus.ACTIVE;
    }

    const [items, total] = await Promise.all([
      this.prisma.chapter.findMany({
        where,
        orderBy: [{ orderIndex: 'asc' }, { code: 'asc' }],
        include: {
          _count: { select: { questions: true } },
        },
      }),
      this.prisma.chapter.count({ where }),
    ]);

    return {
      items: items.map((c) => ({
        id: c.id,
        subjectId: c.subjectId,
        code: c.code,
        name: c.name,
        description: c.description,
        orderIndex: c.orderIndex,
        isDefault: c.isDefault,
        status: c.status,
        questionCount: c._count.questions,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      })),
      total,
    };
  }

  async getById(id: string) {
    const chapter = await this.prisma.chapter.findUnique({
      where: { id },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        _count: { select: { questions: true } },
      },
    });
    if (!chapter) throw new NotFoundException('Chương không tồn tại');
    return chapter;
  }

  async update(id: string, dto: UpdateChapterDto) {
    const existing = await this.prisma.chapter.findUnique({
      where: { id },
      select: { id: true, isDefault: true },
    });
    if (!existing) throw new NotFoundException('Chương không tồn tại');

    return this.prisma.chapter.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        description: dto.description?.trim(),
        orderIndex: dto.orderIndex,
        status: dto.status as ChapterStatus | undefined,
      },
    });
  }

  async remove(id: string) {
    const chapter = await this.prisma.chapter.findUnique({
      where: { id },
      include: { _count: { select: { questions: true } } },
    });
    if (!chapter) throw new NotFoundException('Chương không tồn tại');

    if (chapter.isDefault) {
      throw new BadRequestException('Không thể xoá chương mặc định của môn học');
    }

    if (chapter._count.questions > 0) {
      throw new BadRequestException(
        `Còn ${chapter._count.questions} câu hỏi thuộc chương này. Hãy chuyển sang chương khác trước khi xoá.`,
      );
    }

    await this.prisma.chapter.delete({ where: { id } });
    return { ok: true };
  }

  /**
   * Đảm bảo Subject có default chapter — tạo nếu chưa có.
   * Idempotent, dùng cho seed/healing.
   */
  async ensureDefaultChapter(subjectId: string): Promise<{ id: string; created: boolean }> {
    const existing = await this.prisma.chapter.findFirst({
      where: { subjectId, isDefault: true },
      select: { id: true },
    });
    if (existing) return { id: existing.id, created: false };

    const created = await this.prisma.chapter.create({
      data: {
        subjectId,
        code: 'DEFAULT',
        name: 'Chưa phân loại',
        isDefault: true,
        status: ChapterStatus.ACTIVE,
        orderIndex: 0,
      },
      select: { id: true },
    });
    return { id: created.id, created: true };
  }
}
