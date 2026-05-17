import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { ChapterStatusDto } from './create-chapter.dto';

/**
 * Sửa Chapter — không cho phép đổi `subjectId`, `code`, `isDefault`.
 */
export class UpdateChapterDto {
  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number;

  @ApiPropertyOptional({ enum: ChapterStatusDto })
  @IsOptional()
  @IsEnum(ChapterStatusDto)
  status?: ChapterStatusDto;
}
