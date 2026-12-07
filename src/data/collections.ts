/**
 * 兴趣页的收藏清单 —— 内容在 src/data/copy/moments.json 的 groups 里。
 * 导出名与形状保持不变，页面不用改。
 */
import copy from './copy/moments.json';

export type CollectionGroup = string;

export interface CollectionItem {
  title: string;
  note?: string;
  year?: string;
}

interface CopyGroup {
  key: string;
  label: string;
  items: CollectionItem[];
}

const groups = (copy.groups ?? []) as CopyGroup[];

export const COLLECTION_LABELS: Record<CollectionGroup, string> = Object.fromEntries(
  groups.map((g) => [g.key, g.label])
);

export const COLLECTIONS: Record<CollectionGroup, CollectionItem[]> = Object.fromEntries(
  groups.map((g) => [g.key, g.items ?? []])
);