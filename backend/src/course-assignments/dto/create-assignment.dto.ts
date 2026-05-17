import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AssignmentScheduleMode, CourseAssignmentType } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateAssignmentDto {
  @ApiProperty({ description: 'ID đề thi đã APPROVED' })
  @IsUUID()
  examId!: string;

  @ApiProperty({ enum: CourseAssignmentType })
  @IsEnum(CourseAssignmentType)
  type!: CourseAssignmentType;

  @ApiPropertyOptional({ description: 'Override tên hiển thị (nếu null dùng exam.title)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  title?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @ApiPropertyOptional({
    enum: AssignmentScheduleMode,
    description:
      'ABSOLUTE = dùng startsAt/endsAt; RELATIVE = dùng offset days theo Class.startsAt; NONE = không có lịch',
  })
  @IsOptional()
  @IsEnum(AssignmentScheduleMode)
  scheduleMode?: AssignmentScheduleMode;

  @ApiPropertyOptional({ description: 'ABSOLUTE: ISO datetime mở' })
  @IsOptional()
  @IsISO8601()
  startsAt?: string;

  @ApiPropertyOptional({ description: 'ABSOLUTE: ISO datetime đóng / hạn nộp' })
  @IsOptional()
  @IsISO8601()
  endsAt?: string;

  @ApiPropertyOptional({ description: 'RELATIVE: số ngày từ Class.startsAt cho thời điểm mở' })
  @IsOptional()
  @IsInt()
  @Min(0)
  offsetStartDays?: number;

  @ApiPropertyOptional({ description: 'RELATIVE: số ngày deadline từ Class.startsAt' })
  @IsOptional()
  @IsInt()
  @Min(0)
  offsetEndDays?: number;

  @ApiPropertyOptional({ description: 'Tuần số (cho WEEKLY_PLAN)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  weekNumber?: number;

  @ApiPropertyOptional({ description: 'Thứ tự hiển thị trong cùng group' })
  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}
