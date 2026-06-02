import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { ExamAttemptsService } from '../exam-attempts/exam-attempts.service';
import { resolveCorsOrigin } from '../common/utils/cors-origin.util';

type JwtPayload = { sub: string; email?: string; role?: string };

@WebSocketGateway({
  namespace: '/realtime',
  // CORS theo allowlist CORS_ORIGIN (fail-closed ở prod) — vbsec M2.
  cors: { origin: resolveCorsOrigin(), credentials: true },
})
export class AttemptsGateway {
  private readonly logger = new Logger(AttemptsGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly attempts: ExamAttemptsService,
  ) {}

  handleConnection(@ConnectedSocket() client: Socket) {
    this.logger.log(`WS connect: ${client.id}`);
  }

  /** Lưu nháp realtime — cùng logic PATCH /attempts/:id/answers (cần JWT hợp lệ). */
  @SubscribeMessage('attempt:autosave')
  async handleAutosave(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    body: {
      attemptId?: string;
      answersState?: Record<string, unknown>;
      token?: string;
    },
  ) {
    const token =
      body?.token ||
      (typeof client.handshake.auth === 'object' && client.handshake.auth && 'token' in client.handshake.auth
        ? (client.handshake.auth as { token?: string }).token
        : undefined);
    if (!token) {
      return { ok: false, error: 'UNAUTHORIZED' };
    }
    let payload: JwtPayload;
    try {
      payload = this.jwt.verify<JwtPayload>(token);
    } catch {
      return { ok: false, error: 'UNAUTHORIZED' };
    }
    if (!body?.attemptId || !body.answersState || typeof body.answersState !== 'object') {
      return { ok: false, error: 'INVALID_BODY' };
    }
    try {
      await this.attempts.saveAnswers(body.attemptId, payload.sub, body.answersState);
      return { ok: true, at: new Date().toISOString() };
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'SAVE_FAILED';
      this.logger.warn(`attempt:autosave failed: ${msg}`);
      return { ok: false, error: msg };
    }
  }
}
