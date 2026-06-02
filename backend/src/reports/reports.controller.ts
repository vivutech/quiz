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
import { ExcelGeneratorService } from './excel-generator.service';
import { PdfGeneratorService } from './pdf-generator.service';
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
  ) {}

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
