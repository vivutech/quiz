import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client | null;
  private readonly bucket: string;
  private readonly publicBase: string | undefined;

  constructor(private readonly config: ConfigService) {
    const endpoint = config.get<string>('S3_ENDPOINT');
    const region = config.get<string>('S3_REGION') || 'us-east-1';
    const accessKey = config.get<string>('S3_ACCESS_KEY');
    const secretKey = config.get<string>('S3_SECRET_KEY');
    this.bucket = config.get<string>('S3_BUCKET') || 'squiz-uploads';
    this.publicBase = config.get<string>('S3_PUBLIC_BASE_URL');
    if (!endpoint || !accessKey || !secretKey) {
      this.logger.warn('MinIO/S3 chưa cấu đủ — presign không dùng được');
      this.client = null;
      return;
    }
    this.client = new S3Client({
      region,
      endpoint,
      credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
      forcePathStyle: true,
    });
  }

  async getPresignedPutUrl(key: string, contentType: string, expiresSec = 3600) {
    if (!this.client) {
      throw new Error('S3/MinIO chưa cấu hình');
    }
    const cmd = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });
    const url = await getSignedUrl(this.client, cmd, { expiresIn: expiresSec });
    return {
      uploadUrl: url,
      key,
      bucket: this.bucket,
      publicUrl: this.publicBase ? `${this.publicBase.replace(/\/$/, '')}/${key}` : undefined,
      expiresIn: expiresSec,
    };
  }
}
