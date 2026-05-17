import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
} from 'class-validator';

export class CreateExamThemeDto {
  @ApiProperty({ example: 'custom_ocean' })
  @IsString()
  @Matches(/^[a-z][a-z0-9_]{0,38}$/, {
    message: 'key phải bắt đầu bằng chữ thường, chỉ chứa a-z 0-9 _ (1-39 ký tự)',
  })
  key: string;

  @ApiProperty({ example: 'Ocean Custom' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  label: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'linear-gradient(135deg, #0ea5e9, #6366f1)' })
  @IsString()
  @MaxLength(500)
  @Matches(/^linear-gradient/, { message: 'gradient phải bắt đầu bằng "linear-gradient"' })
  gradient: string;

  @ApiProperty({ example: '#0ea5e9' })
  @IsHexColor()
  accentColor: string;

  @ApiProperty({ example: '#0369a1' })
  @IsHexColor()
  previewColor: string;

  @ApiPropertyOptional({ description: 'URL ảnh nền (S3/CDN). Để trống = chỉ gradient.' })
  @IsOptional()
  @IsUrl({ require_tld: false })
  @MaxLength(1000)
  bgImageUrl?: string | null;

  @ApiPropertyOptional({
    description: 'Opacity của lớp ảnh nền (0..1). Default 0.3.',
    default: 0.3,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  bgImageOpacity?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
