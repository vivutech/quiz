import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class RegisterSubmissionDto {
  @ApiProperty()
  @IsUUID()
  questionId: string;

  @ApiProperty({ description: 'URL object sau khi upload (MinIO/S3 public hoặc path đã lưu)' })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  storageUrl: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  fileName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  mimeType?: string;

  @ApiPropertyOptional({ description: 'Kích thước file (bytes), chuỗi số' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  sizeBytes?: string;
}
