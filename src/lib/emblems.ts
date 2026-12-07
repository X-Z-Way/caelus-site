/**
 * 页面徽记：构建时把 SVG 内联进 HTML（每页少 5–6 个请求）。
 * 源文件在 src/assets/emblems/，随代码仓库一起提交（public/emblems/ 的副本已于 2026-12-08 删除）。
 */
import destruction from '../assets/emblems/destruction.svg?raw';
import preservation from '../assets/emblems/preservation.svg?raw';
import harmony from '../assets/emblems/harmony.svg?raw';
import elation from '../assets/emblems/elation.svg?raw';
import remembrance from '../assets/emblems/remembrance.svg?raw';

export const EMBLEMS: Record<string, string> = {
  destruction,
  preservation,
  harmony,
  elation,
  remembrance,
};

export const emblemSvg = (id: string): string => EMBLEMS[id] ?? '';