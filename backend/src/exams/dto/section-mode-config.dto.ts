/**
 * Shared DTOs cho mode + per-mode config — dùng chung giữa Create / Update
 * section. Tách file riêng để tránh duplication và import chéo.
 *
 * Validation logic: chỉ check shape (kiểu, range cơ bản). Validation nghiệp vụ
 * (mode + config khớp nhau, sum mix = count, ...) ở `ExamCompositionService.
 * validateSectionConfig()`.
 */

import { ApiPropertyOptional } from '@nestjs/swagger';
import { ExamSectionMode, QuestionType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

/**
 * Object difficultyMix `{ EASY?, MEDIUM?, HARD? }`. Tổng phải khớp count
 * của section — kiểm ở service layer.
 */
export class DifficultyMixDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  EASY?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  MEDIUM?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  HARD?: number;
}

/**
 * Mixin field cho Create/Update section DTOs. Tất cả optional ở DTO level —
 * validation chặt chẽ ở service:
 *   - mode bắt buộc khi tạo section mới (default STATIC ở schema)
 *   - per-mode field bắt buộc theo mode (xem ExamCompositionService)
 */
export class SectionModeConfigDto {
  @ApiPropertyOptional({ enum: ExamSectionMode })
  @IsOptional()
  @IsEnum(ExamSectionMode)
  mode?: ExamSectionMode;

  @ApiPropertyOptional({ description: 'Trộn thứ tự câu trong section' })
  @IsOptional()
  @IsBoolean()
  shuffleOrder?: boolean;

  // ── RANDOM_CURATED ────────────────────────────────────────────────
  @ApiPropertyOptional({ description: 'Số câu lấy ra (RANDOM_CURATED)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  pickCount?: number | null;

  // ── RANDOM_SUBJECT ──────────────────────────────────────────────────
  @ApiPropertyOptional({ description: 'Subject ID (RANDOM_SUBJECT)' })
  @IsOptional()
  @IsUUID('4')
  randomSubjectId?: string | null;

  // ── RANDOM_CHAPTER ──────────────────────────────────────────────────
  @ApiPropertyOptional({ description: 'Chapter ID (RANDOM_CHAPTER)' })
  @IsOptional()
  @IsUUID('4')
  randomChapterId?: string | null;

  @ApiPropertyOptional({ enum: QuestionType, description: 'Lọc loại câu (RANDOM_SUBJECT / RANDOM_CHAPTER)' })
  @IsOptional()
  @IsEnum(QuestionType)
  randomType?: QuestionType | null;

  @ApiPropertyOptional({ description: 'Số câu sample (RANDOM_SUBJECT / RANDOM_CHAPTER)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  randomCount?: number | null;

  /**
   * Phase 1 (Level axis) — filter Level TUỲ CHỌN, kết hợp thêm với
   * RANDOM_SUBJECT hoặc RANDOM_CHAPTER. KHÔNG dùng cho STATIC/RANDOM_CURATED.
   */
  @ApiPropertyOptional({ description: 'Level ID (lọc tuỳ chọn — RANDOM_SUBJECT / RANDOM_CHAPTER)' })
  @IsOptional()
  @IsUUID('4')
  randomLevelId?: string | null;

  // ── Cả 2 random mode ──────────────────────────────────────────────
  @ApiPropertyOptional({ type: DifficultyMixDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DifficultyMixDto)
  difficultyMix?: DifficultyMixDto | null;
}
