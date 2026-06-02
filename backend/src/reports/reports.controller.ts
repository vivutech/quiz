/**
 * Reports controller — export bảng điểm lớp dưới 3 format Excel/Word/PDF.
 *
 * Pattern: stream file qua res.send(buffer) với Content-Type + Content-Disposition
 * headers — browser sẽ trigger download dialog.
 *
 * Permission: grading:read (giáo viên + admin có quyền chấm = quyền xem báo cáo).
 */

import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { ExamPrintGeneratorService } from './exam-print-generator.service';
import { ExcelGeneratorService } from './excel-generator.service';
import { PdfGeneratorService } from './pdf-generator.service';
import { PracticeReviewService } from './practice-review.service';
import { ReportsService } from './reports.service';
import { WordGeneratorService } from './word-generator.service';

@ApiTags('reports')
@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly excelGen: ExcelGeneratorService,
    private readonly wordGen: WordGeneratorService,
    private readonly pdfGen: PdfGeneratorService,
    private readonly examPrintGen: ExamPrintGeneratorService,
    private readonly practiceReview: PracticeReviewService,
  ) {}

  // ── Practice reviews — bài ôn luyện AI đã chấm ────────────────────────────

  @Get('practice-reviews')
  @Permissions('grading:read')
  @ApiOperation({
    summary:
      'AI-3 — List bài ôn luyện (PRACTICE/USER_CUSTOM) đã được AI chấm essay. ' +
      'Filter ?subjectId, ?studentId, ?from, ?to, ?page, ?pageSize.',
  })
  @ApiQuery({ name: 'subjectId', required: false })
  @ApiQuery({ name: 'studentId', required: false })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  listPracticeReviews(
    @Query('subjectId') subjectId?: string,
    @Query('studentId') studentId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.practiceReview.list({
      subjectId: subjectId || null,
      studentId: studentId || null,
      from: from || null,
      to: to || null,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Get('classes/:classId/grades.xlsx')
  @Permissions('grading:read')
  @ApiOperation({ summary: 'PC-1 — Xuất bảng điểm lớp dạng Excel (.xlsx)' })
  @ApiQuery({ name: 'examId', required: false })
  @ApiQuery({ name: 'from', required: false, description: 'ISO date' })
  @ApiQuery({ name: 'to', required: false, description: 'ISO date' })
  async exportExcel(
    @Param('classId', ParseUUIDPipe) classId: string,
    @Query('examId') examId: string | undefined,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Res() res: Response,
  ) {
    const report = await this.reports.getClassGrades(classId, {
      examId: examId ?? null,
      from: from ?? null,
      to: to ?? null,
    });
    const buf = this.excelGen.generateClassGrades(report);
    const filename = this.buildFilename(report.className, 'xlsx');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buf.length));
    res.send(buf);
  }

  @Get('classes/:classId/grades.docx')
  @Permissions('grading:read')
  @ApiOperation({ summary: 'PC-2 — Xuất bảng điểm lớp dạng Word (.docx)' })
  async exportWord(
    @Param('classId', ParseUUIDPipe) classId: string,
    @Query('examId') examId: string | undefined,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Res() res: Response,
  ) {
    const report = await this.reports.getClassGrades(classId, {
      examId: examId ?? null,
      from: from ?? null,
      to: to ?? null,
    });
    const buf = await this.wordGen.generateClassGrades(report);
    const filename = this.buildFilename(report.className, 'docx');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buf.length));
    res.send(buf);
  }

  @Get('classes/:classId/grades.pdf')
  @Permissions('grading:read')
  @ApiOperation({ summary: 'PC-3 — Xuất bảng điểm lớp dạng PDF (.pdf)' })
  async exportPdf(
    @Param('classId', ParseUUIDPipe) classId: string,
    @Query('examId') examId: string | undefined,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Res() res: Response,
  ) {
    const report = await this.reports.getClassGrades(classId, {
      examId: examId ?? null,
      from: from ?? null,
      to: to ?? null,
    });
    const buf = await this.pdfGen.generateClassGrades(report);
    const filename = this.buildFilename(report.className, 'pdf');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buf.length));
    res.send(buf);
  }

  // ── Phase D — Print exam ─────────────────────────────────────────────────

  @Get('exams/:examId/print.pdf')
  @Permissions('exams:write')
  @ApiOperation({
    summary:
      'PD-1 — Xuất đề thi PDF để in giấy. ?variant=student|teacher, ' +
      '?paperSize=A4|A5, ?fontSize=12, ?shuffleQ=1, ?shuffleA=1, ?headerText=..., ?watermark=...',
  })
  @ApiQuery({ name: 'variant', required: false, enum: ['student', 'teacher'] })
  @ApiQuery({ name: 'paperSize', required: false, enum: ['A4', 'A5'] })
  @ApiQuery({ name: 'fontSize', required: false })
  @ApiQuery({ name: 'shuffleQ', required: false, description: '1 = shuffle thứ tự câu' })
  @ApiQuery({ name: 'shuffleA', required: false, description: '1 = shuffle thứ tự A/B/C/D' })
  @ApiQuery({ name: 'headerText', required: false })
  @ApiQuery({ name: 'watermark', required: false })
  async printExam(
    @Param('examId', ParseUUIDPipe) examId: string,
    @Query('variant') variant: 'student' | 'teacher' | undefined,
    @Query('paperSize') paperSize: 'A4' | 'A5' | undefined,
    @Query('fontSize') fontSize: string | undefined,
    @Query('shuffleQ') shuffleQ: string | undefined,
    @Query('shuffleA') shuffleA: string | undefined,
    @Query('headerText') headerText: string | undefined,
    @Query('watermark') watermark: string | undefined,
    @Res() res: Response,
  ) {
    const fs = fontSize ? Math.max(8, Math.min(20, Number(fontSize) || 12)) : 12;
    const buf = await this.examPrintGen.generate(examId, {
      variant: variant === 'teacher' ? 'teacher' : 'student',
      paperSize: paperSize === 'A5' ? 'A5' : 'A4',
      fontSize: fs,
      shuffleQuestions: shuffleQ === '1' || shuffleQ === 'true',
      shuffleOptions: shuffleA === '1' || shuffleA === 'true',
      headerText: headerText?.trim() || null,
      watermark: watermark?.trim() || null,
    });
    const filename = `de-thi-${examId.slice(0, 8)}-${variant === 'teacher' ? 'gv' : 'hs'}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buf.length));
    res.send(buf);
  }

  /**
   * Build safe filename — strip accented chars để cross-browser display OK,
   * thêm timestamp đảm bảo không overwrite file cũ trong Downloads.
   */
  private buildFilename(className: string, ext: string): string {
    const safe = className
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9 _-]/g, '')
      .replace(/\s+/g, '_')
      .slice(0, 60);
    const ts = new Date().toISOString().slice(0, 10);
    return `bang-diem-${safe}-${ts}.${ext}`;
  }
}
