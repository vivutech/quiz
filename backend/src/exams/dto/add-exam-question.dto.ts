import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNumber, IsOptional, IsUUID, Min } from 'class-validator';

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

  @ApiPropertyOptional({ description: 'Câu cố định — bỏ trống nếu chỉ dùng pool (groupId)' })
  @IsOptional()
  @IsUUID()
  questionId?: string;

  @ApiPropertyOptional({ description: 'Slot gắn với pool — questionId null' })
  @IsOptional()
  @IsUUID()
  groupId?: string;
}
