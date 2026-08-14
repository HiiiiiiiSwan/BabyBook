// BookId（订单/商品） ↔ bookKey（模板目录/prompt 键）映射
// ai（选 prompt）与 book-pipeline（选设计稿）共用，放 common 避免环依赖

export type BookKey = 'self_intro' | 'dream_job' | 'color_recognition';

export const BOOK_KEY_BY_TEMPLATE: Record<string, BookKey> = {
  Book001: 'self_intro', // 《这是我》身体认知
  Book002: 'dream_job', // 《我长大想做什么》职业认知
  Book003: 'color_recognition', // 《认识颜色》颜色认知
};

export function resolveBookKey(bookId: string): BookKey {
  const key = BOOK_KEY_BY_TEMPLATE[bookId];
  if (!key) {
    throw new Error(`未知绘本 bookId: ${bookId}（可选: ${Object.keys(BOOK_KEY_BY_TEMPLATE).join(', ')}）`);
  }
  return key;
}
