import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';

@Injectable()
export class DepartmentsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.department.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { users: true } } },
    });
  }

  async findOne(id: string) {
    const d = await this.prisma.department.findUnique({
      where: { id },
      include: {
        _count: { select: { users: true } },
        users: {
          orderBy: { createdAt: 'desc' },
          select: { id: true, email: true, fullName: true, role: true, status: true, createdAt: true },
        },
      },
    });
    if (!d) throw new NotFoundException();
    return d;
  }

  create(dto: CreateDepartmentDto) {
    return this.prisma.department.create({ data: { name: dto.name } });
  }

  async update(id: string, dto: UpdateDepartmentDto) {
    await this.findOne(id);
    return this.prisma.department.update({ where: { id }, data: { name: dto.name } });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.department.delete({ where: { id } });
    return { ok: true };
  }

  async addUsers(departmentId: string, userIds: string[]) {
    await this.findOne(departmentId);
    const uniq = Array.from(new Set((userIds || []).filter(Boolean)));
    if (!uniq.length) return { ok: true, updated: 0 };
    const res = await this.prisma.user.updateMany({
      where: { id: { in: uniq } },
      data: { departmentId },
    });
    return { ok: true, updated: res.count };
  }
}
