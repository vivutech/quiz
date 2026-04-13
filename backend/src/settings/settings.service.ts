import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpsertCmsRolePermissionsDto } from './dto/upsert-cms-role-permissions.dto';

const KEY = 'cms_role_permissions';

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getCmsRolePermissions(): Promise<UpsertCmsRolePermissionsDto> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: KEY } });
    const v = row?.value as unknown;
    if (!v || typeof v !== 'object') {
      return { ADMIN: [], TEACHER: [], STUDENT: [] };
    }
    const o = v as Record<string, unknown>;
    const pick = (k: string) => (Array.isArray(o[k]) ? (o[k] as unknown[]).map(String) : []);
    return {
      ADMIN: pick('ADMIN'),
      TEACHER: pick('TEACHER'),
      STUDENT: pick('STUDENT'),
    };
  }

  async upsertCmsRolePermissions(dto: UpsertCmsRolePermissionsDto) {
    const value = { ADMIN: dto.ADMIN, TEACHER: dto.TEACHER, STUDENT: dto.STUDENT };
    await this.prisma.appSetting.upsert({
      where: { key: KEY },
      create: { key: KEY, value },
      update: { value },
    });
    return { ok: true };
  }
}

