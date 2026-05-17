import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../../common/services/audit-log.service';
import { getCurrentTenantId } from '../../common/utils/tenant.util';
import { CreateExamThemeDto } from './dto/create-exam-theme.dto';
import { UpdateExamThemeDto } from './dto/update-exam-theme.dto';

/**
 * ExamThemesService — CRUD theme preset cho màn làm bài.
 *
 * Built-in theme: chỉ cho sửa label/description/gradient/màu/order/isActive,
 * không cho đổi `key` và không cho xoá. Khi xoá custom theme: fallback exam đang
 * dùng về `null` (UI hiển thị slate khi null).
 */
@Injectable()
export class ExamThemesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
  ) {}

  findAll(activeOnly = false) {
    const tenantId = getCurrentTenantId();
    return this.prisma.examTheme.findMany({
      where: {
        tenantId,
        ...(activeOnly ? { isActive: true } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async findOne(id: string) {
    const tenantId = getCurrentTenantId();
    const t = await this.prisma.examTheme.findFirst({ where: { id, tenantId } });
    if (!t) throw new NotFoundException('Theme không tồn tại');
    return t;
  }

  async create(dto: CreateExamThemeDto, userId: string, endpoint: string) {
    const tenantId = getCurrentTenantId();
    const existed = await this.prisma.examTheme.findUnique({
      where: { tenantId_key: { tenantId, key: dto.key } },
    });
    if (existed) throw new ConflictException(`Theme key "${dto.key}" đã tồn tại`);

    const created = await this.prisma.examTheme.create({
      data: {
        tenantId,
        key: dto.key,
        label: dto.label,
        description: dto.description ?? null,
        gradient: dto.gradient,
        accentColor: dto.accentColor,
        previewColor: dto.previewColor,
        bgImageUrl: dto.bgImageUrl?.trim() || null,
        bgImageOpacity: dto.bgImageOpacity ?? 0.3,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
        isBuiltIn: false,
        createdBy: userId,
      },
    });

    await this.audit.log({
      userId,
      action: 'exam_themes.create',
      endpoint,
      payload: { created },
    });

    return created;
  }

  async update(id: string, dto: UpdateExamThemeDto, userId: string, endpoint: string) {
    const before = await this.findOne(id);

    const data: Prisma.ExamThemeUpdateInput = {
      ...(dto.label !== undefined ? { label: dto.label } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.gradient !== undefined ? { gradient: dto.gradient } : {}),
      ...(dto.accentColor !== undefined ? { accentColor: dto.accentColor } : {}),
      ...(dto.previewColor !== undefined ? { previewColor: dto.previewColor } : {}),
      // bgImageUrl: '' hoặc null → clear; URL string → set
      ...(dto.bgImageUrl !== undefined
        ? { bgImageUrl: dto.bgImageUrl ? dto.bgImageUrl.trim() : null }
        : {}),
      ...(dto.bgImageOpacity !== undefined ? { bgImageOpacity: dto.bgImageOpacity } : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
    };

    const after = await this.prisma.examTheme.update({
      where: { id },
      data,
    });

    await this.audit.log({
      userId,
      action: 'exam_themes.update',
      endpoint,
      payload: { before, after },
    });

    return after;
  }

  async remove(id: string, userId: string, endpoint: string) {
    const t = await this.findOne(id);
    if (t.isBuiltIn) {
      throw new BadRequestException('Không thể xoá theme built-in');
    }

    // Fallback exam đang dùng key này về null (UI hiển thị slate fallback).
    await this.prisma.exam.updateMany({
      where: { themePreset: t.key },
      data: { themePreset: null },
    });

    const deleted = await this.prisma.examTheme.delete({ where: { id } });

    await this.audit.log({
      userId,
      action: 'exam_themes.delete',
      endpoint,
      payload: { deleted },
    });

    return { ok: true };
  }

  async reorder(orderedIds: string[], userId: string, endpoint: string) {
    const tenantId = getCurrentTenantId();
    const existing = await this.prisma.examTheme.findMany({
      where: { tenantId, id: { in: orderedIds } },
      select: { id: true },
    });
    if (existing.length !== orderedIds.length) {
      throw new BadRequestException('Một số theme id không tồn tại trong tenant');
    }

    await this.prisma.$transaction(
      orderedIds.map((id, idx) =>
        this.prisma.examTheme.update({
          where: { id },
          data: { sortOrder: idx },
        }),
      ),
    );

    await this.audit.log({
      userId,
      action: 'exam_themes.reorder',
      endpoint,
      payload: { ids: orderedIds },
    });

    return { ok: true };
  }
}
