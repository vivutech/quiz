/**
 * Word generator cho bảng điểm — dùng `docx ^9.x` package.
 *
 * Output: Buffer .docx cho controller streaming. Compatible Microsoft Word
 * 2007+ và Google Docs.
 *
 * Layout document:
 *   - Title heading
 *   - Sub-info (course, exam, date)
 *   - Table với header row + data rows
 *   - Summary paragraph cuối
 */

import { Injectable } from '@nestjs/common';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type { ClassGradeReport, ClassGradeRow } from './reports.service';

@Injectable()
export class WordGeneratorService {
  async generateClassGrades(report: ClassGradeReport): Promise<Buffer> {
    const headerCells = [
      'STT',
      'Họ tên',
      'Email',
      'Lượt thi',
      'Hoàn thành',
      'TB (%)',
      'Cao nhất (%)',
      'Thấp nhất (%)',
      'Tỷ lệ (%)',
    ];

    const tableRows: TableRow[] = [
      // Header row
      new TableRow({
        tableHeader: true,
        children: headerCells.map(
          (h) =>
            new TableCell({
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: h, bold: true })],
                }),
              ],
              shading: { fill: 'E0E7FF' },
            }),
        ),
      }),
      // Data rows
      ...report.rows.map((r) => this.makeRow(r)),
    ];

    const doc = new Document({
      creator: 'sQUIZ SFB',
      title: `Bảng điểm lớp ${report.className}`,
      description: 'Xuất từ hệ thống sQUIZ',
      styles: {
        paragraphStyles: [
          {
            id: 'Title',
            name: 'Title',
            basedOn: 'Normal',
            run: { size: 32, bold: true, font: 'Times New Roman' },
            paragraph: { alignment: AlignmentType.CENTER, spacing: { after: 200 } },
          },
        ],
      },
      sections: [
        {
          children: [
            new Paragraph({
              heading: HeadingLevel.TITLE,
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({ text: 'BẢNG ĐIỂM LỚP HỌC', bold: true, size: 32 }),
              ],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: report.className, bold: true, size: 26 })],
              spacing: { after: 200 },
            }),
            new Paragraph({
              children: [
                new TextRun({ text: 'Khoá học: ', bold: true }),
                new TextRun({ text: report.courseName }),
              ],
            }),
            ...(report.examName
              ? [
                  new Paragraph({
                    children: [
                      new TextRun({ text: 'Đề thi: ', bold: true }),
                      new TextRun({ text: report.examName }),
                    ],
                  }),
                ]
              : []),
            new Paragraph({
              children: [
                new TextRun({ text: 'Ngày xuất: ', bold: true }),
                new TextRun({ text: this.fmtDate(report.generatedAt) }),
              ],
              spacing: { after: 300 },
            }),
            new Table({
              rows: tableRows,
              width: { size: 100, type: WidthType.PERCENTAGE },
            }),
            new Paragraph({
              children: [new TextRun({ text: '' })],
              spacing: { before: 300 },
            }),
            new Paragraph({
              children: [new TextRun({ text: 'TỔNG KẾT LỚP', bold: true, size: 24 })],
              spacing: { after: 200 },
            }),
            new Paragraph({
              children: [
                new TextRun({ text: 'Tổng học viên: ', bold: true }),
                new TextRun({ text: String(report.summary.studentCount) }),
              ],
            }),
            new Paragraph({
              children: [
                new TextRun({ text: 'Học viên đã tham gia: ', bold: true }),
                new TextRun({ text: String(report.summary.activeStudentCount) }),
              ],
            }),
            new Paragraph({
              children: [
                new TextRun({ text: 'Điểm TB lớp: ', bold: true }),
                new TextRun({
                  text: report.summary.avgPercent != null ? `${report.summary.avgPercent}%` : '—',
                }),
              ],
            }),
            new Paragraph({
              children: [
                new TextRun({ text: 'Điểm trung vị: ', bold: true }),
                new TextRun({
                  text: report.summary.medianPercent != null ? `${report.summary.medianPercent}%` : '—',
                }),
              ],
            }),
            new Paragraph({
              children: [
                new TextRun({ text: 'Tổng lượt thi: ', bold: true }),
                new TextRun({ text: String(report.summary.totalAttempts) }),
              ],
            }),
          ],
        },
      ],
    });

    const buf = await Packer.toBuffer(doc);
    return buf;
  }

  private makeRow(r: ClassGradeRow): TableRow {
    const cells = [
      String(r.stt),
      r.fullName,
      r.email,
      String(r.attemptCount),
      String(r.completedCount),
      r.avgPercent != null ? String(r.avgPercent) : '—',
      r.bestPercent != null ? String(r.bestPercent) : '—',
      r.worstPercent != null ? String(r.worstPercent) : '—',
      r.completionRate != null ? String(r.completionRate) : '—',
    ];
    return new TableRow({
      children: cells.map(
        (c, idx) =>
          new TableCell({
            children: [
              new Paragraph({
                alignment: idx <= 2 ? AlignmentType.LEFT : AlignmentType.CENTER,
                children: [new TextRun({ text: c })],
              }),
            ],
          }),
      ),
    });
  }

  private fmtDate(d: Date): string {
    return d.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}
