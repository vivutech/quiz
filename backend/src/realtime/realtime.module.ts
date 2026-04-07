import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ExamAttemptsModule } from '../exam-attempts/exam-attempts.module';
import { AttemptsGateway } from './attempts.gateway';

@Module({
  imports: [AuthModule, ExamAttemptsModule],
  providers: [AttemptsGateway],
})
export class RealtimeModule {}
