/**
 * 站点信息 —— 内容在 src/data/copy/site.json，可在 /admin 的「页面文案 · 站点」里改。
 * 这里只做一层类型包装，导出名与形状保持不变。
 */
import data from './copy/site.json';

export const SITE = data;
export type SiteInfo = typeof SITE;
