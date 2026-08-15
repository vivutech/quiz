/**
 * ExamCompositionService — Phase 1 của "Exam Composition Redesign".
 *
 * Trách nhiệm:
 *   - Validate config khớp mode (STATIC / RANDOM_SUBJECT / RANDOM_CURATED)
 *   - Validate section đủ điều kiện publish (đủ pool, mix tổng = count, v.v.)
 *   - Đổi mode = wipe data cũ trong transaction (tránh state lai)
 *   - Sample câu hỏi cho RANDOM_SUBJECT + RANDOM_CURATED tại attempt start
 *
 * Tách khỏi ExamsService vì:
 *   - Logic mode + sample đủ phức tạp để có service riêng
 *   - Attempts service inject để gọi sample logic — không cần kéo full ExamsService
 *   - Test được từng method riêng
 *
 * Xem docs/exam-composition-redesign.md.
 */

import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ExamSectionMode,
  Prisma,
  QuestionDifficulty,
  QuestionType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Shape của difficultyMix lưu Json. Tổng phải khớp với randomCount/pickCount
 * của section. Mỗi key có thể vắng mặt (= 0 câu cho độ khó đó).
 */
export type DifficultyMix = {
  EASY?: number;
  MEDIUM?: number;
  HARD?: number;
};

/**
 * Config admin gửi khi tạo/sửa section. Mỗi mode chỉ dùng các field tương ứng;
 * các field còn lại bị bỏ qua (nhưng tốt nhất là client không gửi).
 */
export type SectionModeConfig = {
  mode: ExamSectionMode;
  // STATIC + CURATED dùng chung
  shuffleOrder?: boolean;
  // RANDOM_CURATED only
  pickCount?: number | null;
  // RANDOM_SUBJECT only
  randomSubjectId?: string | null;
  // RANDOM_CHAPTER only
  randomChapterId?: string | null;
  randomType?: QuestionType | null;
  randomCount?: number | null;
  /**
   * Phase 1 (Level axis) — filter Level TUỲ CHỌN, kết hợp thêm với
   * RANDOM_SUBJECT hoặc RANDOM_CHAPTER (không phải 1 mode riêng).
   * KHÔNG dùng cho STATIC/RANDOM_CURATED (pool đã curate tay).
   */
  randomLevelId?: string | null;
  // Cả 2 random mode (SUBJECT + CHAPTER + CURATED)
  difficultyMix?: DifficultyMix | null;
};

/**
 * Kết quả validation. Errors block publish; warnings KHÔNG block nhưng admin
 * nên đọc + cân nhắc (vd "pool quá nhỏ → câu lặp lại nhiều ở các lượt").
 */
export type ValidationResult =
  | { ok: true; warnings?: string[] }
  | { ok: false; errors: string[]; warnings?: string[] };

/**
 * Phase 6 — Pool depth ratio. Pool nên có ≥ N × randomCount câu để các lượt
 * thi không "uống cạn" pool nhanh. Ngưỡng đơn giản: nếu pool < 3× count →
 * cảnh báo "shallow pool — học viên dễ gặp lại câu giữa các lượt".
 */
const POOL_DEPTH_WARN_RATIO = 3;

