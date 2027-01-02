import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { judge, writeStars, wordStars, puzzleStars } from '../js/match.js';

globalThis.window = {}; globalThis.localStorage = { getItem: () => null, setItem() {} };
const { shown, toNext } = await import('../js/mystery.js');
const { snapTo } = await import('../js/modes/puzzle.js');
const { makeQuiz } = await import('../js/modes/words.js');
const json = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url)));
const books = json('books.json');
const all = Object.fromEntries(books.books.map(b => [b.id, json(b.file)]));
const chars = [...new Map(Object.values(all).flatMap(b => Object.values(b.chars)).map(c => [c.c, c])).values()]; // 同一個字在不同冊的筆順都一樣
const NAMES = '橫 豎 點 撇 挑 捺 橫折 豎折 橫撇 橫鉤 豎鉤 豎挑 斜鉤 臥鉤 彎鉤 橫折鉤 橫曲鉤 豎曲鉤 橫斜鉤 豎撇 撇橫 撇挑 撇頓點 長頓點 橫折橫 豎橫折 豎橫折鉤 橫撇橫折鉤'.split(' ');
const RARE = '橫折橫折'; // 表上沒有，只有「凸」用得到

// 模擬小孩的手：整筆偏移 + 每點抖動
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5;
function dense(t, n = 24) { const o = []; for (let i = 1; i < t.length; i++) for (let k = 0; k < n; k++) o.push([t[i - 1][0] + (t[i][0] - t[i - 1][0]) * k / n, t[i - 1][1] + (t[i][1] - t[i - 1][1]) * k / n]); return [...o, t.at(-1)]; }
const shaky = t => { const dx = rnd() * 180, dy = rnd() * 180; return dense(t).map(p => [p[0] + dx + rnd() * 24, p[1] + dy + rnd() * 24]); };

test('一到六年級 12 冊都齊全', () => {
  assert.deepEqual(books.books.map(b => [b.grade, b.sem, b.vol]), [1, 2, 3, 4, 5, 6].flatMap(g => [[g, 1, g * 2 - 1], [g, 2, g * 2]]));
  const LESSONS = { 1: 6, 12: 9 }; // 一上先教注音、六下較短，其他都是 12 課
  for (const b of books.books) {
    const d = all[b.id];
    assert.deepEqual(d.lessons.map(l => l.n), Array.from({ length: LESSONS[b.vol] || 12 }, (_, i) => i + 1), b.id);
    for (const l of d.lessons) {
      assert.ok(l.title && l.chars.length >= 5, b.id + l.n); assert.equal(new Set(l.chars).size, l.chars.length);
      for (const c of l.chars + l.read) assert.ok(d.chars[c], c);
    }
  }
  for (const l of all['k115-2a'].lessons) assert.equal(l.chars.length, 18, l.title);
  assert.deepEqual(books.strokeShapes.filter(x => !x.rare).map(x => x.n), NAMES);
});

test('每個生字的欄位齊全', () => {
  for (const c of Object.values(all).flatMap(b => Object.values(b.chars))) {
    assert.ok(c.z && c.r && c.strokes.length, c.c);
    assert.ok(c.words.length >= 1 && c.fakes.length >= 3, c.c);
    for (const [w, z] of c.words) { assert.ok(w.includes(c.c)); assert.equal(z.split(' ').length, w.length, w); assert.equal(z.split(' ')[[...w].indexOf(c.c)], c.z, w); }
    const good = new Set(c.words.map(w => w[0]));
    for (const [t, , real] of c.traps) { assert.ok(!good.has(t)); assert.ok(good.has(real)); }
    for (const s of c.strokes) { assert.ok(NAMES.includes(s.n) || s.n === RARE, c.c + s.n); for (const x of s.n) assert.ok(books.strokeAudio[x], x); assert.ok(s.t.length > 1); }
    if (!c.a) assert.ok(c.words.some(w => w[0].length > 1), c.c); // 沒有單字錄音的，改念一個詞
    else assert.ok(existsSync(new URL(`../data/audio/${c.a}.mp3`, import.meta.url)), c.c);
  }
});

