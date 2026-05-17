import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsNumber, IsOptional, IsString, IsUUID, Min, ValidateNested } from 'class-validator';

export class GradeDetailItemDto {
  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty({ description: 'Điểm đạt được cho chi tiết này' })
  @IsNumber()
  @Min(0)
  scoreEarned: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  teacherComment?: string;
}

export class GradeAttemptDto {
  @ApiProperty({ type: [GradeDetailItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GradeDetailItemDto)
  details: GradeDetailItemDto[];

  @ApiPropertyOptional({
    description:
      'Nhận xét chung cho cả lượt thi. Học viên thấy ở trang kết quả như feedback tổng hợp. Truyền chuỗi rỗng để xoá.',
  })
  @IsOptional()
  @IsString()
  teacherFeedback?: string;
}
