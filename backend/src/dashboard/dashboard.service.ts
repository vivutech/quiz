import { Injectable } from '@nestjs/common';
import { ExamAttemptStatus, ExamStatus, QuestionDifficulty, UserRole } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type DayCountRow = { day: string; count: number };

function toIsoDay(d: Date): string {
  // YYYY-MM-DD (UTC) để frontend vẽ chart ổn định.
  return d.toISOString().slice(0, 10);
}

function safeRate(n: number, d: number): number | null {
  return d > 0 ? n / d : null;
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  private async attemptDetailStats(where?: Prisma.AttemptDetailWhereInput) {
    const grouped = await this.prisma.attemptDetail.groupBy({
      by: ['isCorrect'],
      where,
      _count: { _all: true },
    });
    const usageCount = grouped.reduce((s, g) => s + Number(g._count?._all ?? 0), 0);
    const gradedCount = grouped
      .filter((g) => g.isCorrect !== null && g.isCorrect !== undefined)
      .reduce((s, g) => s + Number(g._count?._all ?? 0), 0);
    const correctCount = grouped
      .filter((g) => g.isCorrect === true)
      .reduce((s, g) => s + Number(g._count?._all ?? 0), 0);
    const wrongCount = grouped
      .filter((g) => g.isCorrect === false)
      .reduce((s, g) => s + Number(g._count?._all ?? 0), 0);
    const pendingCount = Math.max(0, usageCount - gradedCount);
    return {
      usageCount,
      gradedCount,
      correctCount,
      wrongCount,
      pendingCount,
      correctRateGraded: safeRate(correctCount, gradedCount),
      correctRateAll: safeRate(correctCount, usageCount),
      wrongRateAll: safeRate(wrongCount, usageCount),
      pendingRateAll: safeRate(pendingCount, usageCount),
    };
  }

  private async attemptsPerDay(from: Date): Promise<DayCountRow[]> {
    const rows = await this.prisma.$queryRaw<{ day: Date; count: number }[]>`
      select date_trunc('day', start_time) as day,
             count(*)::int as count
      from exam_attempts
      where start_time >= ${from}
      group by 1
      order by 1 asc
    `;
    return rows.map((r) => ({ day: toIsoDay(r.day), count: Number(r.count) }));
  }

  async summary() {
    const now = new Date();
    const from30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const th24 = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const th72 = new Date(now.getTime() - 72 * 60 * 60 * 1000);

    const [
      categoriesCount,
      topicsCount,
      questionsCount,
      examsTotal,
      examsByStatus,
      attemptsTotal,
      attemptsByStatus,
      attempts30dByDay,
      pendingGradingCount,
      pendingAging,
      topExamAgg,
      studentsTotal,
      studentsAttemptedAgg,
      overallAnswer,
      easyAnswer,
      mediumAnswer,
      hardAnswer,
    ] = await Promise.all([
      this.prisma.category.count(),
      this.prisma.subject.count(),
      this.prisma.question.count(),
      this.prisma.exam.count(),
      this.prisma.exam.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.examAttempt.count(),
      this.prisma.examAttempt.groupBy({ by: ['status'], _count: { _all: true } }),
      this.attemptsPerDay(from30d),
      this.prisma.examAttempt.count({ where: { status: ExamAttemptStatus.PENDING_GRADING } }),
      Promise.all([
        this.prisma.examAttempt.count({
          where: { status: ExamAttemptStatus.PENDING_GRADING, endTime: { not: null, lt: th24 } },
        }),
        this.prisma.examAttempt.count({
          where: { status: ExamAttemptStatus.PENDING_GRADING, endTime: { not: null, lt: th72 } },
        }),
      ]).then(([gt24, gt72]) => ({ gt24, gt72 })),
      this.prisma.examAttempt.groupBy({
        by: ['examId'],
        _count: { examId: true },
        orderBy: { _count: { examId: 'desc' } },
        take: 8,
      }),
      this.prisma.user.count({ where: { role: UserRole.STUDENT } }),
      this.prisma.examAttempt.groupBy({
        by: ['userId'],
        where: { user: { role: UserRole.STUDENT } },
        _count: { _all: true },
      }),
      this.attemptDetailStats(),
      this.attemptDetailStats({ question: { difficulty: QuestionDifficulty.EASY } }),
      this.attemptDetailStats({ question: { difficulty: QuestionDifficulty.MEDIUM } }),
      this.attemptDetailStats({ question: { difficulty: QuestionDifficulty.HARD } }),
    ]);

    const statusMap = (rows: { status: any; _count: { _all: any } }[]) => {
      const m: Record<string, number> = {};
      for (const r of rows) m[String(r.status)] = Number(r._count?._all ?? 0);
      return m;
    };

    const examsStatus = statusMap(examsByStatus as any);
    const attemptsStatus = statusMap(attemptsByStatus as any);

    const publishedExams = examsStatus[ExamStatus.PUBLISHED] ?? 0;
    const attempts30dTotal = attempts30dByDay.reduce((s, x) => s + x.count, 0);

    const examIds = topExamAgg.map((x) => x.examId);
    const exams = examIds.length
      ? await this.prisma.exam.findMany({ where: { id: { in: examIds } }, select: { id: true, title: true, status: true } })
      : [];
    const examTitleById = new Map(exams.map((e) => [e.id, e] as const));
    const topExams = topExamAgg
      .map((x) => {
        const meta = examTitleById.get(x.examId);
        return {
          examId: x.examId,
          title: meta?.title ?? x.examId,
          status: meta?.status ?? null,
          attempts: Number((x as any)._count?.examId ?? 0),
        };
      })
      .sort((a, b) => b.attempts - a.attempts);

    const studentsAttempted = studentsAttemptedAgg.length;
    const studentsNotAttempted = Math.max(0, studentsTotal - studentsAttempted);

    return {
      generatedAt: now.toISOString(),
      windowDays: 30,
      counts: {
        categories: categoriesCount,
        topics: topicsCount,
        questions: questionsCount,
        examsTotal,
        examsPublished: publishedExams,
        attemptsTotal,
        attempts30dTotal,
        pendingGradingCount,
      },
      exams: {
        byStatus: examsStatus,
      },
      attempts: {
        byStatus: attemptsStatus,
        perDay: attempts30dByDay,
        topExams,
      },
      students: {
        total: studentsTotal,
        attempted: studentsAttempted,
        notAttempted: studentsNotAttempted,
        attemptedRate: safeRate(studentsAttempted, studentsTotal),
      },
      grading: {
        pendingCount: pendingGradingCount,
        pendingGt24h: Number(pendingAging.gt24 ?? 0),
        pendingGt72h: Number(pendingAging.gt72 ?? 0),
      },
      answers: {
        overall: overallAnswer,
        byDifficulty: {
          EASY: easyAnswer,
          MEDIUM: mediumAnswer,
          HARD: hardAnswer,
        },
      },
    };
  }
}

