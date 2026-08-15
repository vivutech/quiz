import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AiGradingService, type AiProviderName } from '../ai-grading/ai-grading.service';
import { normalizeCorrectAnswer, stripHtmlLite } from '../questions/duplicates.util';
import { PrismaService } from '../prisma/prisma.service';

export interface AiVerificationResult {
  model: string;
  agreed: boolean;
  aiAnswer: unknown;
  reason: string;
  verifiedAt: string;
}

/**
 * Phase 5 (AI authoring) — Kiểm duyệt Lớp 1: một agent AI ĐỘC LẬP giải lại
 * câu hỏi (KHÔNG được đưa đáp án đúng vào prompt) rồi so với `correctAnswer`
 * đã lưu. Lệch → `agreed=false` + lý do, nhưng CHỈ CẢNH BÁO — không tự động
 * reject. Con người (Lớp 2 — GovernanceService approve/reject) luôn là
 * quyết định cuối.
 *
 * Chỉ áp dụng cho câu có `correctAnswer` máy-check được (SINGLE_CHOICE,
 * MULTI_CHOICE, …). Câu ESSAY không có đáp án đúng duy nhất để đối chiếu —
 * verify() trả null, không phải lỗi.
 */
@Injectable()
export class AiAnswerVerifierService {
  private readonly logger = new Logger(AiAnswerVerifierService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiGrading: AiGradingService,
  ) {}

  async verify(questionId: string, provider?: AiProviderName): Promise<AiVerificationResult | null> {
    const question = await this.prisma.question.findUnique({ where: { id: questionId } });
    if (!question) throw new NotFoundException('Không tìm thấy câu hỏi');

    if (question.type === 'ESSAY' || question.correctAnswer == null) {
      this.logger.debug(`Bỏ qua verify cho ${questionId} — không có correctAnswer máy-check được`);
      return null;
    }

    const prompt = this.buildVerifyPrompt(question.content, question.options);
    const verifiedAt = new Date().toISOString();

    let result: AiVerificationResult;
    try {
      const { data, model } = await this.aiGrading.completeJson<{ answer: unknown; reason: string }>(prompt, {
        provider,
        parse: (raw) => this.parseVerifyResponse(raw),
      });
      const agreed = normalizeCorrectAnswer(data.answer) === normalizeCorrectAnswer(question.correctAnswer);
      result = { model, agreed, aiAnswer: data.answer, reason: data.reason, verifiedAt };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Verify thất bại cho câu ${questionId}: ${msg}`);
      result = { model: 'unknown', agreed: false, aiAnswer: null, reason: `Không verify được: ${msg}`, verifiedAt };
    }

    await this.prisma.question.update({
      where: { id: questionId },
      data: { aiVerification: result as unknown as Prisma.InputJsonValue },
    });
    return result;
  }

  private buildVerifyPrompt(content: string, options: unknown): string {
    const optionsText = options ? JSON.stringify(options) : '(không có lựa chọn)';
    return `Bạn là chuyên gia đang giải một câu hỏi trắc nghiệm. KHÔNG được đoán mò — hãy suy luận cẩn thận dựa trên kiến thức chuyên môn.

## Câu hỏi
${stripHtmlLite(content)}

## Các lựa chọn (JSON)
${optionsText}

## Yêu cầu
Chọn đáp án đúng nhất. KHÔNG được biết trước đáp án — tự giải hoàn toàn độc lập.

## Định dạng output
Chỉ trả về JSON, KHÔNG markdown, KHÔNG giải thích thêm:
{"answer": <id lựa chọn đúng, đúng định dạng như trong JSON lựa chọn ở trên>, "reason": "<giải thích ngắn gọn tại sao chọn đáp án này>"}`;
  }

  private parseVerifyResponse(text: string): { answer: unknown; reason: string } {
    const cleaned = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    try {
      const parsed = JSON.parse(cleaned) as Record<string, unknown>;
      return { answer: parsed['answer'] ?? null, reason: String(parsed['reason'] ?? '') };
    } catch {
      const match = cleaned.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          const parsed = JSON.parse(match[0]) as Record<string, unknown>;
          return { answer: parsed['answer'] ?? null, reason: String(parsed['reason'] ?? '') };
        } catch {
          // fall through
        }
      }
      return { answer: null, reason: `Không parse được phản hồi AI: ${text.slice(0, 200)}` };
    }
  }
}
