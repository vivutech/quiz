import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CourseProgressionMode } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateCourseDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: CourseProgressionMode, default: 'CLASS' })
  @IsOptional()
  @IsEnum(CourseProgressionMode)
  progressionMode?: CourseProgressionMode;
}
