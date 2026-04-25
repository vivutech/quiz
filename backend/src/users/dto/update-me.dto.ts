import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
} from 'class-validator';
import { UserGender } from '@prisma/client';

/** Chuyển empty string → undefined để @IsOptional() bỏ qua validation */
const trimToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

/** Fields a user can update on their own profile (no admin permission needed). */
export class UpdateMeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimToUndefined)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimToUndefined)
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimToUndefined)
  @IsString()
  @MaxLength(50)
  phone?: string;

  // ── Profile extended ─────────────────────────────────────────────────────

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimToUndefined)
  @IsUrl({ require_tld: false })
  @MaxLength(1000)
  avatarUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimToUndefined)
  @IsUrl({ require_tld: false })
  @MaxLength(1000)
  coverUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimToUndefined)
  @IsString()
  @MaxLength(500)
  bio?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimToUndefined)
  @IsString()
  @MaxLength(100)
  location?: string;

  @ApiPropertyOptional({ description: 'ISO date string YYYY-MM-DD' })
  @IsOptional()
  @Transform(trimToUndefined)
  @IsDateString()
  dateOfBirth?: string;

  @ApiPropertyOptional({ enum: UserGender })
  @IsOptional()
  @IsEnum(UserGender)
  gender?: UserGender;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimToUndefined)
  @IsUrl({ require_tld: false })
  @MaxLength(500)
  website?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  socialLinks?: {
    facebook?: string;
    linkedin?: string;
    zalo?: string;
    github?: string;
  };
}
