import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateSeoOverrideDto {
  @ApiProperty({ example: '/learn' })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  pathPattern: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  ogImage?: string;

  @ApiPropertyOptional({ example: 'index,follow' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  robots?: string;

  @ApiPropertyOptional({ description: 'JSON-LD object (Schema.org)' })
  @IsOptional()
  @IsObject()
  jsonLd?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customHead?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
