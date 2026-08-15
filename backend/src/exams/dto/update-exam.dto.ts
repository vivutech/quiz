import { ApiPropertyOptional } from '@nestjs/swagger';
import { ExamDisplayMode, ExamStatus, ExamType } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class UpdateExamDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  title?: string;

  @ApiPropertyOptional({ enum: ExamType })
  @IsOptional()
  @IsEnum(ExamType)
  type?: ExamType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  instruction?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  timeLimitMins?: number;

  // Phase X cleanup — `isDynamic` + `matrixConfig` removed from public API
  // (see CreateExamDto comment). Schema giữ field; DTO không expose.

  @ApiPropertyOptional({ enum: ExamDisplayMode })
  @IsOptional()
  @IsEnum(ExamDisplayMode)
  displayMode?: ExamDisplayMode;

  @ApiPropertyOptional({ enum: ExamStatus })
  @IsOptional()
  @IsEnum(ExamStatus)
  status?: ExamStatus;

  @ApiPropertyOptional({ type: [String], description: 'Gửi [] để mở cho mọi khoá học; không gửi = giữ nguyên.' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  courseIds?: string[];

  @ApiPropertyOptional({
    type: [String],
    description: 'Phase 2 (Level axis) — gửi [] để mở cho mọi Level; không gửi = giữ nguyên.',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  levelIds?: string[];

  @ApiPropertyOptional({ nullable: true, description: 'null = không giới hạn số lượt' })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsInt()
  @Min(1)
  maxAttemptsPerUser?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsDateString()
  availableFrom?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsDateString()
  availableUntil?: string | null;

  @ApiPropertyOptional({
    description: 'Cho phép xem đáp án sau khi nộp (true = mặc định, false = ẩn)',
  })
  @IsOptional()
  @IsBoolean()
  revealAnswersAfterSubmit?: boolean;

  @ApiPropertyOptional({
    nullable: true,
    description: 'ISO 8601 — thời điểm bắt đầu cho phép xem đáp án (chỉ áp dụng khi reveal=false)',
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsDateString()
  revealAnswersAt?: string | null;

  @ApiPropertyOptional({
    description: 'AI tự động chấm câu tự luận sau khi học viên nộp bài',
  })
  @IsOptional()
  @IsBoolean()
  aiAutoGradeEssay?: boolean;

  @ApiPropertyOptional({
    description: 'Theme preset cho màn làm bài (slate | ocean | forest | ...)',
  })
  @IsOptional()
  @IsString()
  themePreset?: string;

  /**
   * Phase B — Đề thi ↔ Chủ đề.
   * `null`     → để hệ thống tự chọn (auto-pick top topic ≥ 40% khi recompute,
   *             hoặc giữ NULL → đề tổng hợp).
   * `<topicId>` → admin override; recompute sẽ tôn trọng giá trị này, chỉ
   *               reset về NULL nếu topic chỉ định không còn câu hỏi nào trong đề.
   */
  @ApiPropertyOptional({
    nullable: true,
    description: 'ID topic làm "nhà chính" của đề. null = để hệ thống tự chọn.',
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsUUID('4')
  primarySubjectId?: string | null;
}
