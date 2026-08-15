import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { assertSafeProviderUrl } from '../common/utils/ssrf-guard.util';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface RubricCriterion {
  criterion: string;
  weight: number;
  description?: string;
}

export interface AiProviderConfig {
  apiKey: string;
  model: string;
  /** For Gemma / local OLLAMA endpoints */
  baseUrl?: string;
}

export type AiProviderName = 'anthropic' | 'openai' | 'google' | 'gemma';

/** Raw text completion from a provider, before JSON parsing. */
interface RawCompletion {
  text: string;
  model: string;
}

/** Phase 5 (AI authoring) — generic result shape for `completeJson()`. */
export interface CompleteJsonResult<T> {
  data: T;
  model: string;
  provider: AiProviderName;
}

export interface AiGradingConfig {
  defaultProvider: 'anthropic' | 'openai' | 'google' | 'gemma';
  providers: {
    anthropic?: AiProviderConfig;
    openai?: AiProviderConfig;
    google?: AiProviderConfig;
    gemma?: AiProviderConfig;
  };
}

export interface GradeEssayParams {
  questionContent: string;
  sampleAnswer: string | null;
  rubric: RubricCriterion[] | null;
  studentAnswer: string;
  maxScore?: number;
  /** Override default provider */
  provider?: 'anthropic' | 'openai' | 'google' | 'gemma';
}

export interface GradeEssayResult {
  score: number;
  comment: string;
  model: string;
  provider: string;
}

const AI_GRADING_CONFIG_KEY = 'ai_grading_config';

/**
 * Heuristic check: is the rubric/sample answer detailed enough for AI to grade?
 *
 * Rules (must satisfy all):
 * - Either sampleAnswer or structured gradingRubric must exist
 * - sampleAnswer text must be ≥ 60 chars (anything shorter is too vague for AI)
 * - sampleAnswer must contain at least ONE of: rubric keyword, score keyword,
 *   or a markdown list — i.e. must look like grading criteria, not just a quick note
 *
 * Returns null if rubric is acceptable, or a string reason if it's insufficient.
 * Used both pre-flight (validate exam before enabling AI grading) and at grading
 * time (skip questions that can't be graded reliably → fall back to manual grading).
 */
export function validateRubricForAi(
  sampleAnswer: string | null | undefined,
  rubric: unknown,
): string | null {
  // Structured rubric is acceptable if it has at least 1 entry with criterion + weight
  if (Array.isArray(rubric) && rubric.length > 0) {
    const ok = rubric.every((r) => {
      const obj = r as Record<string, unknown>;
      return typeof obj?.criterion === 'string' && obj.criterion.trim().length > 0;
    });
    if (ok) return null;
  }

  const text = (sampleAnswer ?? '').trim();
  if (!text) return 'Chưa có đáp án mẫu / rubric';
  if (text.length < 60) return 'Đáp án mẫu quá ngắn (dưới 60 ký tự) — AI không đủ căn cứ để chấm';

  const hasKeyword = /(rubric|tiêu chí|trọng số|thang điểm|\d+\s*điểm)/i.test(text);
  const hasList = /^\s*[-*•]/m.test(text);
  if (!hasKeyword && !hasList) {
    return 'Đáp án mẫu thiếu tiêu chí chấm điểm rõ ràng (không thấy thang điểm hoặc danh sách tiêu chí)';
  }

  return null;
}

// ─── Service ─────────────────────────────────────────────────────────────────

