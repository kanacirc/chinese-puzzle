// 學習紀錄（只存在這台裝置的 localStorage）
const KEY = 'chinese-puzzle.v1';
const blank = () => ({ stars: {}, stickers: {}, picked: {}, sound: true, rate: 0.9, withRead: false });
let S = blank();
try { S = { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* 無痕模式等情況就只記在記憶體 */ }

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* 同上 */ } };

export const MODES = [
  { id: 'trace', name: '新手練習', hint: '照著灰色的字寫', icon: '🖍️' },
  { id: 'blank', name: '筆順大師', hint: '沒有底圖，自己寫出來', icon: '🖌️' },
  { id: 'words', name: '造詞高手', hint: '聽一聽，是 O 還是 X', icon: '⭕' },
  { id: 'puzzle', name: '拼字遊戲', hint: '用筆畫拼片拼出生字', icon: '🧩' },
];

const k = (book, ch) => `${book}/${ch}`;
export const stars = (book, ch, mode) => S.stars[k(book, ch)]?.[mode] || 0;

/** 一課 × 一種練習，全部三顆星就得到一張貼紙 */
export const stickerId = (book, lesson, mode) => `${book}/${lesson}/${mode}`;
export const hasSticker = id => S.stickers[id];
export const stickerCount = () => Object.keys(S.stickers).length;

/** 記錄成績（只留最好的），回傳這次新得到的貼紙 id */
export function record(book, lessons, ch, mode, n) {
  const row = S.stars[k(book, ch)] ||= {};
  row[mode] = Math.max(row[mode] || 0, n);
  let won = null;
  for (const l of lessons) {
    if (!l.chars.includes(ch)) continue;
    const id = stickerId(book, l.n, mode);
    if (!S.stickers[id] && l.chars.every(c => stars(book, c, mode) === 3)) {
      S.stickers[id] = new Date().toISOString().slice(0, 10);
      won = id;
    }
  }
  save();
  return won;
}

export const picked = book => S.picked[book] || [];
export const setPicked = (book, list) => { S.picked[book] = list; save(); };
export const setting = (key, v) => { if (v !== undefined) { S[key] = v; save(); } return S[key]; };
export const reset = () => { const { sound, rate, withRead } = S; S = { ...blank(), sound, rate, withRead }; save(); };