@Injectable()
export class ExamCompositionService {
  private readonly logger = new Logger(ExamCompositionService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ──────────────────────────────────────────────────────────────────────
  // VALIDATION
  // ──────────────────────────────────────────────────────────────────────

  /**
   * Validate config gửi từ admin có hợp lệ với mode đã chọn không.
   * Gọi trước khi insert/update section. KHÔNG kiểm pool size — đó là
   * `validateSectionForPublish()` sau khi đã tạo section + gắn câu.
   *
   * Throws BadRequestException nếu invalid (để controller trả 400 sạch).
   */
  validateSectionConfig(config: SectionModeConfig): void {
    const errors: string[] = [];
    const { mode } = config;

    if (mode === ExamSectionMode.STATIC) {
      // STATIC không có config riêng (ngoài shuffleOrder).
      // Không cho gửi nhầm randomSubjectId / pickCount sang STATIC để tránh
      // dữ liệu rác — block sớm.
      if (config.randomSubjectId != null) errors.push('STATIC không dùng randomSubjectId');
      if (config.randomCount != null) errors.push('STATIC không dùng randomCount');
      if (config.randomType != null) errors.push('STATIC không dùng randomType');
      if (config.pickCount != null) errors.push('STATIC không dùng pickCount');
      if (config.difficultyMix != null) errors.push('STATIC không dùng difficultyMix');
      if (config.randomLevelId != null) errors.push('STATIC không dùng randomLevelId');
    } else if (mode === ExamSectionMode.RANDOM_SUBJECT) {
      if (!config.randomSubjectId) {
        errors.push('RANDOM_SUBJECT bắt buộc randomSubjectId');
      }
      if (config.randomCount == null || config.randomCount < 1) {
        errors.push('RANDOM_SUBJECT bắt buộc randomCount ≥ 1');
      }
      if (config.pickCount != null) {
        errors.push('RANDOM_SUBJECT không dùng pickCount (dùng randomCount)');
      }
      if (config.difficultyMix) {
        const sum = sumMix(config.difficultyMix);
        if (sum !== config.randomCount) {
          errors.push(
            `Tổng difficultyMix (${sum}) phải bằng randomCount (${config.randomCount})`,
          );
        }
      }
    } else if (mode === ExamSectionMode.RANDOM_CHAPTER) {
      if (!config.randomChapterId) {
        errors.push('RANDOM_CHAPTER bắt buộc randomChapterId');
      }
      if (config.randomCount == null || config.randomCount < 1) {
        errors.push('RANDOM_CHAPTER bắt buộc randomCount ≥ 1');
      }
      if (config.pickCount != null) {
        errors.push('RANDOM_CHAPTER không dùng pickCount (dùng randomCount)');
      }
      if (config.difficultyMix) {
        const sum = sumMix(config.difficultyMix);
        if (sum !== config.randomCount) {
          errors.push(
            `Tổng difficultyMix (${sum}) phải bằng randomCount (${config.randomCount})`,
          );
        }
      }
    } else if (mode === ExamSectionMode.RANDOM_CURATED) {
      if (config.pickCount == null || config.pickCount < 1) {
        errors.push('RANDOM_CURATED bắt buộc pickCount ≥ 1');
      }
      if (config.randomSubjectId != null) {
        errors.push('RANDOM_CURATED không dùng randomSubjectId');
      }
      if (config.randomCount != null) {
        errors.push('RANDOM_CURATED không dùng randomCount (dùng pickCount)');
      }
      if (config.randomLevelId != null) {
        errors.push('RANDOM_CURATED không dùng randomLevelId (pool đã curate tay)');
      }
      if (config.difficultyMix) {
        const sum = sumMix(config.difficultyMix);
        if (sum !== config.pickCount) {
          errors.push(
            `Tổng difficultyMix (${sum}) phải bằng pickCount (${config.pickCount})`,
          );
        }
      }
    }

    if (errors.length > 0) {
      throw new BadRequestException(
        `Cấu hình section không hợp lệ: ${errors.join('; ')}`,
      );
    }
  }

  /**
   * Validate section ĐỦ điều kiện publish — gọi từ ExamsService.publish()
   * cho từng section. Khác `validateSectionConfig` ở chỗ check pool size,
   * topic existence, đủ câu mỗi bucket độ khó.
   */
  async validateSectionForPublish(sectionId: string): Promise<ValidationResult> {
    const section = await this.prisma.examSection.findUnique({
      where: { id: sectionId },
      include: {
        randomSubject: { select: { id: true, name: true } },
        examQuestions: {
          select: {
            id: true,
            questionId: true,
            question: { select: { difficulty: true } },
          },
        },
      },
    });
    if (!section) {
      return { ok: false, errors: [`Section ${sectionId} không tồn tại`] };
    }

    const errors: string[] = [];
    const warnings: string[] = [];
    const label = `Phần "${section.title}"`;

    if (section.mode === ExamSectionMode.STATIC) {
      const count = section.examQuestions.filter((eq) => eq.questionId).length;
      if (count === 0) {
        errors.push(`${label}: chưa có câu hỏi nào`);
      }
    } else if (section.mode === ExamSectionMode.RANDOM_SUBJECT) {
      if (!section.randomSubjectId || !section.randomSubject) {
        errors.push(`${label}: chưa chọn chủ đề random`);
      }
      if (!section.randomCount || section.randomCount < 1) {
        errors.push(`${label}: chưa set số câu random`);
      }
      if (section.randomSubjectId && section.randomCount) {
        const result = await this.checkTopicPool(section);
        errors.push(...result.errors.map((e) => `${label}: ${e}`));
        warnings.push(...result.warnings.map((w) => `${label}: ${w}`));
      }
    } else if (section.mode === ExamSectionMode.RANDOM_CHAPTER) {
      if (!section.randomChapterId) {
        errors.push(`${label}: chưa chọn chương random`);
      }
      if (!section.randomCount || section.randomCount < 1) {
        errors.push(`${label}: chưa set số câu random`);
      }
      if (section.randomChapterId && section.randomCount) {
        const result = await this.checkChapterPool(section);
        errors.push(...result.errors.map((e) => `${label}: ${e}`));
        warnings.push(...result.warnings.map((w) => `${label}: ${w}`));
      }
    } else if (section.mode === ExamSectionMode.RANDOM_CURATED) {
      if (!section.pickCount || section.pickCount < 1) {
        errors.push(`${label}: chưa set số câu lấy ra (pickCount)`);
      }
      const candidates = section.examQuestions.filter((eq) => eq.questionId);
      if (section.pickCount && candidates.length < section.pickCount) {
        errors.push(
          `${label}: pool chỉ có ${candidates.length} câu, cần ≥ ${section.pickCount}`,
        );
      } else if (
        section.pickCount &&
        candidates.length < section.pickCount * POOL_DEPTH_WARN_RATIO
      ) {
        warnings.push(
          `${label}: pool ${candidates.length} câu / lấy ${section.pickCount} → ratio thấp, học viên dễ gặp lại câu giữa các lượt.`,
        );
      }
      if (section.difficultyMix && section.pickCount) {
        const result = checkCuratedPoolMix(
          candidates,
          section.difficultyMix as DifficultyMix,
        );
        errors.push(...result.map((e) => `${label}: ${e}`));
      }
    }

    if (errors.length === 0) {
      return warnings.length > 0 ? { ok: true, warnings } : { ok: true };
    }
    return { ok: false, errors, warnings: warnings.length > 0 ? warnings : undefined };
  }

  /**
   * Validate toàn bộ đề có thể publish — chạy `validateSectionForPublish`
   * trên mọi section + chính exam (≥ 1 section, có question/topic, etc).
   *
   * Returns aggregated errors hoặc { ok: true }.
   */
  async validateExamForPublish(examId: string): Promise<ValidationResult> {
    const sections = await this.prisma.examSection.findMany({
      where: { examId },
      select: { id: true },
      orderBy: { orderIndex: 'asc' },
    });

    if (sections.length === 0) {
      return { ok: false, errors: ['Đề chưa có phần thi nào'] };
    }

    const allErrors: string[] = [];
    const allWarnings: string[] = [];
    for (const s of sections) {
      const result = await this.validateSectionForPublish(s.id);
      if (!result.ok) allErrors.push(...result.errors);
      if (result.warnings) allWarnings.push(...result.warnings);
    }

    // Phase 3 (Level axis) — Đề LEVEL_ASSESSMENT bắt buộc gán ≥1 khoá học VÀ
    // mỗi khoá đó đã cấu hình đủ CourseLevelBand (thang điểm→Level), nếu
    // không LevelAssessmentService.applyResult() sẽ không có band để so.
    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      select: { type: true, examCourses: { select: { courseId: true } } },
    });
    if (exam?.type === 'LEVEL_ASSESSMENT') {
      if (exam.examCourses.length === 0) {
        allErrors.push(
          'Đề Kiểm tra Level phải gán ít nhất 1 khoá học (để biết dùng thang điểm→Level của khoá nào)',
        );
      } else {
        const bandCounts = await this.prisma.courseLevelBand.groupBy({
          by: ['courseId'],
          where: { courseId: { in: exam.examCourses.map((c) => c.courseId) } },
          _count: { _all: true },
        });
        const coursesWithBand = new Set(bandCounts.map((b) => b.courseId));
        const missing = exam.examCourses.filter((c) => !coursesWithBand.has(c.courseId));
        if (missing.length > 0) {
          const courses = await this.prisma.course.findMany({
            where: { id: { in: missing.map((c) => c.courseId) } },
            select: { name: true },
          });
          allErrors.push(
            `Khoá "${courses.map((c) => c.name).join(', ')}" chưa cấu hình thang điểm→Level — vào tab Level của khoá để cấu hình trước khi publish đề Kiểm tra Level`,
          );
        }
      }
    }

