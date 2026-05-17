import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { SubjectStatus } from '@prisma/client';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { CreateTopicDto } from './create-topic.dto';

/**
 * Admin update DTO. Extends Create with optional fields landed in Phase 1
 * of the topic-follow system: description, slug (unique), imageUrl (S3
 * URL), and lifecycle status (ACTIVE / HIDDEN / ARCHIVED).
 *
 * Why imageUrl is a string-URL instead of a multipart upload: clients
 * (CMS) PUT the file directly to S3/MinIO via /storage/presign, then
 * PATCH the topic with the resulting public URL. Keeps upload off the
 * Nest process. AC-014 mime validation is enforced at the FE Upload
 * component (`accept="image/*"` + beforeUpload check); BE here only
 * validates URL shape and length.
 */
export class UpdateTopicDto extends PartialType(CreateTopicDto) {
  @ApiPropertyOptional({
    description: 'Mô tả ngắn cho chủ đề (hiển thị ở picker và topic detail)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({
    description: 'URL slug cho /learn/topics/[slug]. Lowercase, dash-separated.',
    example: 'bao-hiem-nhan-tho',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug chỉ được chứa lowercase a-z, 0-9, dấu gạch giữa các cụm',
  })
  slug?: string;

  @ApiPropertyOptional({
    description:
      'URL ảnh cover (đã upload lên S3/MinIO của hệ thống). FE chặn mime sai ở Upload component. Gửi chuỗi rỗng "" để xoá ảnh.',
  })
  @IsOptional()
  // @IsUrl only runs when the value is non-empty — empty string means "clear the
  // cover image" (service sets imageUrl=null). @IsOptional handles null/undefined.
  @ValidateIf((o: UpdateTopicDto) => typeof o.imageUrl === 'string' && o.imageUrl.trim() !== '')
  @IsString()
  @IsUrl({ require_tld: false }, { message: 'imageUrl phải là URL hợp lệ' })
  @MaxLength(500)
  imageUrl?: string;

  @ApiPropertyOptional({
    enum: ['ACTIVE', 'HIDDEN', 'ARCHIVED'],
    description:
      'ACTIVE: visible everywhere; HIDDEN: ẩn khỏi picker nhưng deep-link vẫn hoạt động; ARCHIVED: ẩn hoàn toàn + force-unfollow.',
  })
  @IsOptional()
  @IsEnum(['ACTIVE', 'HIDDEN', 'ARCHIVED'] as const)
  status?: SubjectStatus;

  /**
   * Mã icon từ catalog `topic-icons.ts` ở FE (ví dụ "BookOutlined").
   * Gửi chuỗi rỗng "" để xoá (service set null → fallback emoji).
   */
  @ApiPropertyOptional({
    description: 'Mã icon từ catalog @ant-design/icons (vd "BookOutlined"). Empty string để clear.',
    example: 'BookOutlined',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^([A-Za-z0-9]+)?$/, { message: 'iconCode chỉ chứa A-Z, a-z, 0-9 (hoặc rỗng)' })
  iconCode?: string;
}
