import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, QuestionType } from '@prisma/client';
import { AiGradingService, type AiProviderName } from '../ai-grading/ai-grading.service';
import { sanitizeRichHtml } from '../common/utils/sanitize-rich-html.util';
import { fingerprintQuestion, stripHtmlLite } from '../questions/duplicates.util';
import {
  buildAutoSourceQuestionIdPrefix,
  nextAutoSourceQuestionIdFromExisting,
  normalizeTopicCodeForQuestionId,
} from '../questions/source-question-id.util';
import { PrismaService } from '../prisma/prisma.service';
import { AiAnswerVerifierService } from './ai-answer-verifier.service';

interface VariantPayload {
  content: string;
  options?: unknown;
  correctAnswer?: unknown;
  sampleAnswer?: string;
  explanation?: string;
}

export interface GenerateVariantsResult {
  createdCount: number;
  questionIds: string[];
  skipped: { reason: string }[];
}

const DAILY_CAP_ENV = 'AI_AUTHORING_DAILY_CAP';
const DEFAULT_DAILY_CAP = 200;

/**
 * Phase 5 (AI authoring) — sinh biến thể từ 1 câu hỏi gốc đã APPROVED.
 * Biến thể GIỮ core-concept + dữ kiện nghiệp vụ/số liệu, chỉ diễn đạt lại
 * câu chữ/lựa chọn. Bản ghi mới kế thừa chapterId/levelId/difficulty/type/tags
 * từ câu gốc, `origin=AI_GENERATED`, `lifecycleState=IN_REVIEW` (vào thẳng
 * hàng đợi duyệt — KHÔNG bao giờ APPROVED thẳng).
 *
 * Ngay sau khi tạo, chạy verify Lớp 1 (AiAnswerVerifierService) để gắn kèm
 * kết quả đối chiếu cho hàng đợi duyệt tham khảo.
 */
@Injectable()
export class QuestionVariantGeneratorService {
  private readonly logger = new Logger(QuestionVariantGeneratorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiGrading: AiGradingService,
    private readonly verifier: AiAnswerVerifierService,
  ) {}