@Injectable()
export class AiGradingService {
  private readonly logger = new Logger(AiGradingService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ── Config helpers ──────────────────────────────────────────────────────────

  async getConfig(): Promise<AiGradingConfig | null> {
    const row = await this.prisma.appSetting.findUnique({
      where: { key: AI_GRADING_CONFIG_KEY },
    });
    if (!row?.value) return null;
    return row.value as unknown as AiGradingConfig;
  }

  async upsertConfig(config: AiGradingConfig): Promise<void> {
    await this.prisma.appSetting.upsert({
      where: { key: AI_GRADING_CONFIG_KEY },
      create: { key: AI_GRADING_CONFIG_KEY, value: config as any },
      update: { value: config as any },
    });
  }

  // ── Public grading API ──────────────────────────────────────────────────────

  /**
   * Resolve which provider + config to use for a call.
   * Resolution order:
   *   1. Explicit `explicit` param (caller chỉ định)
   *   2. config.defaultProvider (admin set)
   *   3. Auto-pick: provider ĐẦU TIÊN có apiKey hợp lệ (không masked)
   * Bước 3 quan trọng: config cũ có thể thiếu defaultProvider (undefined) →
   * trước đây providers[undefined] = undefined → fail dù có key. Giờ auto-fall
   * back để AI vẫn chạy được.
   */
  private async resolveProvider(
    explicit?: AiProviderName,
  ): Promise<{ provider: AiProviderName; cfg: AiProviderConfig }> {
    const config = await this.getConfig();
    if (!config) {
      throw new BadRequestException(
        'Chưa cấu hình AI. Vui lòng vào Settings → AI Chấm bài để thêm API key.',
      );
    }

    const isUsableKey = (k: string | undefined): boolean =>
      typeof k === 'string' && k.trim().length > 0 && !/\*{3,}/.test(k);

    const configuredProviders = Object.entries(config.providers)
      .filter(([, cfg]) => isUsableKey(cfg?.apiKey))
      .map(([k]) => k as AiProviderName);

    if (configuredProviders.length === 0) {
      throw new BadRequestException(
        'Chưa cấu hình API key hợp lệ cho provider nào. Mở Settings → AI Chấm bài để nhập key.',
      );
    }

    let provider = explicit ?? config.defaultProvider;
    // defaultProvider thiếu/không có key → auto-pick provider có key đầu tiên.
    if (!provider || !isUsableKey(config.providers[provider]?.apiKey)) {
      provider = configuredProviders[0];
    }
    const cfg = config.providers[provider];
    if (!cfg?.apiKey) {
      throw new BadRequestException(
        `Provider "${provider}" chưa có API key. Đã có key cho: ${configuredProviders.join(', ')}.`,
      );
    }

    // Sanity check — masked key shouldn't reach here, but if DB has stale data
    // from before the masked-key fix, fail fast with clear message.
    if (/\*{3,}/.test(cfg.apiKey)) {
      throw new BadRequestException(
        `Provider "${provider}" có API key bị hỏng (chứa ký tự ẩn ****). Vào Settings → AI Chấm bài để nhập lại key thật.`,
      );
    }

    return { provider, cfg };
  }

  private async callProviderRaw(
    provider: AiProviderName,
    prompt: string,
    cfg: AiProviderConfig,
  ): Promise<RawCompletion> {
    switch (provider) {
      case 'anthropic':
        return this.callAnthropicRaw(prompt, cfg);
      case 'openai':
        return this.callOpenAiRaw(prompt, cfg);
      case 'google':
        return this.callGoogleRaw(prompt, cfg);
      case 'gemma':
        return this.callGemmaRaw(prompt, cfg);
      default:
        throw new BadRequestException(`Provider không hợp lệ: ${provider}`);
    }
  }

  /**
   * Phase 5 (AI authoring) — generic "gọi AI, nhận JSON" dùng chung cho mọi
   * caller (chấm essay, sinh biến thể câu hỏi, verify đáp án…). Trước đây
   * `parseJsonResponse` hardcode shape `{score, comment}` (chỉ chấm essay
   * dùng được) — giờ nhận `parse` tuỳ caller, mặc định vẫn parse {score,comment}
   * để `gradeEssay()` không đổi hành vi.
   */
  async completeJson<T = { score: number; comment: string }>(
    prompt: string,
    opts?: { provider?: AiProviderName; parse?: (raw: string) => T },
  ): Promise<CompleteJsonResult<T>> {
    const { provider, cfg } = await this.resolveProvider(opts?.provider);
    const { text, model } = await this.callProviderRaw(provider, prompt, cfg);
    const parse = opts?.parse ?? ((raw: string) => this.parseJsonResponse(raw) as unknown as T);
    return { data: parse(text), model, provider };
  }

  /**
   * Grade a single essay question using the configured AI provider.
   */
  async gradeEssay(params: GradeEssayParams): Promise<GradeEssayResult> {
    const prompt = this.buildPrompt(params);
    const { data, model, provider } = await this.completeJson(prompt, {
      provider: params.provider,
    });
    return { ...data, model, provider };
  }

  /**
   * Grade all ESSAY questions in an attempt that are still PENDING.
   * Returns per-detail results so the caller can update grades in bulk.
   */
  async gradeAttemptEssays(
    attemptId: string,
    provider?: 'anthropic' | 'openai' | 'google' | 'gemma',
  ): Promise<
    Array<{
      detailId: string;
      eaqId: string;
      result: GradeEssayResult | null;
      error?: string;
    }>
  > {
    // Load attempt details that are ESSAY type and not yet graded
    const details = await this.prisma.attemptDetail.findMany({
      where: { attemptId },
      include: {
        examAttemptQuestion: {
          include: { question: true },
        },
      },
    });

    // Detect "blank answer" — student didn't write anything. We skip these
    // for AI to save quota and because the result is trivially 0 points.
    const isBlank = (val: unknown): boolean => {
      if (val == null) return true;
      if (typeof val === 'string') return val.trim() === '';
      if (Array.isArray(val)) return val.length === 0;
      if (typeof val === 'object') return Object.keys(val as object).length === 0;
      return false;
    };

    const essayDetails = details.filter((d) => {
      const snap = d.examAttemptQuestion?.snapshot as Record<string, unknown> | null;
      // Only ESSAY, not yet graded (no comment), and student actually answered.
      const isEssay = snap?.type === 'ESSAY';
      const notGraded = !d.teacherComment;
      const hasAnswer = !isBlank(d.studentAnswer);
      return isEssay && notGraded && hasAnswer;
    });

    if (essayDetails.length === 0) {
      return [];
    }

    const results: Array<{
      detailId: string;
      eaqId: string;
      result: GradeEssayResult | null;
      error?: string;
    }> = [];

    for (const detail of essayDetails) {
      const eaq = detail.examAttemptQuestion;
      const question = eaq?.question;
      const snap = eaq?.snapshot as Record<string, unknown> | null;

      const sampleAnswer =
        (snap?.sampleAnswer as string | null) ?? question?.sampleAnswer ?? null;
      const rubric =
        (snap?.gradingRubric as RubricCriterion[] | null) ??
        (question?.gradingRubric as unknown as RubricCriterion[] | null) ??
        null;

      // Pre-flight check: skip questions that don't have enough rubric for AI to grade.
      // These will remain PENDING_GRADING → flagged for manual grading.
      const validationError = validateRubricForAi(sampleAnswer, rubric);
      if (validationError) {
        this.logger.warn(
          `Skipping AI grade for detail ${detail.id}: ${validationError}`,
        );
        results.push({
          detailId: detail.id,
          eaqId: eaq!.id,
          result: null,
          error: validationError,
        });
        continue;
      }

      try {
        const studentAnswer =
          typeof detail.studentAnswer === 'string'
            ? detail.studentAnswer
            : JSON.stringify(detail.studentAnswer ?? '');

        const maxScore = eaq?.points ? Number(eaq.points) : undefined;

        const gradeResult = await this.gradeEssay({
          questionContent: (snap?.content as string) ?? question?.content ?? '',
          sampleAnswer,
          rubric,
          studentAnswer,
          maxScore,
          provider,
        });

        results.push({ detailId: detail.id, eaqId: eaq!.id, result: gradeResult });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`AI grading failed for detail ${detail.id}: ${msg}`);
        results.push({ detailId: detail.id, eaqId: eaq!.id, result: null, error: msg });
      }
    }

    return results;
  }

