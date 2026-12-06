/**
 * 命途徽记：构建时把 SVG 内联进 HTML（每页少 5–6 个请求）。
 * 源文件仍在 public/emblems/ 保留一份，供外部引用。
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