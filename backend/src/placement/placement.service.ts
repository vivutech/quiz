import { BadRequestException, Injectable } from '@nestjs/common';
import { ExamStatus, ExamType } from '@prisma/client';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { ExamsService } from '../exams/exams.service';

export interface PlacementStatus {
  hasLevel: boolean;
  currentLevel: { id: string; code: string; name: string; orderIndex: number } | null;
  openAssessmentExams: { id: string; title: string }[];
}

/**
 * Phase 4 (Placement Test UX) — placement KHÔNG phải engine riêng, chỉ là
 * đề `LEVEL_ASSESSMENT` đầu tiên của học viên trong khoá. Service này chỉ
 * gói lại 2 truy vấn mỏng: học viên đã có Level chưa, và đề Kiểm tra Level
 * nào đang mở cho họ (tái dùng nguyên `ExamsService.findAllForUser` để
 * hưởng đúng logic scope theo course + level đã có ở Phase 2).
 */
@Injectable()
export class PlacementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
  ) {}

  async getStatus(user: AuthUser, courseIdParam?: string): Promise<PlacementStatus> {
    if (courseIdParam && courseIdParam !== user.courseId) {
      throw new BadRequestException('courseId không khớp khoá học của bạn');
    }
    const courseId = user.courseId;
    if (!courseId) {
      return { hasLevel: false, currentLevel: null, openAssessmentExams: [] };
    }

    // D4/D6 — placement chỉ áp dụng cho khoá dùng trục Level. Khoá dùng Lớp
    // (CLASS, mặc định — khối ngoại ngữ) không có khái niệm "chưa có Level"
    // nên banner/onboarding không nên xuất hiện ở đó.
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { progressionMode: true },
    });
    if (course?.progressionMode !== 'LEVEL') {
      return { hasLevel: false, currentLevel: null, openAssessmentExams: [] };
    }

    const userLevel = await this.prisma.userCourseLevel.findUnique({
      where: { userId_courseId: { userId: user.id, courseId } },
      include: {
        level: { select: { id: true, code: true, name: true, orderIndex: true } },
      },
    });

    const exams = await this.exams.findAllForUser(user, ExamStatus.PUBLISHED, ExamType.LEVEL_ASSESSMENT);

    return {
      hasLevel: !!userLevel,
      currentLevel: userLevel?.level ?? null,
      openAssessmentExams: exams.map((e) => ({ id: e.id, title: e.title })),
    };
  }
}
