/**
 * ExamSubjectStatsService — Phase A của "Đề thi ↔ Chủ đề".
 *
 * Trách nhiệm duy nhất: tính lại phân bổ topic của một đề thi và
 * upsert vào bảng `exam_topic_stats`. Đồng thời tự auto-pick
 * `Exam.primarySubjectId` nếu admin chưa chọn thủ công.
 *
 * Tại sao cần một service riêng (không nhét vào ExamsService):
 *   - ExamsService và QuestionsService đều cần gọi recompute.
 *   - Tách module hoá rạch ròi: service này không biết gì về publish flow,
 *     notifications, contest — chỉ làm 1 việc.
 *   - Backfill CLI có thể import standalone.
 *
 * Quy tắc auto-pick primarySubjectId (xem docs/exam-topic-architecture.md §G):
 *   - Top topic ≥ 40% → primarySubjectId = top topic.
 *   - Dưới 40% → đề tổng hợp (mix), primarySubjectId = NULL.
 *   - Admin set thủ công → tôn trọng (không override khi recompute).
 */

import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Top topic phải chiếm tối thiểu chừng này % câu để được auto-pick làm primary. */
const PRIMARY_AUTO_PICK_THRESHOLD_PCT = 40;

type RecomputeOptions = {
  /**
   * Nếu true, BỎ QUA primary topic admin đã set thủ công và auto-pick lại
   * theo phân bổ mới. Mặc định false (tôn trọng admin).
   * Dùng khi admin chọn "Để hệ thống tự chọn" trong UI.
   */
  resetManualPrimary?: boolean;
};

type RecomputeResult = {
  examId: string;
  totalQuestions: number;
  subjectStats: { topicId: string; questionCount: number; sharePct: number }[];
  primarySubjectId: string | null;
  primaryAutoPicked: boolean;
};

