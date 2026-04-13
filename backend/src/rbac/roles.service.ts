import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';

const listSelect = {
  id: true,
  code: true,
  name: true,
  description: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { rolePermissions: true, userRoles: true } },
} as const;

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.role.findMany({
      orderBy: { code: 'asc' },
      select: listSelect,
    });
  }

  async findOne(id: string) {
    const row = await this.prisma.role.findUnique({
      where: { id },
      include: {
        rolePermissions: { include: { permission: true } },
        userRoles: { include: { user: { select: { id: true, email: true, fullName: true } } } },
      },
    });
    if (!row) throw new NotFoundException();
    return row;
  }

  async create(dto: CreateRoleDto) {
    const code = dto.code.trim();
    const clash = await this.prisma.role.findUnique({ where: { code } });
    if (clash) throw new ConflictException('Role code đã tồn tại');

    // validate permissions exist
    const perms = await this.prisma.permission.findMany({ where: { id: { in: dto.permissionIds } }, select: { id: true } });
    const okIds = new Set(perms.map((p) => p.id));
    const missing = dto.permissionIds.filter((id) => !okIds.has(id));
    if (missing.length) throw new ConflictException('Có permission không tồn tại');

    return this.prisma.role.create({
      data: {
        code,
        name: dto.name.trim(),
        description: dto.description,
        rolePermissions: {
          create: dto.permissionIds.map((permissionId) => ({ permission: { connect: { id: permissionId } } })),
        },
      },
      select: listSelect,
    });
  }

  async update(id: string, dto: UpdateRoleDto) {
    await this.prisma.role.findUniqueOrThrow({ where: { id } });
    if (dto.code) {
      const code = dto.code.trim();
      const clash = await this.prisma.role.findUnique({ where: { code } });
      if (clash && clash.id !== id) throw new ConflictException('Role code đã tồn tại');
    }

    if (dto.permissionIds) {
      const perms = await this.prisma.permission.findMany({ where: { id: { in: dto.permissionIds } }, select: { id: true } });
      const okIds = new Set(perms.map((p) => p.id));
      const missing = dto.permissionIds.filter((pid) => !okIds.has(pid));
      if (missing.length) throw new ConflictException('Có permission không tồn tại');
      await this.prisma.rolePermission.deleteMany({ where: { roleId: id } });
      await this.prisma.role.update({
        where: { id },
        data: {
          code: dto.code ? dto.code.trim() : undefined,
          name: dto.name?.trim(),
          description: dto.description,
          rolePermissions: {
            create: dto.permissionIds.map((permissionId) => ({ permission: { connect: { id: permissionId } } })),
          },
        },
      });
      return this.prisma.role.findUnique({ where: { id }, select: listSelect });
    }

    return this.prisma.role.update({
      where: { id },
      data: {
        code: dto.code ? dto.code.trim() : undefined,
        name: dto.name?.trim(),
        description: dto.description,
      },
      select: listSelect,
    });
  }

  async remove(id: string) {
    const row = await this.prisma.role.findUnique({ where: { id } });
    if (!row) throw new NotFoundException();
    const used = await this.prisma.userRoleLink.count({ where: { roleId: id } });
    if (used > 0) throw new ConflictException('Role đang được gán cho user — hãy gỡ trước khi xóa');
    await this.prisma.role.delete({ where: { id } });
    return { ok: true };
  }
}

