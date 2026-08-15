import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateLevelDto {
  /** Mã Level ổn định (vd "L1"). Unique. Chỉ chữ hoa/số/gạch dưới. */
  @ApiProperty({ pattern: '^[A-Z0-9_]{1,32}$' })
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  @Matches(/^[A-Z0-9_]+$/, {
    message: 'code chỉ gồm chữ HOA, số và dấu gạch dưới',
  })
  code: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name: string;

  /** Thứ tự 1..N — quyết định lên/xuống Level. Phải unique. */
  @ApiProperty()
  @IsInt()
  @Min(1)
  orderIndex: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