    if (allErrors.length === 0) {
      return allWarnings.length > 0 ? { ok: true, warnings: allWarnings } : { ok: true };
    }
    return {
      ok: false,
      errors: allErrors,
      warnings: allWarnings.length > 0 ? allWarnings : undefined,
    };
  }

  // ──────────────────────────────────────────────────────────────────────
  // QUESTION COUNT HELPERS
  // ──────────────────────────────────────────────────────────────────────

  /**
   * Đếm "số câu kỳ vọng" mỗi lượt thi cho 1 đề. Đây là count đúng để hiển thị
   * UI / báo cáo / contest detail, vì:
   *
   *   - STATIC sections           → count = số ExamQuestion(questionId) trong section
   *   - RANDOM_SUBJECT sections     → count = section.randomCount (sample từ Question table)
   *   - RANDOM_CURATED sections   → count = section.pickCount   (sample từ candidates)
   *
   * `_count.examQuestions` của Prisma chỉ trả tổng ExamQuestion rows,
   * không hiểu RANDOM_SUBJECT (0 row) và over-counts RANDOM_CURATED (toàn bộ
   * pool thay vì pickCount). Helper này là source-of-truth.
   */
  async expectedQuestionCount(examId: string): Promise<number> {
    const sections = await this.prisma.examSection.findMany({
      where: { examId },
      select: {
        id: true,
        mode: true,
        pickCount: true,
        randomCount: true,
        _count: { select: { examQuestions: true } },
      },
    });
    let total = 0;
    for (const s of sections) {
      if (s.mode === ExamSectionMode.STATIC) {
        total += s._count.examQuestions;
      } else if (s.mode === ExamSectionMode.RANDOM_SUBJECT) {
        total += s.randomCount ?? 0;
      } else if (s.mode === ExamSectionMode.RANDOM_CHAPTER) {
        total += s.randomCount ?? 0;
      } else if (s.mode === ExamSectionMode.RANDOM_CURATED) {
        total += s.pickCount ?? 0;
      }
    }
    return total;
  }

  /**
   * Bulk variant: trả về Map<examId, count> cho list đề. Tránh N+1 ở exam list
   * endpoints (CMS list, contest list, my-exams, learn/exams page).
   */
  async expectedQuestionCountBulk(
    examIds: string[],
  ): Promise<Map<string, number>> {
    if (!examIds.length) return new Map();
    const sections = await this.prisma.examSection.findMany({
      where: { examId: { in: examIds } },
      select: {
        examId: true,
        mode: true,
        pickCount: true,
        randomCount: true,
        _count: { select: { examQuestions: true } },
      },
    });
    const out = new Map<string, number>();
    for (const id of examIds) out.set(id, 0);
    for (const s of sections) {
      const cur = out.get(s.examId) ?? 0;
      let add = 0;
      if (s.mode === ExamSectionMode.STATIC) add = s._count.examQuestions;
      else if (s.mode === ExamSectionMode.RANDOM_SUBJECT) add = s.randomCount ?? 0;
      else if (s.mode === ExamSectionMode.RANDOM_CHAPTER) add = s.randomCount ?? 0;
      else if (s.mode === ExamSectionMode.RANDOM_CURATED) add = s.pickCount ?? 0;
      out.set(s.examId, cur + add);
    }
    return out;
  }

  // ──────────────────────────────────────────────────────────────────────
  // MUTATION HELPERS
  // ──────────────────────────────────────────────────────────────────────

  /**
   * Đổi mode của section — wipe data cũ + set field mới trong transaction.
   * Caller PHẢI confirm với user trước khi gọi (sẽ xoá dữ liệu).
   *
   * Quy tắc wipe:
   *   - Đổi sang STATIC hoặc RANDOM_CURATED  → giữ ExamQuestion rows
   *     (admin sẽ thấy candidates cũ, có thể xoá thủ công nếu muốn)
   *   - Đổi sang RANDOM_SUBJECT                → xoá toàn bộ ExamQuestion rows
   *     (RANDOM_SUBJECT không dùng pool tĩnh)
   *   - Random config (randomSubjectId, etc.)  → wipe khi rời RANDOM_SUBJECT
   *   - difficultyMix                         → wipe khi rời 2 random mode
   */
  async updateSectionMode(
    sectionId: string,
    newConfig: SectionModeConfig,
  ): Promise<void> {
    this.validateSectionConfig(newConfig);

    const section = await this.prisma.examSection.findUnique({
      where: { id: sectionId },
      select: { id: true, mode: true },
    });
    if (!section) {
      throw new NotFoundException('Không tìm thấy phần thi');
    }

    const oldMode = section.mode;
    const newMode = newConfig.mode;

    await this.prisma.$transaction(async (tx) => {
      // Wipe ExamQuestion khi đổi sang RANDOM_SUBJECT hoặc RANDOM_CHAPTER (sample tại runtime)
      const isRandomDynamic = (m: ExamSectionMode) =>
        m === ExamSectionMode.RANDOM_SUBJECT || m === ExamSectionMode.RANDOM_CHAPTER;
      if (isRandomDynamic(newMode) && !isRandomDynamic(oldMode)) {
        await tx.examQuestion.deleteMany({ where: { sectionId } });
      }

      // Build update payload — clear field không thuộc mode mới
      const data: Prisma.ExamSectionUpdateInput = {
        mode: newMode,
        shuffleOrder: newConfig.shuffleOrder ?? false,
        // RANDOM_CURATED: keep pickCount; others: null
        pickCount:
          newMode === ExamSectionMode.RANDOM_CURATED
            ? newConfig.pickCount ?? null
            : null,
        // RANDOM_SUBJECT + RANDOM_CHAPTER share randomCount + randomType
        randomCount: isRandomDynamic(newMode) ? newConfig.randomCount ?? null : null,
        randomType: isRandomDynamic(newMode) ? newConfig.randomType ?? null : null,
        randomSubject:
          newMode === ExamSectionMode.RANDOM_SUBJECT && newConfig.randomSubjectId
            ? { connect: { id: newConfig.randomSubjectId } }
            : { disconnect: true },
        randomChapter:
          newMode === ExamSectionMode.RANDOM_CHAPTER && newConfig.randomChapterId
            ? { connect: { id: newConfig.randomChapterId } }
            : { disconnect: true },
        // Phase 1 (Level axis) — filter tuỳ chọn, chỉ giữ khi rơi vào 1 trong 2
        // random mode VÀ admin có gửi. Mọi trường hợp khác disconnect (STATIC/
        // RANDOM_CURATED không dùng; đổi mode mà không gửi lại = bỏ filter cũ).
        randomLevel: isRandomDynamic(newMode) && newConfig.randomLevelId
          ? { connect: { id: newConfig.randomLevelId } }
          : { disconnect: true },
        // difficultyMix: chỉ giữ ở random mode
        difficultyMix:
          (isRandomDynamic(newMode) || newMode === ExamSectionMode.RANDOM_CURATED) &&
          newConfig.difficultyMix
            ? (newConfig.difficultyMix as Prisma.InputJsonValue)
            : Prisma.JsonNull,
      };

      await tx.examSection.update({ where: { id: sectionId }, data });
    });

    this.logger.log(
      `updateSectionMode: section=${sectionId} ${oldMode} → ${newMode}`,
    );
  }

  // ──────────────────────────────────────────────────────────────────────
  // SAMPLING (gọi từ attempts.service tại attempt start)
  // ──────────────────────────────────────────────────────────────────────

  /**
   * Sample câu hỏi cho 1 section khi học viên start attempt.
   * Returns array of question IDs theo thứ tự (đã shuffle nếu cần).
   *
   * - STATIC: trả ExamQuestion theo orderIndex (shuffle nếu shuffleOrder)
   * - RANDOM_SUBJECT: query Question table, sample theo difficultyMix nếu có
   * - RANDOM_CURATED: bucket ExamQuestion theo difficulty, sample
   */
  async sampleQuestionsForAttempt(sectionId: string): Promise<string[]> {
    const section = await this.prisma.examSection.findUnique({
      where: { id: sectionId },
      include: {
        examQuestions: {
          orderBy: { orderIndex: 'asc' },
          select: {
            questionId: true,
            question: { select: { difficulty: true } },
          },
        },
      },
    });
    if (!section) {
      throw new NotFoundException(`Section ${sectionId} không tồn tại`);
    }

    if (section.mode === ExamSectionMode.STATIC) {
      const ids = section.examQuestions
        .map((eq) => eq.questionId)
        .filter((id): id is string => Boolean(id));
      return section.shuffleOrder ? shuffle(ids) : ids;
    }

    if (section.mode === ExamSectionMode.RANDOM_CURATED) {
      const candidates = section.examQuestions
        .filter((eq) => eq.questionId)
        .map((eq) => ({
          id: eq.questionId as string,
          difficulty: eq.question?.difficulty ?? null,
        }));

      const pickCount = section.pickCount ?? candidates.length;
      const mix = section.difficultyMix as DifficultyMix | null;

      if (mix) {
        return shuffle(sampleByMix(candidates, mix));
      }
      return shuffle(sampleN(candidates.map((c) => c.id), pickCount));
    }

    if (section.mode === ExamSectionMode.RANDOM_SUBJECT) {
      if (!section.randomSubjectId || !section.randomCount) {
        throw new BadRequestException(
          `Section "${section.title}" chưa cấu hình đủ random`,
        );
      }
      const baseWhere: Prisma.QuestionWhereInput = {
        // subject derive qua chapter chain
        chapter: { subjectId: section.randomSubjectId },
        // Phase 5 — chỉ sample câu APPROVED. RETIRED/DRAFT/IN_REVIEW bị loại
        // để chống lộ đề + chất lượng (câu chưa duyệt không xuất hiện).
        lifecycleState: 'APPROVED',
        ...(section.randomType && { type: section.randomType }),
        // Phase 1 (Level axis) — filter tuỳ chọn, null = không lọc theo Level
        ...(section.randomLevelId && { levelId: section.randomLevelId }),
      };

      const mix = section.difficultyMix as DifficultyMix | null;
      if (mix) {
        return shuffle(await this.sampleTopicByMix(baseWhere, mix));
      }

      const candidates = await this.prisma.question.findMany({
        where: baseWhere,
        select: { id: true },
      });
      return shuffle(sampleN(candidates.map((c) => c.id), section.randomCount));
    }

    if (section.mode === ExamSectionMode.RANDOM_CHAPTER) {
      if (!section.randomChapterId || !section.randomCount) {
        throw new BadRequestException(
          `Section "${section.title}" chưa cấu hình đủ random (chapter)`,
        );
      }
      const baseWhere: Prisma.QuestionWhereInput = {
        chapterId: section.randomChapterId,
        lifecycleState: 'APPROVED',
        ...(section.randomType && { type: section.randomType }),
        ...(section.randomLevelId && { levelId: section.randomLevelId }),
      };

      const mix = section.difficultyMix as DifficultyMix | null;
      if (mix) {
        return shuffle(await this.sampleTopicByMix(baseWhere, mix));
      }

      const candidates = await this.prisma.question.findMany({
        where: baseWhere,
        select: { id: true },
      });
      return shuffle(sampleN(candidates.map((c) => c.id), section.randomCount));
    }

    return [];
  }

  // ──────────────────────────────────────────────────────────────────────
  // PRIVATE HELPERS
  // ──────────────────────────────────────────────────────────────────────

  /**
   * Check pool topic có đủ câu cho mix / count yêu cầu.
   * Trả về { errors, warnings } — errors block publish, warnings là soft signal.
   */
  private async checkTopicPool(section: {
    title: string;
    randomSubjectId: string | null;
    randomType: QuestionType | null;
    randomCount: number | null;
    randomLevelId?: string | null;
    difficultyMix: Prisma.JsonValue;
  }): Promise<{ errors: string[]; warnings: string[] }> {
    const errors: string[] = [];
    const warnings: string[] = [];
    const baseWhere: Prisma.QuestionWhereInput = {
      // subject derive qua chapter chain
      chapter: { subjectId: section.randomSubjectId! },
      // Phase 5 — pool check chỉ đếm câu APPROVED (cùng filter với sample)
      lifecycleState: 'APPROVED',
      ...(section.randomType && { type: section.randomType }),
      ...(section.randomLevelId && { levelId: section.randomLevelId }),
    };

    const mix = section.difficultyMix as DifficultyMix | null;
    if (mix) {
      // Check từng bucket độ khó
      for (const d of ['EASY', 'MEDIUM', 'HARD'] as const) {
        const required = mix[d] ?? 0;
        if (required <= 0) continue;
        const available = await this.prisma.question.count({
          where: { ...baseWhere, difficulty: d as QuestionDifficulty },
        });
        if (available < required) {
          errors.push(
            `Topic chỉ có ${available} câu ${d}, cần ${required}`,
          );
        } else if (available < required * POOL_DEPTH_WARN_RATIO) {
          // Phase 6 — shallow pool warning
          warnings.push(
            `Topic có ${available} câu ${d} (≥${required} đủ publish), nhưng < ${required * POOL_DEPTH_WARN_RATIO} → học viên dễ gặp lại câu ${d} giữa các lượt thi.`,
          );
        }
      }
    } else {
      const total = await this.prisma.question.count({ where: baseWhere });
      if (total < section.randomCount!) {
        errors.push(
          `Topic chỉ có ${total} câu khớp filter, đề yêu cầu ${section.randomCount}`,
        );
      } else if (total < section.randomCount! * POOL_DEPTH_WARN_RATIO) {
        // Phase 6 — shallow pool warning
        warnings.push(
          `Topic có ${total} câu khớp filter (đủ ${section.randomCount} cho publish), nhưng < ${section.randomCount! * POOL_DEPTH_WARN_RATIO} câu → các lượt thi sẽ overlap nhiều câu nhau (chống gian lận yếu).`,
        );
      }
    }
    return { errors, warnings };
  }

  /**
   * Pool check cho RANDOM_CHAPTER — tương tự checkTopicPool nhưng filter theo
   * chapterId thay vì topicId.
   */
  private async checkChapterPool(section: {
    title: string;
    randomChapterId: string | null;
    randomType: QuestionType | null;
    randomCount: number | null;
    randomLevelId?: string | null;
    difficultyMix: Prisma.JsonValue;
  }): Promise<{ errors: string[]; warnings: string[] }> {
    const errors: string[] = [];
    const warnings: string[] = [];
    const baseWhere: Prisma.QuestionWhereInput = {
      chapterId: section.randomChapterId!,
      lifecycleState: 'APPROVED',
      ...(section.randomType && { type: section.randomType }),
      ...(section.randomLevelId && { levelId: section.randomLevelId }),
    };

    const mix = section.difficultyMix as DifficultyMix | null;
    if (mix) {
      for (const d of ['EASY', 'MEDIUM', 'HARD'] as const) {
        const required = mix[d] ?? 0;
        if (required <= 0) continue;
        const available = await this.prisma.question.count({
          where: { ...baseWhere, difficulty: d as QuestionDifficulty },
        });
        if (available < required) {
          errors.push(`Chương chỉ có ${available} câu ${d}, cần ${required}`);
        } else if (available < required * POOL_DEPTH_WARN_RATIO) {
          warnings.push(
            `Chương có ${available} câu ${d} (≥${required} đủ publish), nhưng < ${required * POOL_DEPTH_WARN_RATIO} → học viên dễ gặp lại câu ${d}.`,
          );
        }
      }
    } else {
      const total = await this.prisma.question.count({ where: baseWhere });
      if (total < section.randomCount!) {
        errors.push(
          `Chương chỉ có ${total} câu khớp filter, đề yêu cầu ${section.randomCount}`,
        );
      } else if (total < section.randomCount! * POOL_DEPTH_WARN_RATIO) {
        warnings.push(
          `Chương có ${total} câu khớp filter (đủ ${section.randomCount} cho publish), nhưng < ${section.randomCount! * POOL_DEPTH_WARN_RATIO} → các lượt thi sẽ overlap.`,
        );
      }
    }
    return { errors, warnings };
  }

  /** Sample từ Question table theo mix — query 3 lần, mỗi bucket một độ khó. */
  private async sampleTopicByMix(
    baseWhere: Prisma.QuestionWhereInput,
    mix: DifficultyMix,
  ): Promise<string[]> {
    const result: string[] = [];
    for (const d of ['EASY', 'MEDIUM', 'HARD'] as const) {
      const count = mix[d] ?? 0;
      if (count <= 0) continue;
      const candidates = await this.prisma.question.findMany({
        where: { ...baseWhere, difficulty: d as QuestionDifficulty },
        select: { id: true },
      });
      result.push(...sampleN(candidates.map((c) => c.id), count));
    }
    return result;
  }
}

