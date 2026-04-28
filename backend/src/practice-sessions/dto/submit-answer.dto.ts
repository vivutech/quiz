import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Allow, IsInt, IsOptional, Min } from 'class-validator';

export class SubmitAnswerDto {
  @ApiProperty({ description: 'Vị trí câu trong phiên (0-based)', minimum: 0 })
  @IsInt()
  @Min(0)
  position!: number;

  @ApiProperty({
    description: 'Đáp án của học viên. Format tuỳ loại câu hỏi (string, string[], object).',
  })
  // userAnswer có thể là string, string[], object — không validate cấu trúc cụ thể.
  // Dùng @Allow() để bypass forbidNonWhitelisted của ValidationPipe global.
  @Allow()
  userAnswer!: unknown;

  @ApiPropertyOptional({
    description: 'Số giây đã dùng cho câu này (client gửi lên để theo dõi tốc độ).',
    minimum: 0,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  timeSpentSec?: number;
}
