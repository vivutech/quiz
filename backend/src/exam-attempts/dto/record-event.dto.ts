import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { ExamAttemptEventType } from '@prisma/client';

/**
 * 1 anti-cheat event ghi nhận từ FE.
 *
 * `clientEventId` là UUID FE tự gen — dùng để dedupe khi navigator.sendBeacon
 * retry (vd: browser tab close + re-open trong khi network glitch).
 */
export class RecordEventItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  clientEventId!: string;

  @ApiProperty({ enum: ExamAttemptEventType })
  @IsEnum(ExamAttemptEventType)
  type!: ExamAttemptEventType;

  @ApiProperty({ description: 'ISO timestamp khi event xảy ra ở client.' })
  @IsDateString()
  occurredAt!: string;

  @ApiPropertyOptional({ description: 'Duration ms (vd: tab hidden trong N ms).', minimum: 0, maximum: 3_600_000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3_600_000) // 1h max — value lớn hơn = client bug, reject
  durationMs?: number;

  @ApiPropertyOptional({ description: 'Free-form metadata (tab URL, key combo...). Tối đa 1KB sau JSON.stringify.' })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

/**
 * Batch endpoint nhận multiple events trong 1 request — FE buffer events
 * trong ~3s window rồi flush. Giảm overhead network.
 */
export class RecordEventsDto {
  @ApiProperty({ type: [RecordEventItemDto], description: 'Tối đa 50 events / batch.' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecordEventItemDto)
  events!: RecordEventItemDto[];
}
