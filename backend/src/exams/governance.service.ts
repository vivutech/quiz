/**
 * GovernanceService — Phase 5: quy trình duyệt câu hỏi + đề thi.
 *
 * Quản lý 2 vòng đời độc lập:
 *   - Question.lifecycleState: DRAFT → IN_REVIEW → APPROVED → RETIRED
 *   - Exam.reviewState:        DRAFT → IN_REVIEW → APPROVED → REJECTED ↻
 *
 * Quy tắc cốt lõi:
 *   - Chỉ APPROVED entity mới được dùng cho đề mới / publish.
 *   - Mọi transition log audit (reviewedBy + reviewedAt + comment).
 *   - Phép chuyển không tuần tự đều được block (DRAFT → APPROVED illegal).
 *   - RETIRE chỉ áp dụng cho APPROVED (đề cũ giữ nguyên, đề mới không pick được).
 *
 * Permission gates xử lý ở controller layer (`@Permissions('questions:review')`)
 * — service tin caller đã kiểm tra quyền.
 *
 * Xem `docs/exam-composition-redesign.md` (Phase 5 section của 20-year admin).
 */

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ExamReviewState,
  QuestionLifecycleState,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type StateTransitionResult = {
  id: string;
  from: string;
  to: string;
  reviewedAt: Date;
};

