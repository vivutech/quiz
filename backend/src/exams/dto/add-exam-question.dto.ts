import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNumber, IsUUID, Min } from 'class-validator';

/**
 * Phase X — Pool slot (groupId) field retired. questionId is now required.
 * UI mới (section editor) không gọi endpoint này; giữ lại cho backward compat
 * trong các script seed / external integration.
 */
export class AddExamQuestionDto {
  @ApiProperty()
  @IsUUID()
  sectionId: string;

  @ApiProperty({ description: 'Thứ tự trong phần' })
  @IsInt()
  @Min(0)
  orderIndex: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  points: number;

  @ApiProperty({ description: 'Câu cố định gắn vào section' })
  @IsUUID()
  questionId: string;
}
