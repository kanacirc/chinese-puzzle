// 多課一起練時的里程碑鼓勵
export const MILESTONES = [
  { at: 10, e: '🌱', t: '好的開始！' },
  { at: 25, e: '🚲', t: '四分之一了，繼續前進！' },
  { at: 50, e: '⛰️', t: '一半了！你好有毅力！' },
  { at: 75, e: '🚀', t: '只剩一點點，衝啊！' },
  { at: 100, e: '🎉', t: '全部練完了，你是生字大師！' },
];
/** 完成數從 before 變成 after 時，跨過的最高里程碑；沒有就回傳 null */
export const reached = (before, after, total) =>
  MILESTONES.filter(m => before * 100 < m.at * total && after * 100 >= m.at * total).at(-1) || null;
