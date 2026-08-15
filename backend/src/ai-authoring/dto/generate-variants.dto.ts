import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class GenerateVariantsDto {
  @ApiPropertyOptional({ description: 'Số biến thể muốn sinh (1–10)', default: 3 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  count?: number;

  @ApiPropertyOptional({ enum: ['anthropic', 'openai', 'google', 'gemma'] })
  @IsOptional()
  @IsIn(['anthropic', 'openai', 'google', 'gemma'])
  provider?: 'anthropic' | 'openai' | 'google' | 'gemma';
}

export class AiVerifyDto {
  @ApiPropertyOptional({ enum: ['anthropic', 'openai', 'google', 'gemma'] })
  @IsOptional()
  @IsIn(['anthropic', 'openai', 'google', 'gemma'])
  provider?: 'anthropic' | 'openai' | 'google' | 'gemma';
}
