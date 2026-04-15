import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';

export class PatchQuestionGroupDto {
  @ApiPropertyOptional({ description: 'Số câu lấy ngẫu nhiên từ pool' })
  @IsOptional()
  @IsInt()
  @Min(1)
  pickCount?: number;
}

