/**
 * 素材地址拼接
 * - PUBLIC_ASSET_BASE 非空：走外部基址（私有仓库 / 图床）
 * - 为空：走站内路径，并自动带上 Astro 的 base（仓库子路径，如 /caelus-site）
 */
const RAW = (import.meta.env.PUBLIC_ASSET_BASE ?? '').toString().trim();
const ASSET_BASE = RAW.replace(/\/+$/, '');

/** 拼上站点 base（用于站内链接、徽记、字体、favicon） */
export function withBase(p: string): string {
  const clean = p.replace(/^\/+/, '');
  const base = (import.meta.env.BASE_URL ?? '/').toString();
  const b = base.endsWith('/') ? base : base + '/';
  return b + clean;
}

/** 角色/道具素材：优先外部基址 */
export function asset(path: string): string {
  const clean = path.replace(/^\/+/, '');
  if (ASSET_BASE) return `${ASSET_BASE}/${clean}`;
  return withBase(clean);
}

/** 站内绝对路径（徽记、字体、favicon、站内链接） */
export function localAsset(path: string): string {
  return withBase(path);
}
