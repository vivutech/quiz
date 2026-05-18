import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name: string;

  /**
   * Slug cho URL `/learn/practice/c/[slug]`. Optional — service auto-generate
   * từ name (slugify Vietnamese) nếu không truyền. Phải lowercase, chỉ a-z, 0-9, -.
   */
  @ApiPropertyOptional({ pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug phải lowercase, chỉ a-z, 0-9 và dấu gạch ngang',
  })
  slug?: string;
}
