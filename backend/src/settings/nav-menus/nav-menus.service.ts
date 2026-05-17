import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { getCurrentTenantId } from '../../common/utils/tenant.util';

export type NavItemTree = {
  id: string;
  label: string;
  href: string;
  iconKey: string | null;
  target: string;
  orderIndex: number;
  isActive: boolean;
  visibility: string;
  children: NavItemTree[];
};

export type NavMenuWithTree = {
  id: string;
  code: string;
  label: string;
  isActive: boolean;
  items: NavItemTree[];
};

export type UpsertItemDto = {
  id?: string;
  parentId?: string | null;
  label: string;
  href: string;
  iconKey?: string | null;
  target?: string;
  orderIndex?: number;
  isActive?: boolean;
  visibility?: string;
};

export type ReorderItemDto = {
  id: string;
  parentId: string | null;
  orderIndex: number;
};

@Injectable()
export class NavMenusService {
  constructor(private readonly prisma: PrismaService) {}

  async listMenus() {
    const tenantId = getCurrentTenantId();
    return this.prisma.navMenu.findMany({
      where: { tenantId },
      orderBy: { code: 'asc' },
      include: { _count: { select: { items: true } } },
    });
  }

  async getMenuTree(code: string, activeOnly = false): Promise<NavMenuWithTree> {
    const tenantId = getCurrentTenantId();
    const menu = await this.prisma.navMenu.findUnique({
      where: { tenantId_code: { tenantId, code } },
      include: {
        items: {
          where: activeOnly ? { isActive: true } : undefined,
          orderBy: [{ orderIndex: 'asc' }, { label: 'asc' }],
        },
      },
    });
    if (!menu) throw new NotFoundException(`Menu '${code}' không tồn tại`);
    return {
      id: menu.id,
      code: menu.code,
      label: menu.label,
      isActive: menu.isActive,
      items: this.buildTree(menu.items),
    };
  }

  private buildTree(
    flat: { id: string; parentId: string | null; label: string; href: string; iconKey: string | null; target: string; orderIndex: number; isActive: boolean; visibility: string }[],
  ): NavItemTree[] {
    const map = new Map<string, NavItemTree>();
    const roots: NavItemTree[] = [];

    for (const item of flat) {
      map.set(item.id, { ...item, children: [] });
    }
    for (const item of flat) {
      const node = map.get(item.id)!;
      if (item.parentId && map.has(item.parentId)) {
        map.get(item.parentId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }
    return roots;
  }

  async upsertItem(menuCode: string, dto: UpsertItemDto) {
    const tenantId = getCurrentTenantId();
    const menu = await this.prisma.navMenu.findUnique({
      where: { tenantId_code: { tenantId, code: menuCode } },
    });
    if (!menu) throw new NotFoundException(`Menu '${menuCode}' không tồn tại`);

    if (dto.id) {
      return this.prisma.navMenuItem.update({
        where: { id: dto.id },
        data: {
          label: dto.label,
          href: dto.href,
          iconKey: dto.iconKey ?? null,
          target: dto.target ?? '_self',
          orderIndex: dto.orderIndex ?? 0,
          isActive: dto.isActive ?? true,
          visibility: dto.visibility ?? 'ALL',
          parentId: dto.parentId ?? null,
        },
      });
    }

    return this.prisma.navMenuItem.create({
      data: {
        menuId: menu.id,
        parentId: dto.parentId ?? null,
        label: dto.label,
        href: dto.href,
        iconKey: dto.iconKey ?? null,
        target: dto.target ?? '_self',
        orderIndex: dto.orderIndex ?? 0,
        isActive: dto.isActive ?? true,
        visibility: dto.visibility ?? 'ALL',
      },
    });
  }

  async deleteItem(menuCode: string, itemId: string) {
    const tenantId = getCurrentTenantId();
    const menu = await this.prisma.navMenu.findUnique({
      where: { tenantId_code: { tenantId, code: menuCode } },
    });
    if (!menu) throw new NotFoundException(`Menu '${menuCode}' không tồn tại`);

    // Cascade: xoá children trước
    await this.prisma.navMenuItem.deleteMany({ where: { parentId: itemId, menuId: menu.id } });
    return this.prisma.navMenuItem.delete({ where: { id: itemId } });
  }

  async reorder(menuCode: string, items: ReorderItemDto[]) {
    const tenantId = getCurrentTenantId();
    const menu = await this.prisma.navMenu.findUnique({
      where: { tenantId_code: { tenantId, code: menuCode } },
    });
    if (!menu) throw new NotFoundException(`Menu '${menuCode}' không tồn tại`);

    await this.prisma.$transaction(
      items.map((item) =>
        this.prisma.navMenuItem.update({
          where: { id: item.id },
          data: { parentId: item.parentId, orderIndex: item.orderIndex },
        }),
      ),
    );
    return { ok: true };
  }

  /** Update menu meta (label, isActive) */
  async updateMenu(code: string, data: { label?: string; isActive?: boolean }) {
    const tenantId = getCurrentTenantId();
    return this.prisma.navMenu.update({
      where: { tenantId_code: { tenantId, code } },
      data,
    });
  }
}
