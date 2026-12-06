/** 兴趣页的收藏清单 —— 以后改这里 */
export type CollectionGroup = 'book' | 'film' | 'music' | 'game';

export interface CollectionItem {
  title: string;
  note?: string;
  year?: string;
}

export const COLLECTION_LABELS: Record<CollectionGroup, string> = {
  book: '书',
  film: '影',
  music: '音',
  game: '游',
};

export const COLLECTIONS: Record<CollectionGroup, CollectionItem[]> = {
  book: [
    { title: '示例 · 一本书', note: '替换成你在读的书', year: '2026' },
    { title: '示例 · 另一本书', note: '一句话感受', year: '2025' },
  ],
  film: [{ title: '示例 · 一部电影', note: '一句话影评', year: '2026' }],
  music: [{ title: '示例 · 一张专辑', note: '循环了很久', year: '2026' }],
  game: [{ title: '示例 · 一款游戏', note: '一句话评价', year: '2026' }],
};