test('手寫比對：稍微歪斜的正確筆畫會過，倒著寫不會過', () => {
  let n = 0, ok = 0; const revOk = [];
  for (const c of chars) c.strokes.forEach((s, i) => {
    n++; if (judge(shaky(s.t), c.strokes, i).r === 'ok') ok++;
    if (judge(dense(s.t).reverse(), c.strokes, i).r === 'ok') revOk.push(c.c + (i + 1) + s.n);
  });
  assert.ok(ok / n > 0.985, `通過率 ${ok}/${n}`);
  assert.deepEqual(revOk, []);
});

test('手寫比對：先寫了後面的筆畫會被擋下', () => {
  let n = 0, caught = 0;
  for (const c of chars) for (let i = 0; i + 1 < c.strokes.length; i++) {
    const a = c.strokes[i].t, b = c.strokes[i + 1].t;
    if (Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1]) < 200 && Math.hypot(a.at(-1)[0] - b.at(-1)[0], a.at(-1)[1] - b.at(-1)[1]) < 200) continue; // 幾乎重疊的兩筆
    n++; if (judge(dense(b), c.strokes, i).r !== 'ok') caught++;
  }
  assert.ok(caught / n > 0.97, `擋下 ${caught}/${n}`);
});

test('造詞題目固定 5 題，有對有錯、不重複', () => {
  for (const c of chars) for (let k = 0; k < 20; k++) {
    const q = makeQuiz(c);
    assert.equal(q.length, 5, c.c);
    assert.ok(q.some(x => x.ok) && q.some(x => !x.ok), c.c);
    assert.equal(new Set(q.map(x => x.w)).size, 5, c.c);
  }
});

test('拼片：放在正確位置附近會吸附，放遠了不會', () => {
  for (const c of chars) {
    const st = c.strokes.map(s => ({ ...s, c: [(s.b[0] + s.b[2]) / 2, (s.b[1] + s.b[3]) / 2] })), left = st.map((_, i) => i);
    st.forEach((s, i) => {
      assert.ok(snapTo(st, left, i, [s.c[0] + 200, s.c[1] - 200]) >= 0, c.c + i);
      assert.equal(snapTo(st, [i], i, [s.c[0] + 400, s.c[1]]), -1);
    });
  }
});

test('拼片：同一種筆畫可以互換，吸到最近的空位', () => {
  const kind = n => ({ 豎撇: '撇', 長頓點: '點' })[n] || n;
  for (const c of chars) {
    const st = c.strokes.map(s => ({ ...s, c: [(s.b[0] + s.b[2]) / 2, (s.b[1] + s.b[3]) / 2] })), left = st.map((_, i) => i);
    for (const i of left) for (const j of left) assert.equal(snapTo(st, left, i, st[j].c) === j, kind(st[i].n) === kind(st[j].n), `${c.c} 第 ${i + 1} 片放到第 ${j + 1} 筆`);
  }
});

test('星星規則', () => {
  assert.deepEqual([5, 4, 3, 2, 0].map(wordStars), [3, 2, 2, 1, 1]);
  assert.deepEqual([[true, true], [true, false], [false, true], [false, false]].map(a => puzzleStars(...a)), [3, 2, 2, 1]);
  assert.deepEqual([[0, 0], [5, 0], [6, 0], [10, 0], [11, 0], [0, 1], [5, 3], [6, 1], [0, 4]].map(a => writeStars(...a)), [3, 3, 2, 2, 1, 2, 2, 1, 1]);
});

test('神祕圖案：逐塊露出，最後一塊留到全部練完', () => {
  const has = books.books.filter(b => b.pics); assert.deepEqual(has.map(b => b.id), ['k115-2a', 'k114-2b']);
  for (const b of has) {
    const pics = json(b.pics);
    assert.deepEqual(Object.keys(pics).map(Number), all[b.id].lessons.map(l => l.n));
    for (const n in pics) { assert.ok(pics[n].name); assert.equal(pics[n].p.length, 12); assert.ok(existsSync(new URL(`../assets/pics/${b.id}/${n}.webp`, import.meta.url))); }
  }
  for (const total of [2, 7, 36, 216]) for (let d = 0, last = 0; d <= total; d++) {
    const k = shown(d, total, 12); assert.ok(k >= last); last = k; assert.equal(k === 12, d === total);
    if (d < total) assert.ok(shown(d + toNext(d, total, 12), total, 12) > k);
  }
});
