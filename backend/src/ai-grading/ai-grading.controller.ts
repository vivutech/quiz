import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { PrismaService } from '../prisma/prisma.service';
import { AiGradingService } from './ai-grading.service';
import {
  GradeAttemptEssaysDto,
  TestProviderDto,
  UpsertAiGradingConfigDto,
} from './dto/ai-grading.dto';

@ApiTags('ai-grading')
@Controller('ai-grading')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AiGradingController {
  constructor(
    private readonly aiGrading: AiGradingService,
    private readonly prisma: PrismaService,
  ) {}

  // ── Config endpoints ────────────────────────────────────────────────────────

  @Get('config')
  @Permissions('rbac:read')
  @ApiOperation({ summary: 'Lấy cấu hình AI grading (API keys ẩn bớt)' })
  async getConfig() {
    const cfg = await this.aiGrading.getConfig();
    if (!cfg) return { configured: false };

    // Mask API keys before returning to client
    const masked = {
      ...cfg,
      providers: Object.fromEntries(
        Object.entries(cfg.providers).map(([key, val]) => [
          key,
          val
            ? {
                ...val,
                apiKey: val.apiKey
                  ? `${val.apiKey.slice(0, 6)}${'*'.repeat(12)}${val.apiKey.slice(-4)}`
                  : '',
              }
            : val,
        ]),
      ),
    };
    return { configured: true, config: masked };
  }

  @Patch('config')
  @Permissions('rbac:write')
  @ApiOperation({ summary: 'Cập nhật cấu hình AI grading' })
  async upsertConfig(@Body() dto: UpsertAiGradingConfigDto) {
    const existing = await this.aiGrading.getConfig();
    /**
     * Per-provider merge with masked-key protection.
     *
     * Bug we're fixing: GET /config returns masked apiKey (e.g.,
     * "sk-ant-************4abc"). If FE re-submits this exact value during
     * Save, naive merge would OVERWRITE the real key with the masked one,
     * silently breaking grading later. The user sees nothing wrong because
     * masked-looking value is still truthy.
     *
     * Rule: a "*****" pattern in apiKey means FE is echoing the masked value
     * → preserve the original key. If FE wants to replace the key, it must
     * send a fresh value with no "*" characters.
     */
    const isMaskedKey = (k: string | undefined): boolean =>
      typeof k === 'string' && /\*{3,}/.test(k);

    const mergedProviders: Record<string, unknown> = { ...(existing?.providers ?? {}) };
    const incoming = (dto.providers ?? {}) as Record<string, { apiKey?: string; model?: string; baseUrl?: string } | null | undefined>;

    const existingProviders = existing?.providers ?? ({} as Record<string, { apiKey?: string; model?: string; baseUrl?: string }>);
    for (const [providerKey, incomingCfg] of Object.entries(incoming)) {
      if (incomingCfg == null) continue;
      const existingCfg = existingProviders[providerKey];

      // Decide which apiKey to use:
      // 1. If incoming has fresh (unmasked) apiKey → use it (user just typed a new key)
      // 2. If existing has REAL (unmasked) apiKey → keep existing (user didn't change it)
      // 3. Otherwise drop the provider (existing is corrupted-masked from old bug, or never set)
      //    → forces user to re-enter, prevents preserving the broken state.
      let resolvedApiKey: string;
      if (incomingCfg.apiKey && !isMaskedKey(incomingCfg.apiKey)) {
        resolvedApiKey = incomingCfg.apiKey;
      } else if (existingCfg?.apiKey && !isMaskedKey(existingCfg.apiKey)) {
        resolvedApiKey = existingCfg.apiKey;
      } else {
        // No usable key — skip this provider entirely.
        // Will need re-entry in Settings → AI Chấm bài.
        continue;
      }

      mergedProviders[providerKey] = {
        apiKey: resolvedApiKey,
        model: incomingCfg.model || existingCfg?.model || '',
        ...(incomingCfg.baseUrl !== undefined
          ? { baseUrl: incomingCfg.baseUrl }
          : existingCfg?.baseUrl
            ? { baseUrl: existingCfg.baseUrl }
            : {}),
      };
    }

    await this.aiGrading.upsertConfig({
      defaultProvider: dto.defaultProvider,
      providers: mergedProviders as Record<string, never>,
    } as never);
    return { ok: true };
  }

  @Post('test-provider')
  @Permissions('rbac:write')
  @ApiOperation({ summary: 'Test kết nối đến AI provider với API key được cung cấp' })
  testProvider(@Body() dto: TestProviderDto) {
    return this.aiGrading.testProvider(dto.provider, dto.config);
  }

  @Get('exam-readiness/:examId')
  @Permissions('exams:write')
  @ApiOperation({
    summary: 'Kiểm tra đề có sẵn sàng cho AI auto-grade không (mỗi câu ESSAY phải có rubric)',
  })
  checkExamReadiness(@Param('examId') examId: string) {
    return this.aiGrading.checkExamReadiness(examId);
  }

  // ── Grading endpoints ───────────────────────────────────────────────────────

  @Post('grade-detail/:detailId')
  @Permissions('grading:write')
  @ApiOperation({ summary: 'AI chấm một câu tự luận (theo detailId)' })
  async gradeDetail(
    @Param('detailId') detailId: string,
    @Body() body: { provider?: 'anthropic' | 'openai' | 'google' | 'gemma' },
  ) {
    // Load the detail with its snapshot and question
    const detail = await this.prisma.attemptDetail.findUniqueOrThrow({
      where: { id: detailId },
      include: {
        examAttemptQuestion: {
          include: { question: true },
        },
      },
    });

    const eaq = detail.examAttemptQuestion;
    const question = eaq?.question;
    const snap = eaq?.snapshot as Record<string, unknown> | null;

    const studentAnswer =
      typeof detail.studentAnswer === 'string'
        ? detail.studentAnswer
        : JSON.stringify(detail.studentAnswer ?? '');

    const result = await this.aiGrading.gradeEssay({
      questionContent: (snap?.content as string) ?? question?.content ?? '',
      sampleAnswer:
        (snap?.sampleAnswer as string | null) ?? question?.sampleAnswer ?? null,
      rubric:
        (snap?.gradingRubric as any) ??
        (question?.gradingRubric as any) ??
        null,
      studentAnswer,
      maxScore: eaq?.points ? Number(eaq.points) : undefined,
      provider: body.provider,
    });

    // Persist the AI grade
    await this.prisma.attemptDetail.update({
      where: { id: detailId },
      data: {
        scoreEarned: result.score,
        isCorrect: null, // essay stays null (not binary correct/wrong)
        teacherComment: `[AI ${result.provider}/${result.model}] ${result.comment}`,
      },
    });

    return { ok: true, result };
  }

  @Post('grade-attempt/:attemptId')
  @Permissions('grading:write')
  @ApiOperation({ summary: 'AI chấm tất cả câu tự luận chưa có điểm trong một lần thi' })
  async gradeAttempt(
    @Param('attemptId') attemptId: string,
    @Body() dto: GradeAttemptEssaysDto,
  ) {
    const results = await this.aiGrading.gradeAttemptEssays(attemptId, dto.provider);

    // Persist all successful results
    const updates: Array<Promise<unknown>> = [];
    for (const r of results) {
      if (r.result) {
        updates.push(
          this.prisma.attemptDetail.update({
            where: { id: r.detailId },
            data: {
              scoreEarned: r.result.score,
              isCorrect: null,
              teacherComment: `[AI ${r.result.provider}/${r.result.model}] ${r.result.comment}`,
            },
          }),
        );
      }
    }

    await Promise.all(updates);

    const succeeded = results.filter((r) => r.result !== null).length;
    const failed = results.filter((r) => r.result === null).length;

    return {
      ok: true,
      total: results.length,
      succeeded,
      failed,
      details: results,
    };
  }
}
