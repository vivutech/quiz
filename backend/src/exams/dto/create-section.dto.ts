import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
 * Tạo section mới. Kế thừa SectionModeConfigDto để hỗ trợ mode + per-mode
 * config (STATIC / RANDOM_SUBJECT / RANDOM_CURATED). Nếu admin không gửi
 * `mode` → schema default STATIC, hành vi giữ như cũ.
 */
export class CreateExamSectionDto extends SectionModeConfigDto {
  @ApiProperty()
  @IsInt()
  @Min(0)
  orderIndex: number;

  /**
   * Mã phần. Optional — nếu admin để trống, service sẽ auto-gen từ 2 chữ cái
   * đầu của title (uppercase) + suffix 00..99 để tránh trùng trong cùng đề.
   * Vd: title "Phần I — Đọc hiểu" → "PI", "PI01", "PI02"…
   */
  @ApiPropertyOptional({ maxLength: 50 })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  code?: string;

  @ApiProperty({ maxLength: 500 })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  title: string;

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
   * Phase X — Inline question picker. Khi tạo section STATIC hoặc
   * RANDOM_CURATED, admin có thể gửi luôn danh sách câu vào pool. Service tạo
   * section + bulk insert ExamQuestion rows trong cùng transaction. Bỏ trống
   * cho RANDOM_SUBJECT (sẽ throw nếu gửi).
   */
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  questionIds?: string[];

  /** Điểm mặc định cho mỗi câu được insert qua questionIds (default 1). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  pointsPerQuestion?: number;
}
