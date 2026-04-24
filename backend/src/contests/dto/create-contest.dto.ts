import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ContestPickMode,
  ContestRankCriteria,
  ExamDisplayMode,
} from '@prisma/client';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateContestDto {
  // ─── Thông tin cơ bản ───────────────────────────────
  @ApiProperty({ maxLength: 500 })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  title: string;

  @ApiPropertyOptional({ maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  shortDesc?: string;

  @ApiPropertyOptional({ description: 'Thể lệ / mô tả chi tiết (markdown hoặc plain text)' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bannerUrl?: string;

  // ─── Thời gian diễn ra ─────────────────────────────
  @ApiProperty({ description: 'ISO 8601 — thời điểm bắt đầu' })
  @IsDateString()
  startAt: string;

  @ApiProperty({ description: 'ISO 8601 — thời điểm kết thúc' })
  @IsDateString()
  endAt: string;

  // ─── Điều kiện tham gia ────────────────────────────
  @ApiPropertyOptional({ description: 'Level tối thiểu được phép tham gia' })
  @IsOptional()
  @IsInt()
  @Min(1)
  minLevel?: number;

  @ApiPropertyOptional({ description: 'Level tối đa được phép tham gia' })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxLevel?: number;

  @ApiPropertyOptional({ type: [String], description: 'Đơn vị được phép tham gia (rỗng = tất cả)' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  departmentIds?: string[];

  @ApiPropertyOptional({ description: 'Số lượt tham gia tối đa / user (null = không giới hạn)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxAttemptsPerUser?: number;

  // ─── Cấu hình đề ───────────────────────────────────
  @ApiPropertyOptional({ enum: ContestPickMode, default: ContestPickMode.FIXED })
  @IsOptional()
  @IsEnum(ContestPickMode)
  pickMode?: ContestPickMode;

  // ─── Cấu hình làm bài (sync xuống internal exam) ──
  @ApiPropertyOptional({ description: 'Thời gian làm bài (phút). null = không giới hạn.' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  timeLimitMins?: number;

  @ApiPropertyOptional({ enum: ExamDisplayMode, default: ExamDisplayMode.ONE_BY_ONE })
  @IsOptional()
  @IsEnum(ExamDisplayMode)
  displayMode?: ExamDisplayMode;

  // ─── Xếp hạng / công bố ────────────────────────────
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  leaderboardEnabled?: boolean;

  @ApiPropertyOptional({ enum: ContestRankCriteria, default: ContestRankCriteria.SCORE })
  @IsOptional()
  @IsEnum(ContestRankCriteria)
  rankCriteria?: ContestRankCriteria;

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  topN?: number;

  @ApiPropertyOptional({ description: 'Chỉ công bố kết quả sau khi cuộc thi kết thúc' })
  @IsOptional()
  @IsBoolean()
  announceAfterEnd?: boolean;

  // ─── Hiển thị ───────────────────────────────────────
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showOnHome?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showCountdown?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  // ─── Ghi danh trước ────────────────────────────────
  @ApiPropertyOptional({
    default: false,
    description: 'Cho phép học viên ghi danh trước khi cuộc thi bắt đầu',
  })
  @IsOptional()
  @IsBoolean()
  allowPreRegister?: boolean;

  @ApiPropertyOptional({
    default: false,
    description: 'Hiển thị danh sách người ghi danh cho học viên khác',
  })
  @IsOptional()
  @IsBoolean()
  showRegistrants?: boolean;

  @ApiPropertyOptional({
    description: 'Hạn chót ghi danh (ISO 8601). Bỏ trống = đến thời điểm bắt đầu.',
  })
  @IsOptional()
  @IsDateString()
  registerDeadline?: string;
}
