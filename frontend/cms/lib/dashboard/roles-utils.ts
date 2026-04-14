export function genRoleCode(name: string): string {
  const base = (name || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  if (base.length >= 2) return base.slice(0, 80);
  return `ROLE_${Date.now()}`.slice(0, 80);
}