@Injectable()
export class ExamSubjectStatsService {
  private readonly logger = new Logger(ExamSubjectStatsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Tính lại phân bổ topic cho một đề + upsert vào exam_topic_stats.
   *
   * Phase X — Section-aware. Mỗi mode đóng góp vào topicWeights khác nhau:
   *   - STATIC + RANDOM_CURATED: count theo Question.topicId của các slot có
   *     questionId (1 đơn vị / câu fixed; với CURATED, đếm pickCount/poolSize
   *     để xấp xỉ "câu kỳ vọng" như trước).
   *   - RANDOM_SUBJECT: section.randomCount đơn vị tất cả vào section.randomSubjectId.
   *
   * Toàn bộ logic chạy trong một transaction để tránh state nửa vời nếu DB hỏng.
   */
  async recompute(
    examId: string,
    options: RecomputeOptions = {},
  ): Promise<RecomputeResult> {
    return this.prisma.$transaction(async (tx) => {
      const sections = await tx.examSection.findMany({
        where: { examId },
        select: {
          id: true,
          mode: true,
          randomSubjectId: true,
          randomCount: true,
          pickCount: true,
          examQuestions: {
            where: { questionId: { not: null } },
            select: { question: { select: { chapter: { select: { subjectId: true } } } } },
          },
        },
      });

      const topicWeights = new Map<string, number>();
      let totalWeight = 0;
      const addWeight = (topicId: string | null | undefined, w: number) => {
        if (!topicId || w <= 0) return;
        topicWeights.set(topicId, (topicWeights.get(topicId) ?? 0) + w);
        totalWeight += w;
      };

      for (const sec of sections) {
        if (sec.mode === 'STATIC') {
          // Mỗi slot 1 câu cố định
          for (const eq of sec.examQuestions) {
            addWeight(eq.question?.chapter?.subjectId, 1);
          }
        } else if (sec.mode === 'RANDOM_SUBJECT') {
          // Cả section sample N câu từ 1 topic — gán toàn bộ count vào topic đó
          addWeight(sec.randomSubjectId, sec.randomCount ?? 0);
        } else if (sec.mode === 'RANDOM_CURATED') {
          // Sample pickCount/poolSize câu từ pool — phân bổ trọng số theo
          // tỉ lệ topic trong pool. Vd pool 10 câu (8 topic A, 2 topic B),
          // pickCount=5 → topic A đóng góp 4, topic B đóng góp 1.
          const pool = sec.examQuestions;
          const pick = sec.pickCount ?? 0;
          if (pool.length === 0 || pick <= 0) continue;
          const perItem = pick / pool.length;
          for (const eq of pool) {
            addWeight(eq.question?.chapter?.subjectId, perItem);
          }
        }
      }

      // 3. Convert weights → sharePct & questionCount, build upsert plan
      const subjectStats: RecomputeResult['subjectStats'] = [];
      if (totalWeight > 0) {
        for (const [topicId, weight] of topicWeights) {
          subjectStats.push({
            topicId,
            questionCount: Math.round(weight),
            sharePct: round2((weight / totalWeight) * 100),
          });
        }
      }

      // 4. Wipe stale stats trước, sau đó insert lại — đơn giản hơn diff/upsert
      //    và an toàn vì recompute luôn chạy trong transaction.
      await tx.examSubjectStat.deleteMany({ where: { examId } });
      if (subjectStats.length > 0) {
        await tx.examSubjectStat.createMany({
          data: subjectStats.map((s) => ({
            examId,
            subjectId: s.topicId,
            questionCount: s.questionCount,
            sharePct: new Prisma.Decimal(s.sharePct),
          })),
        });
      }

      // 5. Auto-pick primarySubjectId nếu admin chưa set (hoặc resetManualPrimary)
      const exam = await tx.exam.findUnique({
        where: { id: examId },
        select: { primarySubjectId: true },
      });
      if (!exam) {
        // Đề bị xoá song song — không sao, stats đã wipe ở bước 4
        return {
          examId,
          totalQuestions: Math.round(totalWeight),
          subjectStats,
          primarySubjectId: null,
          primaryAutoPicked: false,
        };
      }

      let primarySubjectId: string | null = exam.primarySubjectId;
      let primaryAutoPicked = false;

      const shouldAutoPick = !exam.primarySubjectId || options.resetManualPrimary;

      if (shouldAutoPick) {
        const topByShare = [...subjectStats].sort(
          (a, b) => b.sharePct - a.sharePct,
        );
        const top = topByShare[0];
        const newPrimary =
          top && top.sharePct >= PRIMARY_AUTO_PICK_THRESHOLD_PCT
            ? top.topicId
            : null;
        if (newPrimary !== exam.primarySubjectId) {
          await tx.exam.update({
            where: { id: examId },
            data: { primarySubjectId: newPrimary },
          });
        }
        primarySubjectId = newPrimary;
        primaryAutoPicked = true;
      } else if (exam.primarySubjectId) {
        // Admin đã set primary — chỉ kiểm tra xem topic đó còn xuất hiện trong
        // đề không. Nếu admin đã xoá hết câu thuộc topic đó → reset về null
        // để FE không hiển thị "đề chính của chủ đề X" trong khi đề chẳng còn
        // câu nào của X.
        const stillPresent = subjectStats.some(
          (s) => s.topicId === exam.primarySubjectId,
        );
        if (!stillPresent) {
          await tx.exam.update({
            where: { id: examId },
            data: { primarySubjectId: null },
          });
          primarySubjectId = null;
          primaryAutoPicked = true;
        }
      }

      return {
        examId,
        totalQuestions: Math.round(totalWeight),
        subjectStats,
        primarySubjectId,
        primaryAutoPicked,
      };
    });
  }

  /**
   * Helper nội bộ — fetch stats kèm topic + category metadata. Dùng 2 lần
   * trong getDistribution (lần 1 thông thường, lần 2 sau recompute nếu stale).
   */
  private fetchStatsWithTopic(examId: string) {
    return this.prisma.examSubjectStat.findMany({
      where: { examId },
      orderBy: { sharePct: 'desc' },
      include: {
        subject: {
          select: {
            id: true,
            name: true,
            slug: true,
            categoryId: true,
            category: { select: { name: true } },
          },
        },
      },
    });
  }

  /**
   * Recompute cho tất cả các đề có dùng một câu hỏi cụ thể. Gọi từ
   * QuestionsService.update() khi `topicId` đổi.
   * Phase X — Pool group walking retired; chỉ qua direct ExamQuestion.
   */
  async recomputeForQuestion(questionId: string): Promise<string[]> {
    const directExamIds = await this.prisma.examQuestion.findMany({
      where: { questionId },
      select: { examId: true },
      distinct: ['examId'],
    });

    const examIds = Array.from(new Set(directExamIds.map((e) => e.examId)));

    for (const id of examIds) {
      try {
        await this.recompute(id);
      } catch (err) {
        // Best-effort: log + continue. Đừng làm crash QuestionsService.update
        // chỉ vì một đề lỗi tính stat.
        this.logger.error(
          `recompute failed for exam=${id} (triggered by question=${questionId})`,
          err instanceof Error ? err.stack : err,
        );
      }
    }

    return examIds;
  }

  /**
   * Phase B — đọc cache phân bổ topic của một đề kèm theo tên topic, cho
   * admin UI hiển thị widget. Nếu cache chưa có (đề mới chưa publish),
   * tự động trigger recompute đồng bộ một lần để có dữ liệu trả về luôn.
   */
  async getDistribution(examId: string): Promise<{
    examId: string;
    primarySubjectId: string | null;
    totalQuestions: number;
    isStale: boolean;
    topics: Array<{
      topicId: string;
      name: string;
      slug: string | null;
      categoryId: string;
      categoryName: string;
      questionCount: number;
      sharePct: number;
      isPrimary: boolean;
    }>;
  }> {
    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      select: { id: true, primarySubjectId: true },
    });
    if (!exam) {
      throw new Error(`Exam ${examId} không tồn tại`);
    }

