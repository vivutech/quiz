import { ApiProperty } from '@nestjs/swagger';

/**
 * Body cho PATCH /settings/system/:category — map shortKey → JSON value bất kỳ.
 * Không validate cấu trúc cứng vì shape phụ thuộc category; controller dùng
 * `Record<string, unknown>` trực tiếp.
 */
export class BulkUpsertSettingsDto {
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'Map shortKey → value (any JSON). shortKey không gồm prefix category.',
  })
  data?: Record<string, unknown>;
}
