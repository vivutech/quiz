import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { QuestionDifficulty, QuestionType } from '@prisma/client';
import { IsArray, IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateQuestionDto {
  /**
   * Một trong 2 phải có: `chapterId` (recommended) HOẶC `topicId` (subject-level shorthand).
   *  - Gửi `chapterId` → backend derive Subject từ chapter.subjectId (canonical path,
   *    dùng cho form Create/Edit Question trong CMS — user chọn đúng chương).
   *  - Gửi `topicId` only → backend auto-assign vào default chapter của Subject.
   *    Use case: bulk import (CSV/JSON/Excel) khi nguồn dữ liệu chỉ có cột "Môn học",
   *    không có thông tin chương — tránh bắt FE pre-resolve chapter cho từng dòng.
   *  - Cả 2 cùng gửi → backend validate chapter.subjectId === topicId, không khớp → 400.
   *
   * Phase 5b note: tên field giữ là `topicId` để backwards-compat với importer scripts +
   * FE legacy code; ngữ nghĩa thực = subjectId (môn học). KHÔNG deprecate vì bulk import
   * legitimate cần escape hatch này — backend column `topic_id` đã DROP, nhưng API
   * surface giữ nguyên.
   */
  @ApiPropertyOptional({
    description:
      'Subject UUID. Dùng cho bulk import (chỉ có thông tin môn). Form CMS recommend dùng `chapterId` thay thế.',
  })
  @IsOptional()
  @IsUUID()
  topicId?: string;

  @ApiPropertyOptional({
    description: 'Chapter UUID (recommended). Subject auto-derive từ chapter.subjectId.',
  })
  @IsOptional()
  @IsUUID()
  chapterId?: string;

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

  /**
   * Phase 1 (Level axis) — trục năng lực, độc lập với `difficulty`. Optional:
   * câu hỏi chưa gán Level vẫn hợp lệ (không bị lọc khỏi section không filter Level).
   * `null` = bỏ gán Level (chỉ ý nghĩa khi update); `undefined` = giữ nguyên.
   */
  @ApiPropertyOptional({ description: 'Level UUID (trục năng lực, độc lập với difficulty). null = bỏ gán' })
  @IsOptional()
  @IsUUID()
  levelId?: string | null;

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

  @ApiPropertyOptional({
    description: 'Rubric chấm câu tự luận — mảng tiêu chí [{ criterion, weight, description? }]',
  })
  @IsOptional()
  gradingRubric?: unknown;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  explanation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  mediaUrls?: unknown;
}
