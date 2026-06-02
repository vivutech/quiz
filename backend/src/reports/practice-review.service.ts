/**
 * Practice Review service — theo dõi bài ÔN LUYỆN đã được AI chấm.
 *
 * Nghiệp vụ (chốt với user): đề PRACTICE / USER_CUSTOM → AI tự chấm essay theo
 * rubric → COMPLETED, không cần giáo viên duyệt. Nhưng giáo viên vẫn cần 1 nơi
 * THEO DÕI các bài này (phân theo môn học / học viên).
 *
 * Service này list ExamAttempt:
 *   - exam.type ∈ {PRACTICE, USER_CUSTOM}
 *   - status = COMPLETED
 *   - có ít nhất 1 essay được AI chấm (teacher_comment LIKE '[AI%')
 *
 * Filter: subjectId (qua exam.primarySubjectId), studentId, from/to.
 */

import { Injectable } from '@nestjs/common';
import { ExamAttemptStatus, ExamType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface PracticeReviewRow {
  attemptId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  examId: string;
  examTitle: string;
  subjectId: string | null;
  subjectName: string | null;
  totalScore: number | null;
  /** Số câu essay được AI chấm trong attempt này. */
  aiGradedCount: number;
  /** Model AI dùng (parse từ comment câu đầu, vd "gemini-2.5-flash-lite"). */
  aiModel: string | null;
  gradedAt: Date | null;
  finishedAt: Date | null;
}

export interface PracticeReviewResult {
  items: PracticeReviewRow[];
  total: number;
  page: number;
  pageSize: number;
}

@Injectable()
export class PracticeReviewService {
  constructor(private readonly prisma: PrismaService) {}

  async list(opts: {
    subjectId?: string | null;
    studentId?: string | null;
    from?: string | null;
    to?: string | null;
    page?: number;
    pageSize?: number;
  }): Promise<PracticeReviewResult> {
    const page = Math.max(1, opts.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, opts.pageSize ?? 20));

    const where: Prisma.ExamAttemptWhereInput = {
      isPreview: false,
      status: ExamAttemptStatus.COMPLETED,
      exam: {
        type: { in: [ExamType.PRACTICE, ExamType.USER_CUSTOM] },
        ...(opts.subjectId ? { primarySubjectId: opts.subjectId } : {}),
      },
      // Chỉ bài có ≥1 essay được AI chấm.
      attemptDetails: {
        some: { teacherComment: { startsWith: '[AI' } },
      },
    };
    if (opts.studentId) where.userId = opts.studentId;
    if (opts.from || opts.to) {
      where.endTime = {};
      if (opts.from) where.endTime.gte = new Date(opts.from);
      if (opts.to) where.endTime.lte = new Date(opts.to);
    }

    const [total, attempts] = await this.prisma.$transaction([
      this.prisma.examAttempt.count({ where }),
      this.prisma.examAttempt.findMany({
        where,
        orderBy: { endTime: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          userId: true,
          totalScore: true,
          gradedAt: true,
          endTime: true,
          user: { select: { fullName: true, email: true } },
          exam: {
            select: {
              id: true,
              title: true,
              primarySubject: { select: { id: true, name: true } },
            },
          },
          attemptDetails: {
            where: { teacherComment: { startsWith: '[AI' } },
            select: { teacherComment: true },
          },
        },
      }),
    ]);

    const items: PracticeReviewRow[] = attempts.map((a) => {
      // Parse AI model từ comment đầu: "[AI gemini/gemini-2.5-flash-lite] ..."
      // hoặc "[AI gợi ý gemini/...]". Lấy phần sau dấu "/" trong cặp ngoặc.
      let aiModel: string | null = null;
      const firstComment = a.attemptDetails[0]?.teacherComment ?? '';
      const m = /\[AI[^\]]*\/([^\]]+)\]/.exec(firstComment);
      if (m) aiModel = m[1].trim();

      return {
        attemptId: a.id,
        studentId: a.userId,
        studentName: a.user.fullName ?? '(không tên)',
        studentEmail: a.user.email,
        examId: a.exam.id,
        examTitle: a.exam.title,
        subjectId: a.exam.primarySubject?.id ?? null,
        subjectName: a.exam.primarySubject?.name ?? null,
        totalScore: a.totalScore != null ? Number(a.totalScore) : null,
        aiGradedCount: a.attemptDetails.length,
        aiModel,
        gradedAt: a.gradedAt,
        finishedAt: a.endTime,
      };
    });

    return { items, total, page, pageSize };
  }
}