  /**
   * Pre-flight readiness check for an exam: returns list of questions
   * that lack adequate rubric for AI auto-grading.
   *
   * Used by:
   * - Exam settings UI: warn admin when toggling on `aiAutoGradeEssay`
   * - Validation API: prevent enabling auto-grade on incomplete exams
   */
  async checkExamReadiness(examId: string): Promise<{
    ready: boolean;
    totalEssays: number;
    invalidQuestions: Array<{
      questionId: string;
      content: string;
      reason: string;
    }>;
  }> {
    // Get all questions in the exam (across all sections)
    const sections = await this.prisma.examSection.findMany({
      where: { examId },
      include: {
        examQuestions: {
          include: { question: true },
        },
      },
    });

    const allQuestions = sections
      .flatMap((s) => s.examQuestions.map((eq) => eq.question))
      .filter((q): q is NonNullable<typeof q> => q != null);
    const essayQuestions = allQuestions.filter((q) => q.type === 'ESSAY');

    const invalidQuestions: Array<{
      questionId: string;
      content: string;
      reason: string;
    }> = [];

    for (const q of essayQuestions) {
      const reason = validateRubricForAi(
        q.sampleAnswer,
        q.gradingRubric as unknown,
      );
      if (reason) {
        invalidQuestions.push({
          questionId: q.id,
          content: q.content.slice(0, 120),
          reason,
        });
      }
    }

    return {
      ready: invalidQuestions.length === 0,
      totalEssays: essayQuestions.length,
      invalidQuestions,
    };
  }

