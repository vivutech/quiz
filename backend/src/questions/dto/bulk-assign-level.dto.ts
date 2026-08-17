import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsOptional, IsUUID, ValidateIf } from 'class-validator';

export class BulkAssignLevelDto {
  @ApiProperty({ type: [String], description: 'Danh sách ID câu hỏi (tối đa 500)' })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @IsUUID('4', { each: true })
  questionIds: string[];

  @ApiPropertyOptional({
    description: 'Level cần gán. Gửi null để GỠ Level khỏi các câu đã chọn.',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  levelId?: string | null;
}
