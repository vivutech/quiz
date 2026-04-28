import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ExamDisplayMode, ExamType } from '@prisma/client';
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
} from 'class-validator';

export class CreateExamDto {
  @ApiProperty({ maxLength: 500 })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  title: string;

  @ApiPropertyOptional({
    enum: ExamType,
    description: 'Loại đề: PRACTICE (Ôn luyện) | MOCK (Thi thử) | CONTEST (Cuộc thi). Mặc định PRACTICE.',
  })
  @IsOptional()
  @IsEnum(ExamType)
  type?: ExamType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  instruction?: string;

  @ApiPropertyOptional({ description: 'Phút — null = không giới hạn' })
  @IsOptional()
  @IsInt()
  @Min(1)
  timeLimitMins?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDynamic?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  matrixConfig?: Record<string, unknown>;

  @ApiPropertyOptional({ enum: ExamDisplayMode })
  @IsOptional()
  @IsEnum(ExamDisplayMode)
  displayMode?: ExamDisplayMode;

  @ApiPropertyOptional({ type: [String], description: 'Đơn vị được phép thi. Rỗng/không gửi = mọi đơn vị.' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  departmentIds?: string[];

  @ApiPropertyOptional({ description: 'null = không giới hạn số lượt / user' })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxAttemptsPerUser?: number;

  @ApiPropertyOptional({ description: 'ISO 8601 — bắt đầu cho phép vào thi' })
  @IsOptional()
  @IsDateString()
  availableFrom?: string;

  @ApiPropertyOptional({ description: 'ISO 8601 — hết hạn vào thi' })
  @IsOptional()
  @IsDateString()
  availableUntil?: string;

  @ApiPropertyOptional({
    description:
      'Cho phép xem đáp án + giải thích sau khi nộp. Mặc định: true. Đặt false để chống share đáp án (vd kỳ thi nghiêm túc).',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  revealAnswersAfterSubmit?: boolean;

  @ApiPropertyOptional({
    description:
      'ISO 8601 — thời điểm bắt đầu cho phép xem đáp án (chỉ áp dụng khi revealAnswersAfterSubmit=false). null = không bao giờ.',
  })
  @IsOptional()
  @IsDateString()
  revealAnswersAt?: string;
}