  async generateVariants(
    questionId: string,
    count: number,
    provider?: AiProviderName,
  ): Promise<GenerateVariantsResult> {
    const original = await this.prisma.question.findUnique({
      where: { id: questionId },
      include: {
        chapter: { select: { id: true, subjectId: true, subject: { select: { code: true } } } },
        questionTags: { select: { tagId: true } },
      },
    });
    if (!original) throw new NotFoundException('Không tìm thấy câu hỏi gốc');
    if (original.lifecycleState !== 'APPROVED') {
      throw new BadRequestException(
        'Chỉ sinh biến thể từ câu hỏi đã APPROVED (đảm bảo câu gốc đã qua kiểm duyệt).',
      );
    }

    await this.assertDailyCapNotExceeded(count);

    const questionIds: string[] = [];
    const skipped: { reason: string }[] = [];

    for (let i = 0; i < count; i++) {
      try {
        const created = await this.generateOne(original, provider);
        if (created) {
          questionIds.push(created);
        } else {
          skipped.push({ reason: 'Trùng với câu đã có trong kho (fingerprint) — đã bỏ qua' });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Sinh biến thể #${i + 1} cho câu ${questionId} thất bại: ${msg}`);
        skipped.push({ reason: msg });
      }
    }

    return { createdCount: questionIds.length, questionIds, skipped };
  }

  private async assertDailyCapNotExceeded(count: number): Promise<void> {
    const dailyCap = Number(process.env[DAILY_CAP_ENV]) || DEFAULT_DAILY_CAP;
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const usedToday = await this.prisma.question.count({
      where: { origin: 'AI_GENERATED', createdAt: { gte: startOfDay } },
    });
    if (usedToday + count > dailyCap) {
      throw new BadRequestException(
        `Đã đạt giới hạn sinh câu hỏi AI hôm nay (${usedToday}/${dailyCap}). Thử lại vào ngày mai hoặc chỉnh ${DAILY_CAP_ENV}.`,
      );
    }
  }

  private async generateOne(
    original: Prisma.QuestionGetPayload<{
      include: {
        chapter: { select: { id: true; subjectId: true; subject: { select: { code: true } } } };
        questionTags: { select: { tagId: true } };
      };
    }>,
    provider?: AiProviderName,
  ): Promise<string | null> {
    const prompt = this.buildVariantPrompt(original);
    const { data: variant } = await this.aiGrading.completeJson<VariantPayload>(prompt, {
      provider,
      parse: (raw) => this.parseVariantResponse(raw, original.type),
    });

    // Chống trùng — fingerprint nội dung+lựa chọn so với các câu cùng chapter
    // (bao gồm cả câu gốc). Không quét toàn kho (tốn kém) — trùng thật thường
    // trùng ngay trong cùng phạm vi chương vì AI dùng chung ngữ cảnh câu gốc.
    const fp = fingerprintQuestion(variant.content, variant.options);
    const siblings = await this.prisma.question.findMany({
      where: { chapterId: original.chapterId },
      select: { content: true, options: true },
    });
    const isDuplicate = siblings.some(
      (s) => fingerprintQuestion(s.content, s.options) === fp,
    );
    if (isDuplicate) return null;

    const sourceQuestionId = await this.nextSourceQuestionId(original.chapter.subject?.code, original.type);

    const created = await this.prisma.question.create({
      data: {
        type: original.type,
        chapter: { connect: { id: original.chapterId } },
        content: sanitizeRichHtml(variant.content),
        sourceQuestionId,
        difficulty: original.difficulty,
        level: original.levelId ? { connect: { id: original.levelId } } : undefined,
        options: variant.options !== undefined ? (variant.options as Prisma.InputJsonValue) : undefined,
        correctAnswer:
          variant.correctAnswer !== undefined ? (variant.correctAnswer as Prisma.InputJsonValue) : undefined,
        sampleAnswer: variant.sampleAnswer ?? null,
        gradingRubric: original.gradingRubric ?? undefined,
        explanation: variant.explanation ? sanitizeRichHtml(variant.explanation) : null,
        origin: 'AI_GENERATED',
        parentQuestion: { connect: { id: original.id } },
        lifecycleState: 'IN_REVIEW',
        questionTags: original.questionTags.length
          ? { create: original.questionTags.map((t) => ({ tagId: t.tagId })) }
          : undefined,
      },
      select: { id: true },
    });

    // Verify Lớp 1 ngay sau khi tạo — best-effort, không chặn kết quả tạo câu
    // nếu verify lỗi (network/provider) — hàng đợi vẫn thấy câu, chỉ thiếu badge.
    try {
      await this.verifier.verify(created.id, provider);
    } catch (err) {
      this.logger.warn(
        `Verify Lớp 1 lỗi cho câu vừa sinh ${created.id}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    return created.id;
  }

  private async nextSourceQuestionId(subjectCode: string | null | undefined, type: QuestionType): Promise<string | null> {
    if (!subjectCode?.trim()) return null;
    const tc = normalizeTopicCodeForQuestionId(subjectCode);
    const prefix = buildAutoSourceQuestionIdPrefix(tc, type);
    const existing = await this.prisma.question.findMany({
      where: { sourceQuestionId: { startsWith: prefix } },
      select: { sourceQuestionId: true },
    });
    try {
      return nextAutoSourceQuestionIdFromExisting(prefix, existing.map((r) => r.sourceQuestionId));
    } catch {
      return null;
    }
  }

  private buildVariantPrompt(original: { type: QuestionType; content: string; options: unknown; correctAnswer: unknown; sampleAnswer: string | null }): string {
    const isEssay = original.type === 'ESSAY';
    return `Bạn là chuyên gia biên soạn câu hỏi. Hãy tạo MỘT biến thể diễn đạt lại của câu hỏi dưới đây.

## QUY TẮC BẮT BUỘC
- GIỮ NGUYÊN toàn bộ dữ kiện nghiệp vụ, số liệu, và ý nghĩa cốt lõi của câu hỏi gốc.
- CHỈ được diễn đạt lại câu chữ (đổi cách hỏi, đổi thứ tự lựa chọn, đổi tên riêng/ví dụ minh hoạ nếu có) — KHÔNG được đổi sự kiện, con số, hay kết luận nghiệp vụ.
- Đáp án đúng phải giữ nguyên Ý NGHĨA (dù vị trí/nhãn lựa chọn có thể đổi do xáo trộn thứ tự).

## Câu hỏi gốc
${stripHtmlLite(original.content)}

${
  isEssay
    ? `## Đáp án mẫu gốc\n${original.sampleAnswer ?? '(không có)'}\n\n## Định dạng output\nChỉ trả về JSON, KHÔNG markdown:\n{"content": "<câu hỏi đã diễn đạt lại>", "sampleAnswer": "<đáp án mẫu tương ứng>", "explanation": "<giải thích ngắn>"}`
    : `## Các lựa chọn gốc (JSON)\n${JSON.stringify(original.options)}\n\n## Đáp án đúng gốc (JSON)\n${JSON.stringify(original.correctAnswer)}\n\n## Định dạng output\nChỉ trả về JSON, KHÔNG markdown. GIỮ NGUYÊN cấu trúc JSON của "options" (cùng kiểu mảng/object, cùng field id/text) và "correctAnswer" (cùng kiểu dữ liệu — string hoặc mảng):\n{"content": "<câu hỏi đã diễn đạt lại>", "options": <options mới, cùng cấu trúc>, "correctAnswer": <đáp án đúng mới, cùng cấu trúc>, "explanation": "<giải thích ngắn>"}`
}`;
  }

  private parseVariantResponse(text: string, type: QuestionType): VariantPayload {
    const cleaned = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(cleaned) as Record<string, unknown>;
    } catch {
      const match = cleaned.match(/\{[\s\S]*\}/);
      if (!match) throw new BadRequestException(`AI trả về không phải JSON hợp lệ: ${text.slice(0, 200)}`);
      parsed = JSON.parse(match[0]) as Record<string, unknown>;
    }

    const content = String(parsed['content'] ?? '').trim();
    if (!content) throw new BadRequestException('AI trả về thiếu nội dung câu hỏi (content)');

    if (type === 'ESSAY') {
      return {
        content,
        sampleAnswer: parsed['sampleAnswer'] ? String(parsed['sampleAnswer']) : undefined,
        explanation: parsed['explanation'] ? String(parsed['explanation']) : undefined,
      };
    }

    if (parsed['options'] === undefined || parsed['correctAnswer'] === undefined) {
      throw new BadRequestException('AI trả về thiếu options hoặc correctAnswer cho câu trắc nghiệm');
    }
    return {
      content,
      options: parsed['options'],
      correctAnswer: parsed['correctAnswer'],
      explanation: parsed['explanation'] ? String(parsed['explanation']) : undefined,
    };
  }
}