  /**
   * Translate a provider HTTP error into a clean, user-actionable message
   * AND throw an `HttpException` (so NestJS returns 400/etc. with the message
   * — instead of "Internal server error" 500 from a plain Error).
   *
   * Status mapping (Vietnamese for end-user):
   *  401/403 → API key sai/hết hạn
   *  404     → Model không tồn tại trên tài khoản này
   *  429     → Hết quota / rate limit (most common: "OpenAI quota exceeded")
   *  500-599 → Provider gặp sự cố
   *  other   → Generic "lỗi gọi API"
   */
  private throwProviderError(
    providerName: string,
    status: number,
    rawBody: string,
  ): never {
    const body = rawBody.slice(0, 400);
    let userMsg: string;
    if (status === 401 || status === 403) {
      userMsg = `${providerName}: API key sai hoặc đã hết hạn. Vào Settings → AI Chấm bài để nhập lại key.`;
    } else if (status === 404) {
      userMsg = `${providerName}: Model không khả dụng cho tài khoản này. Đổi sang model khác trong Settings → AI Chấm bài.`;
    } else if (status === 429) {
      // Detect quota vs rate-limit from body text
      const isQuota =
        /quota|insufficient|billing|exceeded.*plan/i.test(body);
      userMsg = isQuota
        ? `${providerName}: Hết quota / chưa nạp credit. Nạp thêm tại tài khoản ${providerName} hoặc đổi sang provider khác (Claude / Gemini / Gemma).`
        : `${providerName}: Quá nhiều request — thử lại sau ít giây.`;
    } else if (status >= 500 && status < 600) {
      userMsg = `${providerName} đang gặp sự cố (HTTP ${status}). Thử lại sau hoặc đổi provider.`;
    } else {
      userMsg = `${providerName} lỗi (HTTP ${status}): ${body.slice(0, 120)}`;
    }
    // 400 BadRequestException: client-side issue (config/quota/key) — not 500.
    // We use HttpException directly so we can preserve provider status hint
    // for log analysis while still showing the friendly userMsg to client.
    throw new HttpException(
      {
        message: userMsg,
        provider: providerName,
        providerStatus: status,
        // Don't surface raw body to client — could leak provider error formats
      },
      HttpStatus.BAD_REQUEST,
    );
  }

  // ── Prompt builder ──────────────────────────────────────────────────────────