// ──────────────────────────────────────────────────────────────────────────
// FREE FUNCTIONS
// ──────────────────────────────────────────────────────────────────────────

/** Tổng số câu trong difficultyMix object. */
function sumMix(mix: DifficultyMix): number {
  return (mix.EASY ?? 0) + (mix.MEDIUM ?? 0) + (mix.HARD ?? 0);
}

/** Fisher-Yates shuffle (in-place trên copy). */
function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Lấy ngẫu nhiên N item từ mảng. Nếu N >= length thì shuffle hết. */
function sampleN<T>(arr: T[], n: number): T[] {
  if (n >= arr.length) return shuffle(arr);
  return shuffle(arr).slice(0, n);
}

/**
 * Sample theo mix từ mảng candidates đã có difficulty.
 * Group → sample → flat → caller shuffle final.
 */
function sampleByMix(
  candidates: { id: string; difficulty: QuestionDifficulty | null }[],
  mix: DifficultyMix,
): string[] {
  const buckets: Record<string, string[]> = { EASY: [], MEDIUM: [], HARD: [] };
  for (const c of candidates) {
    if (c.difficulty) buckets[c.difficulty].push(c.id);
  }
  const result: string[] = [];
  for (const d of ['EASY', 'MEDIUM', 'HARD'] as const) {
    const want = mix[d] ?? 0;
    if (want > 0) result.push(...sampleN(buckets[d], want));
  }
  return result;
}

/**
 * Validate pool curated có đủ câu mỗi bucket độ khó cho mix yêu cầu.
 */
function checkCuratedPoolMix(
  candidates: {
    questionId: string | null;
    question: { difficulty: QuestionDifficulty } | null;
  }[],
  mix: DifficultyMix,
): string[] {
  const errors: string[] = [];
  const buckets: Record<string, number> = { EASY: 0, MEDIUM: 0, HARD: 0 };
  for (const c of candidates) {
    if (c.question?.difficulty) buckets[c.question.difficulty] += 1;
  }
  for (const d of ['EASY', 'MEDIUM', 'HARD'] as const) {
    const required = mix[d] ?? 0;
    if (required > 0 && buckets[d] < required) {
      errors.push(
        `pool chỉ có ${buckets[d]} câu ${d}, mix yêu cầu ${required}`,
      );
    }
  }
  return errors;
}
