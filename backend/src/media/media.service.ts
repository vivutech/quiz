import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { CreateMediaDto } from './dto/create-media.dto';
import { CreateFolderDto } from './dto/create-folder.dto';

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);
  constructor(private readonly prisma: PrismaService, private readonly storage: StorageService) { }

  async findFolders(parentId?: string, q?: string) {
    const where: any = {};
    if (typeof parentId === 'undefined') where.parentId = null;
    else where.parentId = parentId ?? null;
    if (q) where.name = { contains: q, mode: 'insensitive' };

    const [folders, rootCount] = await Promise.all([
      this.prisma.mediaFolder.findMany({ where, orderBy: { name: 'asc' } }),
      this.prisma.media.count(),
    ]);

    if (folders.length === 0) return { rootCount, folders: [] };

    // Batch-fetch file counts for all returned folders in one query (avoids N+1).
    const countRows = await this.prisma.media.groupBy({
      by: ['folderId'],
      where: { folderId: { in: folders.map((f) => f.id) } },
      _count: { id: true },
    });
    const countMap = new Map(countRows.map((r) => [r.folderId, r._count.id]));

    // Collect all unique parent IDs across the result set, then load them in one query.
    const parentIds = [...new Set(folders.map((f) => f.parentId).filter((id): id is string => !!id))];
    const parentMap = new Map<string, { id: string; name: string; parentId: string | null }>();
    if (parentIds.length > 0) {
      const parents = await this.prisma.mediaFolder.findMany({
        where: { id: { in: parentIds } },
        select: { id: true, name: true, parentId: true },
      });
      for (const p of parents) parentMap.set(p.id, p);
    }

    const foldersWithCount = folders.map((f) => {
      const parts: string[] = [f.name];
      let curParentId = f.parentId;
      while (curParentId) {
        const p = parentMap.get(curParentId);
        if (!p) break;
        parts.unshift(p.name);
        curParentId = p.parentId;
      }
      return { ...f, count: countMap.get(f.id) ?? 0, path: parts.join('/') };
    });

    return { rootCount, folders: foldersWithCount };
  }

  async createFolder(userId: string, dto: CreateFolderDto) {
    const name = dto.name.trim().replace(/[\\/:"*?<>|]+/g, '_');
    if (!name) throw new BadRequestException('Tên thư mục không hợp lệ');
    const exists = await this.prisma.mediaFolder.findFirst({ where: { parentId: dto.parentId ?? null, name } });
    if (exists) throw new BadRequestException('Đã có thư mục cùng tên');
    return this.prisma.mediaFolder.create({ data: { name, parentId: dto.parentId ?? null, createdById: userId } });
  }

  async deleteFolder(id: string) {
    const cnt = await this.prisma.media.count({ where: { folderId: id } });
    if (cnt > 0) throw new BadRequestException('Folder contains files; xóa file trước');
    await this.prisma.mediaFolder.delete({ where: { id } });
    return { success: true };
  }

  async renameFolder(id: string, newName: string) {
    const name = newName.trim().replace(/[\\/]+/g, '_');
    if (!name) throw new BadRequestException('Tên thư mục không hợp lệ');
    const folder = await this.prisma.mediaFolder.findUnique({ where: { id } });
    if (!folder) throw new NotFoundException('Không tìm thấy thư mục');
    const exists = await this.prisma.mediaFolder.findFirst({ where: { parentId: folder.parentId ?? null, name } });
    if (exists && exists.id !== id) throw new BadRequestException('Đã có thư mục cùng tên');
    return this.prisma.mediaFolder.update({ where: { id }, data: { name } });
  }

  async listMedia(params: { folderId?: string; q?: string; page?: number; size?: number; sort?: 'newest' | 'oldest' }) {
    const page = params.page && params.page > 0 ? params.page : 1;
    const size = params.size && params.size > 0 ? params.size : 40;
    const where: any = {};
    if (params.folderId) where.folderId = params.folderId;
    if (params.q) where.fileName = { contains: params.q, mode: 'insensitive' };

    const orderBy: Prisma.MediaOrderByWithRelationInput = params.sort === 'oldest' ? { createdAt: 'asc' } : { createdAt: 'desc' };

    const itemsRaw = await this.prisma.media.findMany({
      where,
      orderBy,
      skip: (page - 1) * size,
      take: size,
    });
    const total = await this.prisma.media.count({ where });
    const items = itemsRaw.map((it) => ({
      ...it,
      sizeBytes: it.sizeBytes !== null && typeof it.sizeBytes !== 'number' ? Number(it.sizeBytes as unknown as bigint) : it.sizeBytes,
    }));
    return { items, total, page, size };
  }

  async createMedia(userId: string, dto: CreateMediaDto) {
    if (!dto.storageKey || !dto.url || !dto.fileName) throw new BadRequestException('Thiếu thông tin file');

    // Format: OriginalName_YYYY-MM-DDTHH-mm-ss.ext
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const nameParts = dto.fileName.split('.');
    const extension = nameParts.length > 1 ? nameParts.pop() : '';
    const baseName = nameParts.join('.');

    const finalFileName = `${baseName}_${timestamp}${extension ? '.' + extension : ''}`;

    const created = await this.prisma.media.create({
      data: {
        storageKey: dto.storageKey,
        url: dto.url,
        fileName: finalFileName, // Use the timestamped name
        mimeType: dto.mimeType ?? null,
        sizeBytes: dto.sizeBytes ?? null,
        folderId: dto.folderId ?? null,
        createdById: userId,
      },
    });

    return {
      ...created,
      sizeBytes: created.sizeBytes !== null ? Number(created.sizeBytes) : null,
    };
  }

  async deleteMedia(id: string) {
    const m = await this.prisma.media.findUnique({ where: { id } });
    if (!m) throw new NotFoundException('Không tìm thấy file');
    try {
      await this.storage.deleteObject(m.storageKey);
    } catch (e) {
      this.logger.warn(`Xóa object thất bại: ${e instanceof Error ? e.message : String(e)}`);
    }
    await this.prisma.media.delete({ where: { id } });
    return { success: true };
  }
}