@Injectable()
export class GovernanceService {
  private readonly logger = new Logger(GovernanceService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ──────────────────────────────────────────────────────────────────────
  // QUESTION LIFECYCLE
  // ──────────────────────────────────────────────────────────────────────

  /**
   * Author submit câu hỏi để review.
   * DRAFT → IN_REVIEW. Block nếu không ở DRAFT.
   */
  async submitQuestionForReview(
    questionId: string,
    actorId: string,
  ): Promise<StateTransitionResult> {
    const q = await this.prisma.question.findUnique({
      where: { id: questionId },
      select: { id: true, lifecycleState: true },
    });
    if (!q) throw new NotFoundException('Không tìm thấy câu hỏi');
    if (q.lifecycleState !== QuestionLifecycleState.DRAFT) {
      throw new BadRequestException(
        `Câu hỏi đang ở ${q.lifecycleState}, chỉ submit được khi ở DRAFT.`,
      );
    }
    await this.prisma.question.update({
      where: { id: questionId },
      data: {
        lifecycleState: QuestionLifecycleState.IN_REVIEW,
        reviewedById: actorId,
        reviewedAt: new Date(),
        reviewComment: null, // clear comment cũ
      },
    });
    this.logger.log(`Question ${questionId} DRAFT → IN_REVIEW by ${actorId}`);
    return {
      id: questionId,
      from: QuestionLifecycleState.DRAFT,
      to: QuestionLifecycleState.IN_REVIEW,
      reviewedAt: new Date(),
    };
  }

  /** Reviewer duyệt câu. IN_REVIEW → APPROVED. */
  async approveQuestion(
    questionId: string,
    actorId: string,
  ): Promise<StateTransitionResult> {
    const q = await this.prisma.question.findUnique({
      where: { id: questionId },
      select: { id: true, lifecycleState: true },
    });
    if (!q) throw new NotFoundException('Không tìm thấy câu hỏi');
    if (q.lifecycleState !== QuestionLifecycleState.IN_REVIEW) {
      throw new BadRequestException(
        `Chỉ approve được câu ở IN_REVIEW (đang ở ${q.lifecycleState}).`,
      );
    }
    await this.prisma.question.update({
      where: { id: questionId },
      data: {
        lifecycleState: QuestionLifecycleState.APPROVED,
        reviewedById: actorId,
        reviewedAt: new Date(),
        reviewComment: null,
      },
    });
    this.logger.log(`Question ${questionId} IN_REVIEW → APPROVED by ${actorId}`);
    return {
      id: questionId,
      from: QuestionLifecycleState.IN_REVIEW,
      to: QuestionLifecycleState.APPROVED,
      reviewedAt: new Date(),
    };
  }

  /**
   * Reviewer reject câu, gửi về DRAFT để author sửa. Comment bắt buộc.
   * IN_REVIEW → DRAFT (không có state REJECTED riêng vì author cần sửa rồi resubmit).
   */
  async rejectQuestion(
    questionId: string,
    actorId: string,
    comment: string,
  ): Promise<StateTransitionResult> {
    if (!comment || comment.trim().length < 5) {
      throw new BadRequestException(
        'Reject phải kèm comment ≥ 5 ký tự để author hiểu cần sửa gì.',
      );
    }
    const q = await this.prisma.question.findUnique({
      where: { id: questionId },
      select: { id: true, lifecycleState: true },
    });
    if (!q) throw new NotFoundException('Không tìm thấy câu hỏi');
    if (q.lifecycleState !== QuestionLifecycleState.IN_REVIEW) {
      throw new BadRequestException(
        `Chỉ reject được câu ở IN_REVIEW (đang ở ${q.lifecycleState}).`,
      );
    }
    await this.prisma.question.update({
      where: { id: questionId },
      data: {
        lifecycleState: QuestionLifecycleState.DRAFT,
        reviewedById: actorId,
        reviewedAt: new Date(),
        reviewComment: comment.trim(),
      },
    });
    this.logger.log(`Question ${questionId} IN_REVIEW → DRAFT (rejected) by ${actorId}`);
    return {
      id: questionId,
      from: QuestionLifecycleState.IN_REVIEW,
      to: QuestionLifecycleState.DRAFT,
      reviewedAt: new Date(),
    };
  }

  /**
   * Retire câu hỏi đã APPROVED — không dùng cho đề mới nữa, đề cũ giữ nguyên.
   * Dùng khi câu lộ / có lỗi sau khi đã được dùng.
   * APPROVED → RETIRED. Comment optional nhưng khuyến nghị nêu lý do.
   */
  async retireQuestion(
    questionId: string,
    actorId: string,
    comment?: string,
  ): Promise<StateTransitionResult> {
    const q = await this.prisma.question.findUnique({
      where: { id: questionId },
      select: { id: true, lifecycleState: true },
    });
    if (!q) throw new NotFoundException('Không tìm thấy câu hỏi');
    if (q.lifecycleState !== QuestionLifecycleState.APPROVED) {
      throw new BadRequestException(
        `Chỉ retire được câu ở APPROVED (đang ở ${q.lifecycleState}).`,
      );
    }
    await this.prisma.question.update({
      where: { id: questionId },
      data: {
        lifecycleState: QuestionLifecycleState.RETIRED,
        reviewedById: actorId,
        reviewedAt: new Date(),
        reviewComment: comment?.trim() || null,
      },
    });
    this.logger.log(`Question ${questionId} APPROVED → RETIRED by ${actorId}`);
    return {
      id: questionId,
      from: QuestionLifecycleState.APPROVED,
      to: QuestionLifecycleState.RETIRED,
      reviewedAt: new Date(),
    };
  }

  // ──────────────────────────────────────────────────────────────────────
  // EXAM REVIEW WORKFLOW
  // ──────────────────────────────────────────────────────────────────────

  /**
   * Author submit đề để duyệt. DRAFT (hoặc REJECTED đã sửa) → IN_REVIEW.
   * Khác `Question.submit` ở chỗ chấp nhận từ cả 2 state vào (DRAFT, REJECTED).
   */
  async submitExamForReview(
    examId: string,
    actorId: string,
  ): Promise<StateTransitionResult> {
    const e = await this.prisma.exam.findUnique({
      where: { id: examId },
      select: { id: true, reviewState: true, status: true },
    });
    if (!e) throw new NotFoundException('Không tìm thấy đề');
    if (e.status !== 'DRAFT') {
      throw new BadRequestException(
        'Chỉ submit được đề chưa publish. Đề đã PUBLISHED không cần review lại.',
      );
    }
    if (
      e.reviewState !== ExamReviewState.DRAFT &&
      e.reviewState !== ExamReviewState.REJECTED
    ) {
      throw new BadRequestException(
        `Đề đang ${e.reviewState}, chỉ submit được khi DRAFT hoặc REJECTED.`,
      );
    }
    await this.prisma.exam.update({
      where: { id: examId },
      data: {
        reviewState: ExamReviewState.IN_REVIEW,
        reviewedById: actorId,
        reviewedAt: new Date(),
        reviewComment: null,
      },
    });
    this.logger.log(`Exam ${examId} ${e.reviewState} → IN_REVIEW by ${actorId}`);
    return {
      id: examId,
      from: e.reviewState,
      to: ExamReviewState.IN_REVIEW,
      reviewedAt: new Date(),
    };
  }

  /**
   * Reviewer duyệt đề. IN_REVIEW → APPROVED. Sau bước này mới publish được.
   *
   * Phase X simplification — đã RELAX anti self-review từ hard block sang
   * cho phép. Lý do: tổ chức nhỏ thường admin = author = reviewer, block
   * cứng tạo friction không cần. Tổ chức lớn có thể bật `STRICT_REVIEW_SOD`
   * env var (nếu cần segregation of duties chặt hơn).
   */
  async approveExamReview(
    examId: string,
    actorId: string,
  ): Promise<StateTransitionResult> {
    const e = await this.prisma.exam.findUnique({
      where: { id: examId },
      select: { id: true, reviewState: true, createdById: true },
    });
    if (!e) throw new NotFoundException('Không tìm thấy đề');
    if (e.reviewState !== ExamReviewState.IN_REVIEW) {
      throw new BadRequestException(
        `Chỉ approve được đề ở IN_REVIEW (đang ở ${e.reviewState}).`,
      );
    }
    // Phase X — Strict SOD (segregation of duties) opt-in. Default OFF.
    if (process.env.STRICT_REVIEW_SOD === '1' && e.createdById === actorId) {
      throw new ForbiddenException(
        'Cấu hình tổ chức yêu cầu người soạn đề không được tự duyệt — cần người khác có quyền review.',
      );
    }
    await this.prisma.exam.update({
      where: { id: examId },
      data: {
        reviewState: ExamReviewState.APPROVED,
        reviewedById: actorId,
        reviewedAt: new Date(),
        reviewComment: null,
      },
    });
    this.logger.log(`Exam ${examId} IN_REVIEW → APPROVED by ${actorId}`);
    return {
      id: examId,
      from: ExamReviewState.IN_REVIEW,
      to: ExamReviewState.APPROVED,
      reviewedAt: new Date(),
    };
  }

  /** Reviewer reject đề với lý do. IN_REVIEW → REJECTED (author sửa rồi resubmit). */
  async rejectExamReview(
    examId: string,
    actorId: string,
    comment: string,
  ): Promise<StateTransitionResult> {
    if (!comment || comment.trim().length < 5) {
      throw new BadRequestException(
        'Reject phải kèm comment ≥ 5 ký tự để author hiểu cần sửa gì.',
      );
    }
    const e = await this.prisma.exam.findUnique({
      where: { id: examId },
      select: { id: true, reviewState: true, createdById: true },
    });
    if (!e) throw new NotFoundException('Không tìm thấy đề');
    if (e.reviewState !== ExamReviewState.IN_REVIEW) {
      throw new BadRequestException(
        `Chỉ reject được đề ở IN_REVIEW (đang ở ${e.reviewState}).`,
      );
    }
    if (process.env.STRICT_REVIEW_SOD === '1' && e.createdById === actorId) {
      throw new ForbiddenException(
        'Cấu hình tổ chức yêu cầu người soạn đề không được tự reject — cần người khác có quyền review.',
      );
    }
    await this.prisma.exam.update({
      where: { id: examId },
      data: {
        reviewState: ExamReviewState.REJECTED,
        reviewedById: actorId,
        reviewedAt: new Date(),
        reviewComment: comment.trim(),
      },
    });
    this.logger.log(`Exam ${examId} IN_REVIEW → REJECTED by ${actorId}`);
    return {
      id: examId,
      from: ExamReviewState.IN_REVIEW,
      to: ExamReviewState.REJECTED,
      reviewedAt: new Date(),
    };
  }

  // ──────────────────────────────────────────────────────────────────────
  // QUEUES (admin dashboard)
  // ──────────────────────────────────────────────────────────────────────

  /** Câu hỏi đang chờ duyệt (IN_REVIEW). Sort theo reviewedAt asc (oldest first). */
  async listQuestionsAwaitingReview(opts?: { limit?: number }) {
    return this.prisma.question.findMany({
      where: { lifecycleState: QuestionLifecycleState.IN_REVIEW },
      orderBy: { reviewedAt: 'asc' },
      take: opts?.limit ?? 50,
      include: {
        // subject derive qua chapter chain
        chapter: { select: { subject: { select: { id: true, name: true } } } },
      },
    });
  }

  /** Đề đang chờ duyệt (IN_REVIEW). */
  async listExamsAwaitingReview(opts?: { limit?: number }) {
    return this.prisma.exam.findMany({
      where: { reviewState: ExamReviewState.IN_REVIEW },
      orderBy: { reviewedAt: 'asc' },
      take: opts?.limit ?? 50,
      include: {
        createdBy: { select: { id: true, fullName: true, email: true } },
      },
    });
  }
}
