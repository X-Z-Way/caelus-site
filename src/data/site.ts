/**
 * 站点信息 —— 以后改这里（全部是占位值）
 */
export const SITE = {
  /** 站点名，显示在标题和徽章 */
  name: 'CAELUS',
  /** 一句话简介（SEO 与首屏用） */
  description: '开拓者的个人网站：五个命途，五段记录。',
  /** 作者署名，页脚用 */
  author: '许以梦',
  /** 所在地 */
  location: '中国 · 某座城市',
  /** 邮箱 */
  email: 'hello@example.com',
  /** 当前状态，显示在首页关键信息里 */
  status: '在线',
  /** 社交链接：以后改成真实地址，空字符串则不显示 */
  links: {
    github: 'https://github.com/your-name',
    bilibili: '',
    twitter: '',
  },
  /** 友链：name + url + 一句话 */
  friends: [
    { name: 'Astro', url: 'https://astro.build', note: '本站所用框架' },
    { name: 'MDN', url: 'https://developer.mozilla.org', note: '查文档的地方' },
  ],
  /** 轨迹：年份 + 事件（以后改成你自己的） */
  timeline: [
    { year: '2026', text: '开始做这个网站，五命途主题，绝区零式版式。' },
    { year: '2025', text: '接触 Blender 三渲二，第一次把自己喜欢的角色做成模型。' },
    { year: '2024', text: '开始写代码，从 HTML/CSS 起步。' },
  ],
} as const;

export type SiteInfo = typeof SITE;