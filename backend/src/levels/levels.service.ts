import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLevelDto } from './dto/create-level.dto';
import { UpdateLevelDto } from './dto/update-level.dto';

@Injectable()
export class LevelsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.level.findMany({
      orderBy: { orderIndex: 'asc' },
      include: { _count: { select: { questions: true } } },
    });
  }

  async findOne(id: string) {
    const row = await this.prisma.level.findUnique({
      where: { id },
      include: { _count: { select: { questions: true } } },
    });
    if (!row) throw new NotFoundException('Không tìm thấy Level');
    return row;
  }

  async create(dto: CreateLevelDto) {
    const code = dto.code.trim().toUpperCase();
    const [codeExists, orderExists] = await Promise.all([
      this.prisma.level.findUnique({ where: { code }, select: { id: true } }),
      this.prisma.level.findUnique({
        where: { orderIndex: dto.orderIndex },
        select: { id: true },
      }),
    ]);
    if (codeExists) throw new ConflictException(`Mã Level "${code}" đã tồn tại`);
    if (orderExists) {
      throw new ConflictException(`Thứ tự ${dto.orderIndex} đã được Level khác dùng`);
    }

    return this.prisma.level.create({
      data: {
        code,
        name: dto.name.trim(),
        orderIndex: dto.orderIndex,
        description: dto.description?.trim() || null,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async update(id: string, dto: UpdateLevelDto) {
    await this.findOne(id);

    if (dto.orderIndex !== undefined) {
      const conflict = await this.prisma.level.findUnique({
        where: { orderIndex: dto.orderIndex },
        select: { id: true },
      });
      if (conflict && conflict.id !== id) {
        throw new ConflictException(`Thứ tự ${dto.orderIndex} đã được Level khác dùng`);
      }
    }
    if (dto.code !== undefined) {
      const code = dto.code.trim().toUpperCase();
      const conflict = await this.prisma.level.findUnique({
        where: { code },
        select: { id: true },
      });
      if (conflict && conflict.id !== id) {
        throw new ConflictException(`Mã Level "${code}" đã tồn tại`);
      }
    }

    return this.prisma.level.update({
      where: { id },
      data: {
        code: dto.code?.trim().toUpperCase(),
        name: dto.name?.trim(),
        orderIndex: dto.orderIndex,
        description: dto.description?.trim(),
        isActive: dto.isActive,
      },
    });
  }

  async remove(id: string) {
    const level = await this.prisma.level.findUnique({
      where: { id },
      include: {
        _count: { select: { questions: true, randomSections: true } },
      },
    });
    if (!level) throw new NotFoundException('Không tìm thấy Level');

    if (level._count.randomSections > 0) {
      throw new BadRequestException(
        `Còn ${level._count.randomSections} phần thi đang lọc bốc câu theo Level này. Hãy đổi cấu hình phần thi trước khi xoá.`,
      );
    }
    if (level._count.questions > 0) {
      throw new BadRequestException(
        `Còn ${level._count.questions} câu hỏi đang gắn Level này. Hãy chuyển câu hỏi sang Level khác (hoặc bỏ gán) trước khi xoá.`,
      );
    }

    await this.prisma.level.delete({ where: { id } });
    return { ok: true };
  }

  // ── Phase 2 — Level hiện tại của học viên trong 1 khoá học ────────────
  // KHÔNG nhúng vào JWT: Level có thể đổi giữa phiên đăng nhập (Phase 3
  // promote/demote), nên mọi gate quyền phải đọc trực tiếp bảng này.

  /** Trả levelId hiện tại của user trong course, hoặc null nếu chưa gán. */
  async getUserCourseLevel(userId: string, courseId: string): Promise<string | null> {
    const row = await this.prisma.userCourseLevel.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: { levelId: true },
    });
    return row?.levelId ?? null;
  }

  /**
   * Gán/đổi Level cho 1 học viên trong khoá (HR/giáo viên thao tác tay).
   * Yêu cầu học viên đang thuộc đúng khoá đó (User.courseId === courseId)
   * — cùng phạm vi mà ExamCourse/ExamLevelScope dùng để gate quyền thi.
   */
  async setUserCourseLevel(userId: string, courseId: string, levelId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, courseId: true },
    });
    if (!user) throw new NotFoundException('Không tìm thấy học viên');
    if (user.courseId !== courseId) {
      throw new BadRequestException('Học viên không thuộc khoá học này');
    }
    const level = await this.prisma.level.findUnique({ where: { id: levelId }, select: { id: true } });
    if (!level) throw new NotFoundException('Không tìm thấy Level');

    return this.prisma.userCourseLevel.upsert({
      where: { userId_courseId: { userId, courseId } },
      create: { userId, courseId, levelId },
      update: { levelId },
      include: { level: { select: { id: true, code: true, name: true, orderIndex: true } } },
    });
  }

  // ── Phase 3 — Thang điểm→Level của Course (dùng bởi LevelAssessmentService) ──

  async getCourseLevelBands(courseId: string) {
    return this.prisma.courseLevelBand.findMany({
      where: { courseId },
      include: { level: { select: { id: true, code: true, name: true, orderIndex: true } } },
      orderBy: { level: { orderIndex: 'asc' } },
    });
  }

  /**
   * Ghi đè toàn bộ band của 1 course (deleteMany + createMany trong
   * transaction — cùng pattern với ExamCourse/ExamLevelScope writes).
   * Gửi [] để xoá hết band (đề LEVEL_ASSESSMENT của course đó sẽ không
   * publish được cho tới khi cấu hình lại).
   */
  async setCourseLevelBands(
    courseId: string,
    bands: { levelId: string; minPercent: number }[],
  ) {
    const course = await this.prisma.course.findUnique({ where: { id: courseId }, select: { id: true } });
    if (!course) throw new NotFoundException('Không tìm thấy khoá học');

    const levelIds = bands.map((b) => b.levelId);
    const uniqLevelIds = new Set(levelIds);
    if (uniqLevelIds.size !== levelIds.length) {
      throw new BadRequestException('Mỗi Level chỉ được cấu hình 1 mốc điểm trong cùng khoá');
    }
    if (levelIds.length) {
      const found = await this.prisma.level.count({ where: { id: { in: levelIds } } });
      if (found !== uniqLevelIds.size) {
        throw new BadRequestException('Một hoặc nhiều Level không tồn tại');
      }
    }
    for (const b of bands) {
      if (b.minPercent < 0 || b.minPercent > 100) {
        throw new BadRequestException('Mốc điểm (%) phải trong khoảng 0–100');
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.courseLevelBand.deleteMany({ where: { courseId } });
      if (bands.length) {
        await tx.courseLevelBand.createMany({
          data: bands.map((b) => ({ courseId, levelId: b.levelId, minPercent: b.minPercent })),
        });
      }
    });

    return this.getCourseLevelBands(courseId);
  }

  /** Lịch sử lên/xuống Level của mọi học viên trong 1 course — audit cho HR. */
  async getCourseLevelHistory(courseId: string, limit = 200) {
    return this.prisma.userCourseLevelHistory.findMany({
      where: { courseId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(500, Math.max(1, limit)),
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        fromLevel: { select: { id: true, code: true, name: true } },
        toLevel: { select: { id: true, code: true, name: true } },
      },
    });
  }
}
