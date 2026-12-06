/**
 * 五命途主题数据 —— 视觉设计数据，由 Mavis 维护。
 * 换角色图时只需要改 hand 锚点；换配色只改 accent / bgFrom / bgTo。
 */

export type PathId = 'destruction' | 'preservation' | 'harmony' | 'elation' | 'remembrance';

export interface PathDef {
  /** 命途 id，同时是素材目录名 */
  id: PathId;
  /** 页面路由 */
  route: string;
  /** 页面名 */
  page: string;
  /** 命途中文名 */
  zh: string;
  /** 命途英文名 */
  en: string;
  /** 属性 */
  element: string;
  /** 命途主色 */
  accent: string;
  /** 背景渐变：中心色 → 边缘色 */
  bgFrom: string;
  bgTo: string;
  /** 道具名 */
  prop: string;
  /** 终结技文案 */
  ultimate: string;
  /** 手部锚点：角色图内的相对坐标（0–100）；angle 为道具静止角度（度）。T4 校准 */
  hand: { x: number; y: number; angle: number };
}

export const PATHS: PathDef[] = [
  {
    id: 'destruction',
    route: '/',
    page: '首页',
    zh: '毁灭',
    en: 'DESTRUCTION',
    element: '物理',
    accent: '#96D6FF',
    bgFrom: '#0C1F52',
    bgTo: '#04060F',
    prop: '球棒',
    ultimate: 'STARDUST ACE / 星尘王牌',
    hand: { x: 14, y: 30, angle: 0 },
  },
  {
    id: 'preservation',
    route: '/projects',
    page: '作品集',
    zh: '存护',
    en: 'PRESERVATION',
    element: '火',
    accent: '#FF7A2F',
    bgFrom: '#4A1408',
    bgTo: '#0D0504',
    prop: '炎枪',
    ultimate: 'FIRE LANCE / 炎枪',
    hand: { x: 18.5, y: 26, angle: 0 },
  },
  {
    id: 'harmony',
    route: '/blog',
    page: '博客',
    zh: '同谐',
    en: 'HARMONY',
    element: '虚数',
    accent: '#FFD23F',
    bgFrom: '#3A2C08',
    bgTo: '#0B0812',
    prop: '礼帽',
    ultimate: 'DANCE PARADE / 喧嚣的舞灯巡游',
    hand: { x: 44, y: 25, angle: 0 },
  },
  {
    id: 'elation',
    route: '/moments',
    page: '兴趣',
    zh: '欢愉',
    en: 'ELATION',
    element: '雷',
    accent: '#C77DFF',
    bgFrom: '#25124D',
    bgTo: '#07060F',
    prop: '荧光棒',
    ultimate: 'JOY RIDE / 放心飞，开拓永相随',
    hand: { x: 14, y: 47, angle: 0 },
  },
  {
    id: 'remembrance',
    route: '/about',
    page: '关于',
    zh: '记忆',
    en: 'REMEMBRANCE',
    element: '冰',
    accent: '#6BE3FF',
    bgFrom: '#171D55',
    bgTo: '#0A0714',
    prop: '羽毛笔',
    ultimate: 'MEMORY / 记忆的迷宫',
    hand: { x: 22, y: 82, angle: 0 },
  },
];

export const pathByRoute = (route: string): PathDef =>
  PATHS.find((p) => p.route === route) ?? PATHS[0];

export const pathById = (id: string): PathDef | undefined =>
  PATHS.find((p) => p.id === id);

/** 素材的站内相对路径（不含素材基址，基址由 src/lib/asset.ts 统一拼接） */
export const charPath = (p: PathDef): string => `/assets/paths/${p.id}/char.webp`;
export const weaponPath = (p: PathDef): string => `/assets/paths/${p.id}/weapon.webp`;
/** 命途徽记是 Mavis 自绘的 SVG，随代码仓库一起提交 */
export const emblemPath = (p: PathDef): string => `/emblems/${p.id}.svg`;
