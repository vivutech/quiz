import { Module } from '@nestjs/common';
import { ExamPrintGeneratorService } from './exam-print-generator.service';
import { ExcelGeneratorService } from './excel-generator.service';
import { PdfGeneratorService } from './pdf-generator.service';
import { PracticeReviewService } from './practice-review.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { WordGeneratorService } from './word-generator.service';

@Module({
  controllers: [ReportsController],
  providers: [
    ReportsService,
    ExcelGeneratorService,
    WordGeneratorService,
    PdfGeneratorService,
    ExamPrintGeneratorService,
    PracticeReviewService,
  ],
  exports: [ReportsService],
})
export class ReportsModule {}