    let stats = await this.fetchStatsWithTopic(examId);

    // Nếu cache rỗng nhưng đề có câu hỏi → cache stale, recompute đồng bộ một
    // lần để admin UI có dữ liệu ngay. (Trường hợp này hiếm — chỉ xảy ra với
    // đề legacy chưa được backfill, hoặc đề vừa import.)
    let isStale = false;
    if (stats.length === 0) {
      const slotCount = await this.prisma.examQuestion.count({
        where: { examId },
      });
      if (slotCount > 0) {
        isStale = true;
        await this.recompute(examId);
        stats = await this.fetchStatsWithTopic(examId);
      }
    }

    // Re-fetch primary sau recompute (có thể đã đổi)
    const after = await this.prisma.exam.findUnique({
      where: { id: examId },
      select: { primarySubjectId: true },
    });
    const primarySubjectId = after?.primarySubjectId ?? null;

    const topics = stats.map((s) => ({
      topicId: s.subjectId,
      name: s.subject.name,
      slug: s.subject.slug,
      categoryId: s.subject.categoryId,
      categoryName: s.subject.category.name,
      questionCount: s.questionCount,
      sharePct: Number(s.sharePct),
      isPrimary: s.subjectId === primarySubjectId,
    }));

    const totalQuestions = topics.reduce(
      (sum, t) => sum + t.questionCount,
      0,
    );

    return {
      examId,
      primarySubjectId,
      totalQuestions,
      isStale,
      topics,
    };
  }

  /**
   * Recompute không chặn flow hiện tại — gọi khi nghiệp vụ chính (publish,
   * add question, ...) đã hoàn tất và mình chỉ cần stats được cập nhật. Lỗi
   * sẽ được log nhưng không throw lên caller.
   *
   * Tránh dùng trong test/CI vì promise không await sẽ leak. Service entrypoint
   * luôn nên là `recompute()` synchronous-await; helper này dành cho hooks
   * sau-commit.
   */
  recomputeSafely(examId: string): void {
    void this.recompute(examId).catch((err) => {
      this.logger.error(
        `recomputeSafely failed for exam=${examId}`,
        err instanceof Error ? err.stack : err,
      );
    });
  }
}

/** Round to 2 decimal places — đủ cho hiển thị "60.00%" và stable PRIMARY KEY conflict-free. */
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
