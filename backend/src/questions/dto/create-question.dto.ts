import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { QuestionDifficulty, QuestionType } from '@prisma/client';
import { IsArray, IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateQuestionDto {
  @ApiProperty()
  @IsUUID()
  topicId: string;

  @ApiProperty({ enum: QuestionType })
  @IsEnum(QuestionType)
  type: QuestionType;

  @ApiProperty()
  @IsString()
  content: string;

  @ApiPropertyOptional({
    description:
      "Mã câu (Question ID). Để trống: hệ thống tự sinh TOPIC_CODE-TYPE_CODE-00001 (chủ đề phải có code). Có giá trị: phải duy nhất.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  sourceQuestionId?: string;

  @ApiPropertyOptional({
    description:
      "Chuỗi phân cấp gộp từ các cột Question Pool Level 1..N (ví dụ: BỘ CÂU HỎI / Luật / ...).",
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  poolPath?: string;

  @ApiProperty({ enum: QuestionDifficulty })
  @IsEnum(QuestionDifficulty)
  difficulty: QuestionDifficulty;

  @ApiPropertyOptional({ type: [String], description: 'Tag ids' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  tagIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  options?: unknown;

  @ApiPropertyOptional()
  @IsOptional()
  correctAnswer?: unknown;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sampleAnswer?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  explanation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  mediaUrls?: unknown;
}
