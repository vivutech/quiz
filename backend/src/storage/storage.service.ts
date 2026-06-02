import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  PutObjectCommand,
  S3Client,
  ListObjectsV2Command,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
  PutBucketPolicyCommand,
  PutBucketCorsCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client | null;
  private readonly bucket: string;
  private readonly publicBase: string | undefined;
  private readonly creds: { accessKeyId: string; secretAccessKey: string } | null;
  private readonly region: string;

  get s3Client() {
    return this.client;
  }

  get bucketName() {
    return this.bucket;
  }

  constructor(private readonly config: ConfigService) {
    const endpoint = config.get<string>('S3_ENDPOINT');
    const region = config.get<string>('S3_REGION') || 'us-east-1';
    const accessKey = config.get<string>('S3_ACCESS_KEY');
    const secretKey = config.get<string>('S3_SECRET_KEY');
    this.bucket = config.get<string>('S3_BUCKET') || 'squiz-uploads';
    this.publicBase = config.get<string>('S3_PUBLIC_BASE_URL');
    this.region = region;
    this.creds = accessKey && secretKey ? { accessKeyId: accessKey, secretAccessKey: secretKey } : null;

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

  async onModuleInit() {
    try {
      await this.ensureBucketExists();
    } catch (e) {
      this.logger.warn(
        'ensureBucketExists khi khởi động: ' + (e instanceof Error ? e.message : String(e)),
      );
    }
  }

  // vbsec M9: bucket public-read → chỉ cho upload các content-type an toàn.
  // KHÔNG cho image/svg+xml, text/html, *.xml… (chứa script → stored XSS khi
  // browser mở trực tiếp object URL công khai).
  private static readonly ALLOWED_CONTENT_TYPES = new Set([
    'image/png',
    'image/jpeg',
    'image/gif',
    'image/webp',
    'image/avif',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
    'application/vnd.openxmlformats-officedocument.presentationml.presentation', // .pptx
    'text/csv',
  ]);

  async getPresignedPutUrl(key: string, contentType: string, expiresSec = 3600) {
    if (!this.client) throw new Error('S3/MinIO chưa cấu hình');

    // Chặn path-traversal/absolute trong object key.
    const safeKey = (key ?? '').replace(/^\/+/, '');
    if (!safeKey || safeKey.includes('..') || safeKey.includes('\\')) {
      throw new BadRequestException('key không hợp lệ.');
    }
    const ct = (contentType || '').split(';')[0].trim().toLowerCase();
    if (!StorageService.ALLOWED_CONTENT_TYPES.has(ct)) {
      throw new BadRequestException(
        `contentType "${ct}" không được phép upload. Chỉ chấp nhận ảnh (png/jpeg/gif/webp/avif), pdf, docx, xlsx, pptx, csv.`,
      );
    }

    const cmd = new PutObjectCommand({
      Bucket: this.bucket,
      Key: safeKey,
      ContentType: ct,
    });

    let uploadUrl = await getSignedUrl(this.client, cmd, { expiresIn: expiresSec });

    if (this.publicBase && this.creds) {
      try {
        const origin = new URL(this.publicBase).origin;
        const signer = new S3Client({
          region: this.region,
          endpoint: origin,
          credentials: this.creds,
          forcePathStyle: true,
        });
        uploadUrl = await getSignedUrl(signer, cmd, { expiresIn: expiresSec });
      } catch (e) {
        this.logger.warn('Không tạo được presign public; trả về presign nội bộ', e as Error);
      }
    }

    let downloadUrl: string | undefined;
    try {
      const getCmd = new GetObjectCommand({ Bucket: this.bucket, Key: safeKey });
      if (this.publicBase && this.creds) {
        const origin = new URL(this.publicBase).origin;
        const signer = new S3Client({
          region: this.region,
          endpoint: origin,
          credentials: this.creds,
          forcePathStyle: true,
        });
        downloadUrl = await getSignedUrl(signer, getCmd, { expiresIn: expiresSec });
      } else {
        downloadUrl = await getSignedUrl(this.client, getCmd, { expiresIn: expiresSec });
      }
    } catch (e) {
      this.logger.warn('Không tạo được presign GET public', e as Error);
    }

    return {
      uploadUrl,
      key: safeKey,
      bucket: this.bucket,
      publicUrl: this.publicBase ? `${this.publicBase.replace(/\/$/, '')}/${safeKey}` : undefined,
      downloadUrl,
      expiresIn: expiresSec,
    };
  }

  /** Upload buffer trực tiếp từ server (dùng cho avatar/cover upload qua multipart). */
  async uploadBuffer(key: string, buffer: Buffer, contentType: string): Promise<string> {
    if (!this.client) throw new Error('S3/MinIO chưa cấu hình');
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      }),
    );
    return this.publicBase
      ? `${this.publicBase.replace(/\/$/, '')}/${key}`
      : `${key}`;
  }

  async listObjects(prefix = '', maxKeys = 100) {
    if (!this.client) throw new Error('S3/MinIO chưa cấu hình');
    const cmd = new ListObjectsV2Command({ Bucket: this.bucket, Prefix: prefix || undefined, MaxKeys: maxKeys });
    const res = await this.client.send(cmd);
    const items = (res.Contents || []).map((c) => ({ key: c.Key, size: c.Size, lastModified: c.LastModified }));
    return { items, isTruncated: !!res.IsTruncated, nextContinuationToken: (res.NextContinuationToken as string) || undefined };
  }

  async deleteObject(key: string) {
    if (!this.client) throw new Error('S3/MinIO chưa cấu hình');
    const cmd = new DeleteObjectCommand({ Bucket: this.bucket, Key: key });
    await this.client.send(cmd);
    return { success: true };
  }

  /** Presigned PUT/GET từ trình duyệt cần CORS trên bucket (khác origin với MinIO :9000). */
  private async syncBucketCors() {
    if (!this.client) return;
    const raw = this.config.get<string>('CORS_ORIGIN');
    const fromEnv = raw
      ? raw.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const origins =
      fromEnv.length > 0
        ? fromEnv
        : [
            'http://localhost:3000',
            'http://localhost:3001',
            'http://localhost:3002',
            'http://127.0.0.1:3000',
            'http://127.0.0.1:3001',
            'http://127.0.0.1:3002',
          ];
    try {
      await this.client.send(
        new PutBucketCorsCommand({
          Bucket: this.bucket,
          CORSConfiguration: {
            CORSRules: [
              {
                AllowedOrigins: origins,
                AllowedMethods: ['GET', 'PUT', 'POST', 'DELETE', 'HEAD'],
                AllowedHeaders: ['*'],
                ExposeHeaders: ['ETag', 'Content-Length', 'x-amz-request-id', 'x-amz-version-id'],
                MaxAgeSeconds: 3600,
              },
            ],
          },
        }),
      );
      this.logger.log(`Đã đồng bộ CORS bucket S3/MinIO cho: ${origins.join(', ')}`);
    } catch (err) {
      this.logger.warn(`Không gán CORS cho bucket: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Ensure that the configured bucket exists. If missing, attempt to create it and apply a public GET policy.
  async ensureBucketExists() {
    if (!this.client) {
      this.logger.warn('S3/MinIO chưa cấu hình — skip ensureBucketExists');
      return;
    }

    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch (e: any) {
      // If bucket not found, try to create it
      if (e.name === 'NotFound' || e.$metadata?.httpStatusCode === 404) {
        this.logger.warn(`Bucket "${this.bucket}" not found. Creating...`);
        await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));

        // Apply permissive GET policy so objects can be read from browser if publicBase is used
        const policy = {
          Version: '2012-10-17',
          Statement: [
            {
              Effect: 'Allow',
              Principal: '*',
              Action: 's3:GetObject',
              Resource: `arn:aws:s3:::${this.bucket}/*`,
            },
          ],
        };

        try {
          await this.client.send(new PutBucketPolicyCommand({ Bucket: this.bucket, Policy: JSON.stringify(policy) }));
        } catch (err) {
          this.logger.warn('Failed to apply bucket policy', err as Error);
        }

        this.logger.log(`Bucket "${this.bucket}" created.`);
      } else {
        throw e;
      }
    }

    await this.syncBucketCors();
  }
}