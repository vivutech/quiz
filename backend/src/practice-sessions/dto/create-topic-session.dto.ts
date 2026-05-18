import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsObject,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

/** % phân bổ độ khó. Tổng phải = 100. */
export class DifficultyMixDto {
  @ApiProperty({ minimum: 0, maximum: 100, description: '% câu Dễ' })
  @IsInt()
  @Min(0)
  @Max(100)
  EASY!: number;

  @ApiProperty({ minimum: 0, maximum: 100, description: '% câu Trung bình' })
  @IsInt()
  @Min(0)
  @Max(100)
  MEDIUM!: number;

  @ApiProperty({ minimum: 0, maximum: 100, description: '% câu Khó' })
  @IsInt()
  @Min(0)
  @Max(100)
  HARD!: number;
}

/**
 * 1 allocation = 1 môn + (optional) danh sách chương + tỉ lệ % câu phân bổ.
 * Nếu chapterIds rỗng → lấy từ tất cả chương của môn đó.
 */
export class SubjectAllocationDto {
  @ApiProperty({ description: 'Subject UUID' })
  @IsUUID('4')
  subjectId!: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Chapter UUIDs trong môn này (optional, empty = cả môn)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  chapterIds?: string[];

  @ApiProperty({
    minimum: 1,
    maximum: 100,
    description: '% câu phân bổ cho môn này (sum tất cả allocations phải = 100)',
  })
  @IsInt()
  @Min(1)
  @Max(100)
  percentage!: number;
}

/** Tạo phiên ôn luyện theo 1 hoặc nhiều môn học. */
export class CreateTopicSessionDto {
  /**
   * P-A: Multi-subject allocations với percentage per subject.
   * Recommended cho FE mới (sum percentage = 100).
   * Nếu rỗng → fallback legacy subjectIds/chapterIds (1 allocation 100%).
   */
  @ApiPropertyOptional({
    type: [SubjectAllocationDto],
    description: 'Multi-subject allocations với percentage. Recommended cho FE 2026+.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => SubjectAllocationDto)
  subjectAllocations?: SubjectAllocationDto[];

  /**
   * Legacy single-bucket: subjectIds (1-5 môn, chia đều). Giữ cho FE cũ
   * + scripts. Bỏ qua nếu subjectAllocations có.
   */
  @ApiPropertyOptional({
    type: [String],
    description: 'Legacy: Danh sách Subject UUID (1-5). Bỏ qua nếu subjectAllocations có.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @IsUUID('4', { each: true })
  subjectIds?: string[];

  /**
   * Legacy: chapter override flat list. Bỏ qua nếu subjectAllocations có.
   */
  @ApiPropertyOptional({
    type: [String],
    description: 'Legacy: Chapter UUID flat. Bỏ qua nếu subjectAllocations có.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  chapterIds?: string[];

  @ApiProperty({
    minimum: 5,
    maximum: 100,
    description: 'Số câu trong phiên (mặc định 10)',
    default: 10,
  })
  @IsInt()
  @Min(5)
  @Max(100)
  totalQuestions!: number;

  @ApiPropertyOptional({
    type: DifficultyMixDto,
    description: 'Phân bổ độ khó. Mặc định { EASY: 30, MEDIUM: 50, HARD: 20 }',
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => DifficultyMixDto)
  difficultyMix?: DifficultyMixDto;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 180,
    description: 'Thời gian giới hạn (phút). null = không giới hạn (mặc định cho ôn luyện).',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(180)
  timeLimitMins?: number;

  @ApiPropertyOptional({
    description: 'Hiện đáp án + giải thích sau mỗi câu. Mặc định: true.',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  revealAnswers?: boolean;
}
