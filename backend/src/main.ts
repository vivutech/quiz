import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { resolveCorsOrigin } from './common/utils/cors-origin.util';

function maskDatabaseUrl(raw: string | undefined): string {
  if (!raw) return '(không có DATABASE_URL)';
  try {
    const u = new URL(raw.replace(/^postgresql:/i, 'http:'));
    const pass = u.password ? '***' : '';
    const auth = u.username ? `${u.username}:${pass}@` : '';
    return `${u.protocol.replace('http', 'postgresql')}//${auth}${u.hostname}:${u.port || '5432'}${u.pathname}${u.search}`;
  } catch {
    return '(DATABASE_URL không hợp lệ)';
  }
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // vbsec H1: tin tưởng 1 hop proxy (nginx) để Express lấy đúng client IP từ
  // X-Forwarded-For → rate-limit (throttler) key theo IP thật, không phải IP nginx.
  app.set('trust proxy', 1);
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[sQUIZ] DATABASE_URL đang dùng: ${maskDatabaseUrl(process.env.DATABASE_URL)}`);
  }
  // CORS: fail-closed ở prod khi thiếu CORS_ORIGIN (vbsec M1) — xem util.
  app.enableCors({
    origin: resolveCorsOrigin(),
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.setGlobalPrefix('api');

  // Swagger CHỈ bật ngoài production (vbsec M3) — tránh phơi API contract.
  if (process.env.NODE_ENV !== 'production') {
    const swagger = new DocumentBuilder()
      .setTitle('sQUIZ SFB API')
      .setDescription('AI HTT Luyện thi — backend')
      .setVersion('0.1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swagger);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = Number(process.env.PORT) || 4000;
  await app.listen(port);
  console.log(`API http://localhost:${port}/api  Swagger http://localhost:${port}/api/docs`);
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[sQUIZ] Kiểm tra DB & tài khoản seed: GET http://localhost:${port}/api/health/auth-db`);
  }
}

bootstrap();
