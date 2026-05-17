import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsHexColor,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

/** Cập nhật theme — không cho đổi `key` (đặc biệt với built-in). */
export class UpdateExamThemeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  label?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Matches(/^linear-gradient/, { message: 'gradient phải bắt đầu bằng "linear-gradient"' })
  gradient?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsHexColor()
  accentColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsHexColor()
  previewColor?: string;

  @ApiPropertyOptional({ nullable: true, description: 'null = xoá ảnh nền' })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined && v !== '')
  @IsUrl({ require_tld: false })
  @MaxLength(1000)
  bgImageUrl?: string | null;

  @ApiPropertyOptional({ description: 'Opacity 0..1' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  bgImageOpacity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
