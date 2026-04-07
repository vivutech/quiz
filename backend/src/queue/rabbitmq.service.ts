import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { connect } from 'amqplib';

@Injectable()
export class RabbitMqService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqService.name);
  private connection: Awaited<ReturnType<typeof connect>> | null = null;
  private channel: Awaited<
    ReturnType<Awaited<ReturnType<typeof connect>>['createChannel']>
  > | null = null;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const url = this.config.get<string>('RABBITMQ_URL');
    if (!url) {
      this.logger.warn('RABBITMQ_URL chưa cấu hình — bỏ qua consumer');
      return;
    }
    try {
      const conn = await connect(url);
      this.connection = conn;
      const ch = await conn.createChannel();
      this.channel = ch;
      const queue = this.config.get<string>('RABBITMQ_QUEUE_JOBS') || 'squiz.jobs';
      await ch.assertQueue(queue, { durable: true });
      await ch.consume(queue, (msg) => {
        if (!msg) return;
        const text = msg.content.toString();
        this.logger.log(`[${queue}] nhận job (stub): ${text.slice(0, 200)}`);
        ch.ack(msg);
      });
      this.logger.log(`Đã subscribe queue "${queue}" (stub — gắn worker AI sau)`);
    } catch (e) {
      this.logger.error('RabbitMQ không kết nối được', e);
    }
  }

  async onModuleDestroy() {
    if (this.channel) await this.channel.close().catch(() => undefined);
    if (this.connection) await this.connection.close().catch(() => undefined);
  }
}
