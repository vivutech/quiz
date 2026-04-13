import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';

const select = {
  id: true,
  key: true,
  name: true,
  description: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { rolePermissions: true } },
} as const;

@Injectable()
export class PermissionsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.permission.findMany({
      orderBy: { key: 'asc' },
      select,
    });
  }

  async create(dto: CreatePermissionDto) {
    const key = dto.key.trim();
    const clash = await this.prisma.permission.findUnique({ where: { key } });
    if (clash) throw new ConflictException('Permission key đã tồn tại');
    return this.prisma.permission.create({
      data: { key, name: dto.name.trim(), description: dto.description },
      select,
    });
  }

  async update(id: string, dto: UpdatePermissionDto) {
    await this.prisma.permission.findUniqueOrThrow({ where: { id } });
    if (dto.key) {
      const key = dto.key.trim();
      const clash = await this.prisma.permission.findUnique({ where: { key } });
      if (clash && clash.id !== id) throw new ConflictException('Permission key đã tồn tại');
    }
    return this.prisma.permission.update({
      where: { id },
      data: {
        key: dto.key ? dto.key.trim() : undefined,
        name: dto.name?.trim(),
        description: dto.description,
      },
      select,
    });
  }

  async remove(id: string) {
    const p = await this.prisma.permission.findUnique({ where: { id } });
    if (!p) throw new NotFoundException();
    const used = await this.prisma.rolePermission.count({ where: { permissionId: id } });
    if (used > 0) {
      throw new ConflictException('Permission đang được gán cho role — hãy gỡ trước khi xóa');
    }
    await this.prisma.permission.delete({ where: { id } });
    return { ok: true };
  }
}

