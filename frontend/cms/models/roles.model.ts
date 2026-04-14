export type PermRow = { id: string; key: string; name: string; description?: string; _count?: { rolePermissions: number } };

export type RoleRow = { id: string; code: string; name: string; description?: string; _count?: { rolePermissions: number; userRoles: number } };
