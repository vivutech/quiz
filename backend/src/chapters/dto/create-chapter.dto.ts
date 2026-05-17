import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min, MinLength } from 'class-validator';

export enum ChapterStatusDto {
  ACTIVE = 'ACTIVE',
  HIDDEN = 'HIDDEN',
  ARCHIVED = 'ARCHIVED',
}

export class CreateChapterDto {
  @ApiProperty({ format: 'uuid', description: 'Subject (Môn học) ID' })
  @IsUUID('4')
  subjectId!: string;

  @ApiPropertyOptional({
    description: 'Mã chương — auto-gen "CHnn" nếu blank. Unique trong subject.',
    minLength: 1,
    maxLength: 32,
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  code?: string;

  @ApiProperty({ description: 'Tên chương', maxLength: 255 })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({ description: 'Mô tả chi tiết' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Thứ tự trong UI list', default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number;

  @ApiPropertyOptional({ enum: ChapterStatusDto, default: ChapterStatusDto.ACTIVE })
  @IsOptional()
  @IsEnum(ChapterStatusDto)
  status?: ChapterStatusDto;
}