  private buildPrompt(params: GradeEssayParams): string {
    const { questionContent, sampleAnswer, rubric, studentAnswer, maxScore } = params;

    // Optional structured rubric (legacy data path — most new questions use sampleAnswer alone)
    const rubricText = rubric?.length
      ? rubric
          .map(
            (r, i) =>
              `${i + 1}. **${r.criterion}** (trọng số: ${r.weight})${r.description ? ' — ' + r.description : ''}`,
          )
          .join('\n')
      : null;

    // Heuristic: detect when sampleAnswer already includes rubric inline (markdown headings).
    // In that case, present it as the full grading reference instead of forcing 2 sections.
    const hasInlineRubric =
      !!sampleAnswer &&
      /(rubric|tiêu chí|trọng số|thang điểm)/i.test(sampleAnswer);

    const referenceSection = (() => {
      if (sampleAnswer && hasInlineRubric) {
        return `## Đáp án mẫu & Tiêu chí chấm điểm\n${sampleAnswer}\n`;
      }
      const parts: string[] = [];
      if (sampleAnswer) parts.push(`## Đáp án mẫu\n${sampleAnswer}`);
      if (rubricText) parts.push(`## Tiêu chí chấm điểm (Rubric)\n${rubricText}`);
      return parts.length ? parts.join('\n\n') + '\n' : '';
    })();

    return `Bạn là giám khảo chuyên nghiệp đang chấm bài tự luận. Hãy chấm điểm bài làm của học sinh dựa trên căn cứ chấm điểm dưới đây.

## Câu hỏi
${questionContent}

${referenceSection}## Bài làm của học sinh
${studentAnswer || '(Học sinh không trả lời)'}

## Yêu cầu chấm
- Chấm điểm từ 0 đến ${maxScore ?? 10} (có thể dùng số thập phân 0.5 nếu phù hợp).
- Đánh giá đúng theo trọng số / thang điểm trong căn cứ chấm (nếu có).
- Nhận xét ngắn gọn (2-4 câu) bằng tiếng Việt: nêu điểm tốt + điểm cần cải thiện cụ thể.
- Nếu học sinh không trả lời hoặc trả lời lạc đề: cho 0 điểm và giải thích lý do.

## Định dạng output
Chỉ trả về JSON, KHÔNG markdown, KHÔNG giải thích thêm:
{"score": <số điểm>, "comment": "<nhận xét>"}`;
  }

  // ── Provider implementations ────────────────────────────────────────────────

  private async callAnthropicRaw(prompt: string, cfg: AiProviderConfig): Promise<RawCompletion> {
    const model = cfg.model || 'claude-3-5-sonnet-20241022';
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 512,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      this.logger.warn(`Anthropic ${res.status}: ${text.slice(0, 200)}`);
      this.throwProviderError('Claude (Anthropic)', res.status, text);
    }

