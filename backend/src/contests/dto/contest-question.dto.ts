import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMinSize, ArrayUnique, IsArray, IsInt, IsNumber, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

/** Thêm 1 câu hỏi từ ngân hàng vào cuộc thi. */
export class AddContestQuestionDto {
  @ApiProperty({ description: 'Id câu hỏi trong ngân hàng (Question.id)' })
  @IsUUID('4')
  questionId: string;

  @ApiPropertyOptional({ description: 'Điểm cho câu này. Mặc định 1.' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000)
  points?: number;
}

/** Thêm nhiều câu hỏi cùng lúc (mở từ picker). */
export class BulkAddContestQuestionsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  questionIds: string[];

  @ApiPropertyOptional({ description: 'Điểm áp cho tất cả câu thêm mới. Mặc định 1.' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000)
  points?: number;
}

/** Cập nhật điểm của 1 slot câu hỏi trong cuộc thi. */
export class UpdateContestQuestionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000)
  points?: number;
}

/** Đổi thứ tự toàn bộ câu hỏi trong cuộc thi. */
export class ReorderContestQuestionsDto {
  @ApiProperty({ type: [String], description: 'Danh sách id ExamQuestion theo thứ tự mới' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  slotIds: string[];
}
