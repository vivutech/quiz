import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ContestPickMode,
  ContestRankCriteria,
  ContestStatus,
  ExamDisplayMode,
} from '@prisma/client';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateContestDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  title?: string;

  @ApiPropertyOptional({ maxLength: 64, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  shortDesc?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bannerUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  minLevel?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  maxLevel?: number | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  departmentIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  maxAttemptsPerUser?: number | null;

  @ApiPropertyOptional({ enum: ContestPickMode })
  @IsOptional()
  @IsEnum(ContestPickMode)
  pickMode?: ContestPickMode;

  @ApiPropertyOptional({ description: 'Thời gian làm bài (phút). null = không giới hạn.' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  timeLimitMins?: number | null;

  @ApiPropertyOptional({ enum: ExamDisplayMode })
  @IsOptional()
  @IsEnum(ExamDisplayMode)
  displayMode?: ExamDisplayMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  leaderboardEnabled?: boolean;

  @ApiPropertyOptional({ enum: ContestRankCriteria })
  @IsOptional()
  @IsEnum(ContestRankCriteria)
  rankCriteria?: ContestRankCriteria;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  topN?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  announceAfterEnd?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showOnHome?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showCountdown?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional({ enum: ContestStatus })
  @IsOptional()
  @IsEnum(ContestStatus)
  status?: ContestStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowPreRegister?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showRegistrants?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsDateString()
  registerDeadline?: string | null;
}
