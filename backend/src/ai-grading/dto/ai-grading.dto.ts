import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsIn, IsObject, IsNumber, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export class AiProviderConfigDto {
  @ApiProperty({ example: 'sk-ant-...', description: 'API key của provider' })
  @IsString()
  apiKey: string;

  @ApiProperty({ example: 'claude-3-5-sonnet-20241022', description: 'Model ID' })
  @IsString()
  model: string;

  @ApiPropertyOptional({ example: 'http://localhost:11434', description: 'Base URL (cho Gemma/Ollama)' })
  @IsOptional()
  @IsString()
  baseUrl?: string;
}

export class UpsertAiGradingConfigDto {
  /**
   * B1 fix: optional vì PATCH partial-update semantics. FE có thể save chỉ
   * providers (đổi key) mà không touch defaultProvider, hoặc race condition
   * khi load() chưa xong. Backend keep existing nếu undefined.
   */
  @ApiPropertyOptional({ enum: ['anthropic', 'openai', 'google', 'gemma'] })
  @IsOptional()
  @IsIn(['anthropic', 'openai', 'google', 'gemma'])
  defaultProvider?: 'anthropic' | 'openai' | 'google' | 'gemma';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  providers?: {
    anthropic?: AiProviderConfigDto;
    openai?: AiProviderConfigDto;
    google?: AiProviderConfigDto;
    gemma?: AiProviderConfigDto;
  };
}

export class GradeEssayDto {
  @ApiProperty({ description: 'ID của ExamAttemptDetail cần chấm' })
  @IsString()
  detailId: string;

  @ApiPropertyOptional({ enum: ['anthropic', 'openai', 'google', 'gemma'] })
  @IsOptional()
  @IsIn(['anthropic', 'openai', 'google', 'gemma'])
  provider?: 'anthropic' | 'openai' | 'google' | 'gemma';
}

export class GradeAttemptEssaysDto {
  @ApiPropertyOptional({ enum: ['anthropic', 'openai', 'google', 'gemma'] })
  @IsOptional()
  @IsIn(['anthropic', 'openai', 'google', 'gemma'])
  provider?: 'anthropic' | 'openai' | 'google' | 'gemma';
}

export class TestProviderDto {
  @ApiProperty({ enum: ['anthropic', 'openai', 'google', 'gemma'] })
  @IsIn(['anthropic', 'openai', 'google', 'gemma'])
  provider: 'anthropic' | 'openai' | 'google' | 'gemma';

  @ApiProperty()
  @IsObject()
  @Type(() => AiProviderConfigDto)
  config: AiProviderConfigDto;
}
