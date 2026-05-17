import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AssignmentScheduleMode } from '@prisma/client';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateWeeklyPlanDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  weekNumber!: number;

  @ApiProperty({ example: 'Tuần 1: Phương trình bậc 2' })
  @IsString()
  @MaxLength(255)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: AssignmentScheduleMode, default: AssignmentScheduleMode.RELATIVE })
  @IsOptional()
  @IsEnum(AssignmentScheduleMode)
  scheduleMode?: AssignmentScheduleMode;

  @ApiPropertyOptional({ description: 'ABSOLUTE: ISO datetime mở' })
  @IsOptional()
  @IsISO8601()
  startsAt?: string;

  @ApiPropertyOptional({ description: 'ABSOLUTE: ISO datetime kết thúc' })
  @IsOptional()
  @IsISO8601()
  endsAt?: string;

  @ApiPropertyOptional({ description: 'RELATIVE: số ngày từ Class.startsAt cho thời điểm mở' })
  @IsOptional()
  @IsInt()
  @Min(0)
  offsetStartDays?: number;

  @ApiPropertyOptional({ description: 'RELATIVE: số ngày kết thúc tuần từ Class.startsAt' })
  @IsOptional()
  @IsInt()
  @Min(0)
  offsetEndDays?: number;
}
