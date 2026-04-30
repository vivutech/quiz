/**
 * ExamTopicStatsService — Phase A của "Đề thi ↔ Chủ đề".
 *
 * Trách nhiệm duy nhất: tính lại phân bổ topic của một đề thi và
 * upsert vào bảng `exam_topic_stats`. Đồng thời tự auto-pick
 * `Exam.primaryTopicId` nếu admin chưa chọn thủ công.
 *
 * Tại sao cần một service riêng (không nhét vào ExamsService):
 *   - ExamsService và QuestionsService đều cần gọi recompute.
 *   - Tách module hoá rạch ròi: service này không biết gì về publish flow,
 *     notifications, contest — chỉ làm 1 việc.
 *   - Backfill CLI có thể import standalone.
 *
 * Quy tắc auto-pick primaryTopicId (xem docs/exam-topic-architecture.md §G):
 *   - Top topic ≥ 40% → primaryTopicId = top topic.
 *   - Dưới 40% → đề tổng hợp (mix), primaryTopicId = NULL.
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
  topicStats: { topicId: string; questionCount: number; sharePct: number }[];
  primaryTopicId: string | null;
  primaryAutoPicked: boolean;
};

@Injectable()
export class ExamTopicStatsService {
  private readonly logger = new Logger(ExamTopicStatsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Tính lại phân bổ topic cho một đề + upsert vào exam_topic_stats.
   *
   * Đi qua hai con đường:
   *   1. Slot trực tiếp:  ExamQuestion.questionId → Question.topicId
   *   2. Slot pool random: ExamQuestion.groupId → ExamQuestionGroupMember.questionId → Question.topicId
   *      Mỗi slot pool đếm theo `pickCount` thay vì số member, vì khi học viên
   *      làm bài chỉ rút ra `pickCount` câu trong nhóm. Để ước lượng phân bổ,
   *      mỗi member góp `pickCount / |members|` đơn vị "câu kỳ vọng".
   *
   * Toàn bộ logic chạy trong một transaction để tránh state nửa vời nếu DB hỏng.
   */
  async recompute(
    examId: string,
    options: RecomputeOptions = {},
  ): Promise<RecomputeResult> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Lấy snapshot toàn bộ slot của đề + thông tin group/member
      const slots = await tx.examQuestion.findMany({
        where: { examId },
        select: {
          id: true,
          questionId: true,
          groupId: true,
          question: { select: { topicId: true } },
          group: {
            select: {
              pickCount: true,
              members: { select: { question: { select: { topicId: true } } } },
            },
          },
        },
      });

      // 2. Tính trọng số "câu kỳ vọng" cho từng topic
      const topicWeights = new Map<string, number>();
      let totalWeight = 0;

      for (const slot of slots) {
        if (slot.questionId && slot.question?.topicId) {
          // Slot trực tiếp — đếm 1 đơn vị
          topicWeights.set(
            slot.question.topicId,
            (topicWeights.get(slot.question.topicId) ?? 0) + 1,
          );
          totalWeight += 1;
        } else if (slot.groupId && slot.group) {
          const members = slot.group.members;
          if (members.length === 0) continue;
          const pick = Math.max(1, slot.group.pickCount);
          const perMember = pick / members.length;
          for (const m of members) {
            const tid = m.question?.topicId;
            if (!tid) continue;
            topicWeights.set(tid, (topicWeights.get(tid) ?? 0) + perMember);
            totalWeight += perMember;
          }
        }
      }

      // 3. Convert weights → sharePct & questionCount, build upsert plan
      const topicStats: RecomputeResult['topicStats'] = [];
      if (totalWeight > 0) {
        for (const [topicId, weight] of topicWeights) {
          topicStats.push({
            topicId,
            questionCount: Math.round(weight),
            sharePct: round2((weight / totalWeight) * 100),
          });
        }
      }

      // 4. Wipe stale stats trước, sau đó insert lại — đơn giản hơn diff/upsert
      //    và an toàn vì recompute luôn chạy trong transaction.
      await tx.examTopicStat.deleteMany({ where: { examId } });
      if (topicStats.length > 0) {
        await tx.examTopicStat.createMany({
          data: topicStats.map((s) => ({
            examId,
            topicId: s.topicId,
            questionCount: s.questionCount,
            sharePct: new Prisma.Decimal(s.sharePct),
          })),
        });
      }

      // 5. Auto-pick primaryTopicId nếu admin chưa set (hoặc resetManualPrimary)
      const exam = await tx.exam.findUnique({
        where: { id: examId },
        select: { primaryTopicId: true },
      });
      if (!exam) {
        // Đề bị xoá song song — không sao, stats đã wipe ở bước 4
        return {
          examId,
          totalQuestions: Math.round(totalWeight),
          topicStats,
          primaryTopicId: null,
          primaryAutoPicked: false,
        };
      }

      let primaryTopicId: string | null = exam.primaryTopicId;
      let primaryAutoPicked = false;

      const shouldAutoPick = !exam.primaryTopicId || options.resetManualPrimary;

      if (shouldAutoPick) {
        const topByShare = [...topicStats].sort(
          (a, b) => b.sharePct - a.sharePct,
        );
        const top = topByShare[0];
        const newPrimary =
          top && top.sharePct >= PRIMARY_AUTO_PICK_THRESHOLD_PCT
            ? top.topicId
            : null;
        if (newPrimary !== exam.primaryTopicId) {
          await tx.exam.update({
            where: { id: examId },
            data: { primaryTopicId: newPrimary },
          });
        }
        primaryTopicId = newPrimary;
        primaryAutoPicked = true;
      } else if (exam.primaryTopicId) {
        // Admin đã set primary — chỉ kiểm tra xem topic đó còn xuất hiện trong
        // đề không. Nếu admin đã xoá hết câu thuộc topic đó → reset về null
        // để FE không hiển thị "đề chính của chủ đề X" trong khi đề chẳng còn
        // câu nào của X.
        const stillPresent = topicStats.some(
          (s) => s.topicId === exam.primaryTopicId,
        );
        if (!stillPresent) {
          await tx.exam.update({
            where: { id: examId },
            data: { primaryTopicId: null },
          });
          primaryTopicId = null;
          primaryAutoPicked = true;
        }
      }

      return {
        examId,
        totalQuestions: Math.round(totalWeight),
        topicStats,
        primaryTopicId,
        primaryAutoPicked,
      };
    });
  }

  /**
   * Helper nội bộ — fetch stats kèm topic + category metadata. Dùng 2 lần
   * trong getDistribution (lần 1 thông thường, lần 2 sau recompute nếu stale).
   */
  private fetchStatsWithTopic(examId: string) {
    return this.prisma.examTopicStat.findMany({
      where: { examId },
      orderBy: { sharePct: 'desc' },
      include: {
        topic: {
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
   * QuestionsService.update() khi `topicId` đổi. Walks qua cả group members
   * (member có thể nằm trong nhiều group, mỗi group có thể được nhiều slot
   * trỏ tới — đề bị ảnh hưởng = union của hai nhánh).
   */
  async recomputeForQuestion(questionId: string): Promise<string[]> {
    const directExamIds = await this.prisma.examQuestion.findMany({
      where: { questionId },
      select: { examId: true },
      distinct: ['examId'],
    });

    const groupExamIds = await this.prisma.examQuestion.findMany({
      where: {
        groupId: { not: null },
        group: { members: { some: { questionId } } },
      },
      select: { examId: true },
      distinct: ['examId'],
    });

    const examIds = Array.from(
      new Set([
        ...directExamIds.map((e) => e.examId),
        ...groupExamIds.map((e) => e.examId),
      ]),
    );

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
    primaryTopicId: string | null;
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
      select: { id: true, primaryTopicId: true },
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
      select: { primaryTopicId: true },
    });
    const primaryTopicId = after?.primaryTopicId ?? null;

    const topics = stats.map((s) => ({
      topicId: s.topicId,
      name: s.topic.name,
      slug: s.topic.slug,
      categoryId: s.topic.categoryId,
      categoryName: s.topic.category.name,
      questionCount: s.questionCount,
      sharePct: Number(s.sharePct), // Decimal → number cho JSON
      isPrimary: s.topicId === primaryTopicId,
    }));

    const totalQuestions = topics.reduce(
      (sum, t) => sum + t.questionCount,
      0,
    );

    return {
      examId,
      primaryTopicId,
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
