import { ApiPropertyOptional } from '@nestjs/swagger';
import { ExamDisplayMode, ExamStatus } from '@prisma/client';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';

export class UpdateExamDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  instruction?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  timeLimitMins?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDynamic?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  matrixConfig?: Record<string, unknown>;

  @ApiPropertyOptional({ enum: ExamDisplayMode })
  @IsOptional()
  @IsEnum(ExamDisplayMode)
  displayMode?: ExamDisplayMode;

  @ApiPropertyOptional({ enum: ExamStatus })
  @IsOptional()
  @IsEnum(ExamStatus)
  status?: ExamStatus;
}
