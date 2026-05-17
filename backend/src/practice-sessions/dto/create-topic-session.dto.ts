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

/** Tạo phiên ôn luyện theo 1 hoặc nhiều chủ đề. */
export class CreateTopicSessionDto {
  @ApiProperty({
    type: [String],
    description: 'Danh sách Subject UUID (1–5 môn học)',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @IsUUID('4', { each: true })
  subjectIds!: string[];

  /**
   * (Tuỳ chọn) Danh sách Chapter UUID. Nếu có giá trị, override `subjectIds` —
   * pool câu hỏi sẽ chỉ lấy từ các chapter này (DEC-13).
   */
  @ApiPropertyOptional({
    type: [String],
    description: 'Danh sách Chapter UUID (tuỳ chọn). Nếu có, override subjectIds.',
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