    const json = (await res.json()) as {
      content: Array<{ type: string; text: string }>;
    };
    const text = json.content.find((b) => b.type === 'text')?.text ?? '';
    return { text, model };
  }

  private async callOpenAiRaw(prompt: string, cfg: AiProviderConfig): Promise<RawCompletion> {
    // gpt-4o-mini: rẻ hơn ~30× gpt-4o, đủ tốt cho chấm essay theo rubric.
    const model = cfg.model || 'gpt-4o-mini';
    const baseUrl = cfg.baseUrl || 'https://api.openai.com';
    // vbsec M6: provider public — bắt buộc https, chặn nội bộ/metadata (SSRF).
    // Cần endpoint nội bộ thì dùng provider "gemma" (OpenAI-compatible local).
    assertSafeProviderUrl(baseUrl, { requireHttps: true, allowPrivate: false });
    const res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: 512,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: 'Bạn là giám khảo chuyên nghiệp. Trả lời bằng JSON.',
          },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      this.logger.warn(`OpenAI ${res.status}: ${text.slice(0, 200)}`);
      this.throwProviderError('ChatGPT (OpenAI)', res.status, text);
    }

    const json = (await res.json()) as {
      choices: Array<{ message: { content: string } }>;
    };
    const text = json.choices[0]?.message?.content ?? '';
    return { text, model };
  }

  private async callGoogleRaw(prompt: string, cfg: AiProviderConfig): Promise<RawCompletion> {
    // gemini-1.5-pro đã bị Google gỡ khỏi v1beta (404 NOT_FOUND). Default mới
    // gemini-2.0-flash — nhanh, rẻ, ổn định cho chấm essay. Free tier có quota
    // riêng cho từng model nhỏ; flash-lite quota cao nhất.
    const model = cfg.model || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${cfg.apiKey}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          maxOutputTokens: 512,
          temperature: 0.2,
        },
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      this.logger.warn(`Google Gemini ${res.status}: ${text.slice(0, 200)}`);
      this.throwProviderError('Gemini (Google)', res.status, text);
    }

    const json = (await res.json()) as {
      candidates: Array<{
        content: { parts: Array<{ text: string }> };
      }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    return { text, model };
  }

  private async callGemmaRaw(prompt: string, cfg: AiProviderConfig): Promise<RawCompletion> {
    // Compatible with Ollama / LM Studio / any OpenAI-compatible local server
    const model = cfg.model || 'gemma2:9b';
    const baseUrl = cfg.baseUrl || 'http://localhost:11434';
    // vbsec M6: self-hosted (Ollama/LM Studio) → cho phép localhost/LAN, nhưng
    // vẫn chặn dải link-local/metadata cloud (169.254.169.254…).
    assertSafeProviderUrl(baseUrl, { requireHttps: false, allowPrivate: true });
    const url = `${baseUrl}/v1/chat/completions`;

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          {
            role: 'system',
            content: 'Bạn là giám khảo chuyên nghiệp. Trả lời bằng JSON.',
          },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      this.logger.warn(`Gemma/Ollama ${res.status}: ${text.slice(0, 200)}`);
      this.throwProviderError('Gemma / Ollama', res.status, text);
    }

    const json = (await res.json()) as {
      choices?: Array<{ message: { content: string } }>;
      // Ollama native format
      message?: { content: string };
    };
    const text =
      json.choices?.[0]?.message?.content ?? json.message?.content ?? '';
    return { text, model };
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────

  /** Extract { score, comment } from model response that may contain markdown code fences */
  private parseJsonResponse(text: string): { score: number; comment: string } {
    // Strip markdown fences if present
    const cleaned = text
      .replace(/```json\s*/gi, '')
      .replace(/```\s*/g, '')
      .trim();

    // Try parsing the cleaned text
    try {
      const parsed = JSON.parse(cleaned) as unknown;
      if (typeof parsed === 'object' && parsed !== null) {
        const obj = parsed as Record<string, unknown>;
        const score = Number(obj['score'] ?? obj['Score'] ?? 0);
        const comment = String(obj['comment'] ?? obj['Comment'] ?? '');
        return { score: isNaN(score) ? 0 : score, comment };
      }
    } catch {
      // Try extracting JSON substring
      const match = cleaned.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          const obj = JSON.parse(match[0]) as Record<string, unknown>;
          const score = Number(obj['score'] ?? 0);
          const comment = String(obj['comment'] ?? '');
          return { score: isNaN(score) ? 0 : score, comment };
        } catch {
          // fall through
        }
      }
    }

    this.logger.warn(`Could not parse AI JSON response: ${text.slice(0, 300)}`);
    return { score: 0, comment: text.slice(0, 500) };
  }

  /** Quick connection test — just validates the API key with a minimal request */
  async testProvider(
    provider: AiProviderName,
    cfg: AiProviderConfig,
  ): Promise<{ ok: boolean; model: string; error?: string }> {
    const testPrompt = 'Reply with exactly this JSON: {"score":1,"comment":"ok"}';
    try {
      const { model } = await this.callProviderRaw(provider, testPrompt, cfg);
      return { ok: true, model };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, model: cfg.model, error: msg };
    }
  }
}
