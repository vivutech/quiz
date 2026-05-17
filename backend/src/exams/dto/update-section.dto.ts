import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { SectionModeConfigDto } from './section-mode-config.dto';

/**
 * Update section — partial của Create. Kế thừa SectionModeConfigDto cho phép
 * admin đổi mode + config; service layer xử lý wipe data khi đổi mode.
 */
export class UpdateExamSectionDto extends SectionModeConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  instruction?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  timeLimitMins?: number;

  @ApiPropertyOptional()
  @IsOptional()
  maxScore?: number;

  /**
   * Phase X — Inline question picker. Khi update section STATIC/RANDOM_CURATED,
   * admin có thể gửi list câu MỚI; service sẽ diff với list hiện tại (add những
   * câu mới, remove những câu không còn trong list). Bỏ trống = không đụng tới
   * câu hỏi (chỉ update metadata/mode).
   */
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  questionIds?: string[];

  /** Điểm mặc định cho câu mới được insert (default 1). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  pointsPerQuestion?: number;
}
