import { ApiPropertyOptional } from '@nestjs/swagger';
import { CourseProgressionMode } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateCourseDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    enum: CourseProgressionMode,
    description:
      'CLASS (mặc định — khối ngoại ngữ dùng Lớp) | LEVEL (khối dùng trục Level — Phase 1/4, D6)',
  })
  @IsOptional()
  @IsEnum(CourseProgressionMode)
  progressionMode?: CourseProgressionMode;
}
