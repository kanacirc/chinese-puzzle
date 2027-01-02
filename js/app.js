import { h, zhuyin, rubyWord, starRow, shuffle, wait } from './util.js';
import * as store from './store.js';
import { MODES } from './store.js';
import { speak, sayStroke, sayChar, setStrokeAudio, hush, unlock, sfx, hasVoice } from './speech.js';
import { board, strokePath, writeStroke, still, s } from './glyph.js';
import { mountWrite } from './modes/write.js';
import { mountWords } from './modes/words.js';
import { mountPuzzle } from './modes/puzzle.js';
import { mystery, shown, toNext, guess } from './mystery.js';
import { sticker, setName } from './stickers.js';

const app = document.getElementById('app'), bar = document.getElementById('bar'), overlay = document.getElementById('overlay');
const GRADES = '一二三四五六';
let books, shapes, book, leave = null;
const cache = {};

addEventListener('pointerdown', unlock, { capture: true });

// ---------- 資料 ----------
async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json(); }
async function loadBook(id) {
  const meta = books.find(b => b.id === id && b.file);
  if (!meta) return null;
  if (!cache[id]) {
    const d = await getJSON('data/' + meta.file);
    d.lessons.forEach(l => { l.chars = [...l.chars]; l.read = [...(l.read || '')]; });
    const pics = meta.pics ? await getJSON('data/' + meta.pics) : {};
    // 少見的筆畫（凸的第 4 筆）只在用得到的那一冊多一個按鈕
    const used = new Set(Object.values(d.chars).flatMap(c => c.strokes.map(x => x.n)));
    d.shapes = shapes.filter(x => !x.rare || used.has(x.n));
    for (const n in pics) pics[n].src = `assets/pics/${id}/${n}.webp`;
    cache[id] = { ...meta, ...d, pics };
  }
  return cache[id];
}
const pickedLessons = () => { const p = store.picked(book.id); return book.lessons.filter(l => p.includes(l.n)); };
const lessonChars = l => store.setting('withRead') ? [...l.chars, ...l.read] : l.chars;
const pool = () => [...new Set(pickedLessons().flatMap(lessonChars))];
const charStars = c => MODES.map(m => store.stars(book.id, c, m.id));

// ---------- 版面 ----------
const go = hash => { location.hash = hash; };
function header(title, back) {
  const snd = h('button', { class: 'icon-btn', 'aria-pressed': String(store.setting('sound')), 'aria-label': '聲音開關', onclick: () => {
    const on = !store.setting('sound'); store.setting('sound', on); if (!on) hush();
    snd.textContent = on ? '🔊' : '🔇'; snd.setAttribute('aria-pressed', String(on));
  } }, store.setting('sound') ? '🔊' : '🔇');
  bar.replaceChildren(
    back ? h('button', { class: 'icon-btn', 'aria-label': '回上一頁', onclick: () => go(back) }, h("span", { class: "back-ic" })) : h('span', { class: 'logo', 'aria-hidden': 'true' }, '字'),
    h('h1', {}, title),
    h('button', { class: 'btn small', onclick: () => go('#/album') }, '收集冊 ', h('b', {}, String(store.picCount() + store.stickerCount()))),
    snd);
}
const show = (...kids) => { app.replaceChildren(...kids.flat().filter(Boolean)); scrollTo(0, 0); };

// ---------- 選擇範圍 ----------
async function home([id]) {
  const cur = books.find(b => b.id === id && b.file) || books.find(b => b.id === book.id);
  book = await loadBook(cur.id);
  store.setting('book', book.id);
  header('生字小拼圖');
  const grades = h('div', { class: 'grades', role: 'group', 'aria-label': '年級和學期' }, [...GRADES].map((g, i) => h('div', { class: 'grade' },
    h('span', {}, g + '年級'),
    [1, 2].map(sem => {
      const b = books.find(x => x.grade === i + 1 && x.sem === sem);
      return h('button', { class: 'sem' + (b.id === cur.id ? ' on' : ''), disabled: !b.file, title: b.file ? '' : '還沒有資料',
        'aria-pressed': String(b.id === cur.id), onclick: () => go('#/home/' + b.id) }, sem === 1 ? '上' : '下');
    }))));
  const sel = new Set(store.picked(book.id));
  const start = h('button', { class: 'btn big', onclick: () => go('#/chars') });
  const sum = h('p', { class: 'sum' });
  const all = h('button', { class: 'btn ghost-btn small', onclick: () => {
    const full = sel.size === book.lessons.length;
    book.lessons.forEach(l => full ? sel.delete(l.n) : sel.add(l.n)); sync(true);
  } });
  const boxes = book.lessons.map(l => {
    const cb = h('input', { type: 'checkbox', checked: sel.has(l.n), onchange: () => { cb.checked ? sel.add(l.n) : sel.delete(l.n); sync(); } });
    return { l, cb, el: h('label', { class: 'lesson' }, cb, h('span', { class: 'tick', 'aria-hidden': 'true' }),
      h('span', { class: 'l-no' }, `第${l.n}課`), h('span', { class: 'l-title' }, l.title),
      h('span', { class: 'l-chars' }, l.chars.join(''), l.read.length ? h('small', { class: 'l-read' + (store.setting('withRead') ? ' on' : '') }, ' 認讀 ' + l.read.join('')) : null),
      h('span', { class: 'l-st' }, MODES.map(m => {
        const got = store.hasSticker(store.stickerId(book.id, l.n, m.id)), k = sticker(m.id, l.n);
        return h('i', { class: got ? 'got' : '', title: got ? k.n : m.name }, got ? k.e : '');
      }))) };
  });
  const withRead = h('input', { type: 'checkbox', checked: !!store.setting('withRead'), onchange: () => {
    store.setting('withRead', withRead.checked);
    app.querySelectorAll('.l-read').forEach(x => x.classList.toggle('on', withRead.checked)); sync();
  } });
  function sync(boxToo) {
    if (boxToo) boxes.forEach(b => { b.cb.checked = sel.has(b.l.n); });
    store.setPicked(book.id, [...sel].sort((a, b) => a - b));
    const n = pool().length;
    sum.textContent = n ? `選了 ${sel.size} 課，一共 ${n} 個生字` : '先勾選想練習的課文';
    start.textContent = '開始學生字'; start.disabled = !n;
    all.textContent = sel.size === book.lessons.length ? '全部取消' : '全部勾選';
  }
  sync();
  show(h('section', { class: 'panel' }, h('h2', { class: 'tab blue' }, '年級'), grades),
    h('section', { class: 'panel' }, h('h2', { class: 'tab lime' }, `康軒國語第${book.vol}冊（${book.year} 學年度）`), h('div', { class: 'row end' }, h('label', { class: 'check' }, withRead, '也練認讀字'), all),
      h('div', { class: 'lessons' }, boxes.map(b => b.el))),
    h('div', { class: 'sticky' }, sum, start),
    about());
}
function about() {
  return h('details', { class: 'about' }, h('summary', {}, '給爸媽和老師'),
    h('p', {}, '成績只存在這台裝置的瀏覽器裡。一課的每個生字在同一種練習都拿到三顆星，就會得到一張貼紙（認讀字不算在內）。勾選兩課以上一起練，會出現神祕圖案，全部練過一遍就揭曉（目前只有二年級上學期有圖案）。'), h('p', {}, '課文和生字依康軒國語 115 學年度上學期、114 學年度下學期的課本，和孩子手上的版本可能不同。'),
    !hasVoice() && h('p', { class: 'warn' }, '這台裝置目前找不到中文語音，請到系統設定安裝「中文（台灣）」語音，才聽得到造詞。'),
    h('p', {}, '造詞朗讀速度 ', [['慢', .7], ['一般', .9], ['快', 1.1]].map(([t, r]) =>
      h('button', { class: 'btn ghost-btn small' + (store.setting('rate') === r ? ' on' : ''), onclick: e => {
        store.setting('rate', r); [...e.target.parentNode.querySelectorAll('button')].forEach(b => b.classList.toggle('on', b === e.target)); speak('希望，快樂');
      } }, t))),
    h('p', {}, h('button', { class: 'btn ghost-btn small', onclick: () => {
      if (confirm('要清除所有星星、貼紙和神祕圖案嗎？清掉就找不回來了。')) { store.reset(); route(); alert('已經清除了。星星、貼紙和神祕圖案都從頭開始。'); }
    } }, '清除所有星星、貼紙和圖案')),
    h('p', { class: 'src' }, '注音、部首與造詞節錄自中華民國教育部《國語辭典簡編本》（版本 2014_20260929，創用 CC 姓名標示－禁止改作 3.0 臺灣，', h('a', { href: 'data/教育部國語辭典簡編本公眾授權使用說明.pdf' }, '使用說明'), '）；筆順依教育部《國字標準字體筆順學習網》；生字表依教育部教育雲《教育百科》；筆畫名稱依康軒「認識筆畫名稱」表。本遊戲並非教育部或康軒文教出品。'));
}

// ---------- 生字總覽 ----------
function chars() {
  const ls = pickedLessons();
  if (!ls.length) return go('#/home');
  header(ls.length === 1 ? `第${ls[0].n}課 ${ls[0].title}` : `${ls.length} 課一起練`, '#/home/' + book.id);
  const list = pool();
  show(h('section', { class: 'panel' }, h('h2', { class: 'tab blue' }, '練習'),
      h('div', { class: 'modes' }, MODES.map(m => {
        const full = list.filter(c => store.stars(book.id, c, m.id) === 3).length;
        return h('button', { class: 'mode ' + m.id, onclick: () => go('#/play/' + m.id) }, h('span', { class: 'm-ic', 'aria-hidden': 'true' }, m.icon),
          h('b', {}, m.name), h('small', {}, m.hint), h('span', { class: 'bar' }, h('i', { style: { width: full / list.length * 100 + '%' } })), h('small', {}, `三顆星 ${full}／${list.length}`));
      }))),
    h('section', { class: 'panel' }, h('h2', { class: 'tab lilac' }, '生字教學'),
      h('div', { class: 'cells' }, list.map(c => {
        const d = book.chars[c], st = charStars(c);
        return h('button', { class: 'cell', 'aria-label': `${c} ${d.z}`, onclick: () => go('#/learn/' + c) },
          h('span', { class: 'c-box' }, still(d)), h('span', { class: 'c-zy' }, zhuyin(d.z)),
          h('span', { class: 'c-st' }, st.map((n, i) => h('i', { class: 's' + n, title: MODES[i].name }))));
      })),
      h('p', { class: 'legend' }, '四個點是四種練習：', h('i', { class: 's1' }), '一顆星 ', h('i', { class: 's2' }), '兩顆星 ', h('i', { class: 's3' }), '三顆星')));
}

/**
 * 先播真人錄音的單字，再用語音合成念一個詞（發 → 發現）。
 * 單字不交給語音合成：平板會把單獨的「發」念成頭髮的「髮」，破音字也容易念錯
 */
async function sayWithWord(d) {
  const here = location.hash, w = d.words.find(x => x[0].length > 1);
  const ok = await sayChar(d);
  if (ok && d.a && w && here === location.hash) speak(w[0]);
}

// ---------- 生字教學 ----------
function learn([c]) {
  const d = book.chars[c];
  if (!d) return go('#/home');
  const list = pool().includes(c) ? pool() : [...new Set(lessonChars(book.lessons.find(l => l.chars.includes(c) || l.read.includes(c))))];
  const at = list.indexOf(c);
  header('生字教學', '#/chars');
  const svg = board('learn'), g0 = s('g', { class: 'ghost' }), inkG = s('g');
  d.strokes.forEach(st => g0.append(strokePath(st, 'g')));
  svg.append(g0, inkG);
  let run = 0, cur = null;
  const chips = d.strokes.map((st, i) => h('button', { class: 'chip', onclick: () => one(i) }, h('small', {}, String(i + 1)), st.n));
  const mark = i => chips.forEach((x, k) => { x.classList.toggle('now', k === i); x.classList.toggle('done', k < i); });
  const clear = () => { run++; cur?.cancel(); cur = null; hush(); };
  async function one(i) { // 只看這一筆
    clear(); const my = run;
    inkG.replaceChildren(...d.strokes.slice(0, i).map(st => strokePath(st)));
    mark(i); cur = writeStroke(inkG, d.strokes[i], { cls: 'ink now' });
    await Promise.all([cur.done, sayStroke(d.strokes[i].n)]);
    if (my === run) playing(false);
  }
  async function play() {
    clear(); const my = run; playing(true);
    inkG.replaceChildren();
    for (let i = 0; i < d.strokes.length; i++) {
      mark(i); cur = writeStroke(inkG, d.strokes[i], { cls: 'ink now' });
      await Promise.all([cur.done, sayStroke(d.strokes[i].n)]);
      if (my !== run) return;
      inkG.lastChild.firstChild.setAttribute('class', 'ink');
      await wait(140);
      if (my !== run) return;
    }
    mark(d.strokes.length); playing(false);
  }
  const playBtn = h('button', { class: 'btn', onclick: () => { if (playBtn.dataset.on) { clear(); full(); playing(false); } else play(); } });
  const playing = on => { playBtn.dataset.on = on ? '1' : ''; playBtn.textContent = on ? '■ 停止' : '▶ 看筆順'; };
  const full = () => { inkG.replaceChildren(...d.strokes.map(st => strokePath(st))); mark(-1); };
  full(); playing(false);
  leave = clear;
  const say = () => sayWithWord(d);
  const nav = (k, t) => h('button', { class: 'btn ghost-btn', disabled: !list[k], onclick: () => go('#/learn/' + list[k]) }, t);
  show(h('div', { class: 'learn-grid' },
    h('section', { class: 'panel' }, h('div', { class: 'board-wrap' }, svg), h('div', { class: 'row mid' }, nav(at - 1, '‹ 上一個'), playBtn, nav(at + 1, '下一個 ›'))),
    h('section', { class: 'panel info' },
      h('div', { class: 'head' }, h('button', { class: 'big-zy', 'aria-label': `念 ${c}`, onclick: say }, h('b', {}, c), zhuyin(d.z), h('span', {}, '🔊')),
        h('dl', {}, h('div', {}, h('dt', {}, '部首'), h('dd', {}, d.r)), h('div', {}, h('dt', {}, '筆畫'), h('dd', {}, `${d.strokes.length} 畫`)))),
      d.more?.length ? h('p', { class: 'more' }, '還可以念 ', d.more.map(z => zhuyin(z))) : null,
      h('h2', { class: 'tab blue' }, '筆順'), h('div', { class: 'chips' }, chips),
      h('h2', { class: 'tab lilac' }, '造詞'), h('div', { class: 'word-list' }, d.words.map(([w, z]) => h('button', { onclick: () => speak(w) }, rubyWord(w, z, c)))),
      h('h2', { class: 'tab lime' }, '練習這個字'),
      h('div', { class: 'mini-modes' }, MODES.map(m => h('button', { class: 'mode ' + m.id, onclick: () => go(`#/play/${m.id}/${c}`) },
        h('span', { 'aria-hidden': 'true' }, m.icon), h('b', {}, m.name), starRow(store.stars(book.id, c, m.id))))))));
  say();
}

// ---------- 練習 ----------
const MOUNT = {
  trace: (r, d, done) => mountWrite(r, d, { ghost: true, done }),
  blank: (r, d, done) => mountWrite(r, d, { ghost: false, shapes: book.shapes, done }),
  words: (r, d, done) => mountWords(r, d, { done }),
  puzzle: (r, d, done) => mountPuzzle(r, d, { done }),
};
const WHY = {
  write: r => [r.wrong && `寫錯 ${r.wrong} 次`, r.hints && `看了 ${r.hints} 次提示`].filter(Boolean).join('，') || '筆順全部正確！',
  words: r => `答對 ${r.right} 題`,
  puzzle: r => `${r.inOrder ? '筆順正確' : '筆順不太對'}，${r.wrong ? `放錯 ${r.wrong} 次` : '全部一次放對'}`,
};
function play([mode, only]) {
  const m = MODES.find(x => x.id === mode);
  if (!m || (only && !book.chars[only])) return go('#/home');
  // 還沒三顆星的字先練
  const all = pool();
  if (!only && !all.length) return go('#/home');
  const need = all.filter(c => store.stars(book.id, c, mode) < 3);
  const back = only ? '#/learn/' + only : '#/chars';
  let i = 0, stop = null;
  // 多課一起練：神祕圖案（進度跨天累積）
  const picks = pickedLessons().map(l => l.n);
  const many = !only && picks.length > 1 && picks.every(n => book.pics[n]);
  let q = many ? store.quest(book.id, picks, mode, all) : null;
  // 這張圖案還沒練到的字先來，其次是還沒三顆星的字
  const rank = c => (q?.done.has(c) ? 2 : 0) + (need.includes(c) ? 0 : 1);
  const queue = only ? [only] : shuffle(all).sort((a, b) => rank(a) - rank(b));
  const state = () => { const p = book.pics[q.pic], n = p.p.length, d = q.done.size; return { p, n, k: shown(d, all.length, n), d, next: toNext(d, all.length, n) }; };
  const peek = () => {
    const t = state();
    openOverlay(h('div', { class: 'result' }, h('div', { class: 'big-pic' }, mystery(t.p, t.k)), h('h2', {}, '這是什麼圖案呢？'),
      h('p', {}, `練了 ${t.d} 個字，共 ${all.length} 個。${t.k === t.n - 1 ? `再練 ${t.next} 個字，謎底就揭曉了！` : `再練 ${t.next} 個字，就會多看到一塊。`}`), h('button', { class: 'btn', onclick: closeOverlay }, '繼續練習')));
  };
  leave = () => { stop?.(); hush(); closeOverlay(); };
  const turn = () => {
    stop?.(); closeOverlay();
    const c = queue[i], d = book.chars[c];
    header(only ? m.name : `${m.name}　${i + 1}／${queue.length}`, back);
    const body = h('div', { class: 'play ' + mode });
    // 空白模式看不到字，所以用注音和造詞出題
    const w = d.words.find(x => x[0].length > 1);
    const blanked = mode === 'blank' && w ? h('span', { class: 'word' }, [...w[0]].map((x, k) => h('span', { class: 'rb' }, h('b', { class: x === c ? 'hole' : '' }, x === c ? '' : x), zhuyin(w[1].split(/[\s　]+/)[k])))) : null;
    if (many && q.over) q = store.quest(book.id, picks, mode, all); // 上一張揭曉了，換新的
    const t = many && state();
    show(h('section', { class: 'panel' }, h('div', { class: 'ask' },
      t && h('button', { class: 'mys-btn', 'aria-label': `神祕圖案，練了 ${t.d} 個字，共 ${all.length} 個`, onclick: peek }, mystery(t.p, t.k)),
      mode !== 'words' && (blanked || rubyWord(c, d.z)), mode !== 'words' && h('button', { class: 'icon-btn', 'aria-label': '念題目', onclick: () => sayWithWord(d) }, '🔊'), starRow(store.stars(book.id, c, mode), 'sm')), body));
    stop = MOUNT[mode](body, d, async (n, r) => {
      const won = store.record(book.id, book.lessons, c, mode, n);
      let up = null;
      if (many) {
        const a = state(); q.done.add(c); q.over = q.add(c); const b = state();
        if (b.k > a.k) up = { ...b, fresh: b.k - a.k, over: q.over };
      }
      await wait(350);
      result(c, n, WHY[mode === 'trace' || mode === 'blank' ? 'write' : mode](r), won, up);
    });
    if (mode !== 'words') sayChar(d); // 這裡不用語音合成：iPad 念完會把接下來的錄音壓小聲
  };
  function result(c, n, why, won, up) {
    if (up?.over) sfx.cheer(); else sfx.win();
    const last = i === queue.length - 1;
    openOverlay(h('div', { class: 'result' },
      up && reveal(up), !up && h('div', { class: 'r-char' }, still(book.chars[c])), starRow(n, up ? 'md' : 'lg'),
      h('h2', {}, ['', '完成了！', '很棒！', '太厲害了！'][n]), h('p', {}, why),
      h('div', { class: 'row mid' },
        h('button', { class: 'btn ghost-btn', onclick: turn }, '再玩一次'),
        last ? h('button', { class: 'btn', onclick: () => go(back) }, '完成') : h('button', { class: 'btn', onclick: () => { i++; turn(); } }, '下一個字'))));
    if (mode === 'words') speak(['', '完成了', '很棒', '太厲害了'][n]);
    if (won) setTimeout(() => prize(won), 900);
  }
  turn();
}
const confetti = () => h('div', { class: 'confetti', 'aria-hidden': 'true' }, Array.from({ length: 24 }, (_, k) =>
  h('i', { style: { left: (k * 41 % 100) + '%', animationDelay: (k % 8) * .09 + 's', background: ['#ffb400', '#cf1257', '#2b7fc4', '#22855a'][k % 4] } })));
function reveal(u) {
  return h('div', { class: 'cheer' + (u.over ? ' over' : '') }, u.over && confetti(), h('div', { class: 'big-pic' }, mystery(u.p, u.k, u.fresh)),
    h('b', {}, u.over ? `謎底揭曉：${u.p.name}！` : guess(u.k, u.n)),
    h('small', {}, u.over ? '已經收進收集冊了' : u.k === u.n - 1 ? `再練 ${u.next} 個字，謎底就揭曉` : `再練 ${u.next} 個字，就會再多看到一塊`));
}
function prize(id) {
  const [, lesson, mode] = id.split('/'), k = sticker(mode, +lesson), box = overlay.querySelector('.result');
  if (!box) return;
  sfx.win();
  box.prepend(h('div', { class: 'prize' }, h('div', { class: 'sticker new' }, h('span', {}, k.e)), h('p', {}, `第${lesson}課${MODES.find(m => m.id === mode).name}全部三顆星，得到「${k.n}」貼紙！`)));
  speak(`恭喜你，得到${k.n}貼紙`);
}
function openOverlay(el) { overlay.hidden = false; overlay.replaceChildren(el); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.querySelector('.btn:not(.ghost-btn)')?.focus({ preventScroll: true }); }
function closeOverlay() { overlay.hidden = true; overlay.replaceChildren(); }

// ---------- 收集冊：神祕圖案與貼紙 ----------
const albumTabs = on => h('div', { class: 'tabs', role: 'group', 'aria-label': '收集冊' }, [['#/album', `神祕圖案 ${store.picCount()}`], ['#/stickers', `貼紙 ${store.stickerCount()}`]].map(([to, t], i) =>
  h('button', { class: 'btn ghost-btn' + (i === on ? ' on' : ''), 'aria-pressed': String(i === on), onclick: () => go(to) }, t)));
function album() {
  header('收集冊', '#/home/' + book.id);
  const got = book.lessons.filter(l => store.hasPic(store.picId(book.id, l.n))).length;
  show(albumTabs(0), h('section', { class: 'panel' }, h('h2', { class: 'tab lime' }, `康軒國語第${book.vol}冊`),
    h('p', { class: 'album-tip' }, !Object.keys(book.pics).length ? '這一冊還沒有神祕圖案，練習一樣可以拿星星和貼紙。' : got === book.lessons.length ? '全部收集到了，好厲害！' : `收集到 ${got} 張，共 ${book.lessons.length} 張。勾選兩課以上一起練，就會出現其中一課的神祕圖案。`),
    h('div', { class: 'pics' }, book.lessons.filter(l => book.pics[l.n]).map(l => {
      const p = book.pics[l.n], date = store.hasPic(store.picId(book.id, l.n));
      if (!date || !p) return h('div', { class: 'pic' }, h('span', { class: 'q' }, '?'), h('b', {}, '？？？'), h('small', {}, `第${l.n}課`));
      const open = () => openOverlay(h('div', { class: 'result' }, h('div', { class: 'big-pic' }, mystery(p, p.p.length)), h('h2', {}, p.name),
        h('p', {}, `第${l.n}課　${l.title}`), h('small', {}, `${date.replaceAll('-', '/')} 收集到`), h('button', { class: 'btn', onclick: closeOverlay }, '關閉')));
      return h('button', { class: 'pic got', onclick: open }, mystery(p, p.p.length), h('b', {}, p.name), h('small', {}, `第${l.n}課`));
    }))));
}
function stickers() {
  header('收集冊', '#/home/' + book.id);
  show(albumTabs(1), MODES.map(m => h('section', { class: 'panel' }, h('h2', { class: 'tab ' + ({ trace: 'blue', blank: 'lilac', words: 'lime', puzzle: 'pink' })[m.id] }, `${m.name}：${setName(m.id)}`),
    h('div', { class: 'album' }, book.lessons.map(l => {
      const got = store.hasSticker(store.stickerId(book.id, l.n, m.id)), k = sticker(m.id, l.n);
      const full = l.chars.filter(c => store.stars(book.id, c, m.id) === 3).length;
      return h('div', { class: 'slot' }, h('div', { class: 'sticker' + (got ? '' : ' empty') }, h('span', {}, got ? k.e : '?')),
        h('b', {}, got ? k.n : `第${l.n}課`), h('small', {}, got ? got.replaceAll('-', '/') : `三顆星 ${full}／${l.chars.length}`));
    })))));
}

// ---------- 路由 ----------
/** 上次選的那一冊；沒有紀錄就用練過的那一冊，都沒有就從一年級開始 */
function firstBook() {
  const has = id => books.some(b => b.id === id && b.file);
  return [store.setting('book'), books.find(b => store.used(b.id))?.id].find(has) || books.find(b => b.file).id;
}
const PAGES = { home, chars, learn, play, album, stickers };
let nav = 0;
async function route() {
  const my = ++nav;
  leave?.(); leave = null; closeOverlay();
  const [, page = 'home', ...args] = decodeURIComponent(location.hash).split('/');
  try {
    if (!books) { const b = await getJSON('data/books.json'); books = b.books; shapes = b.strokeShapes; setStrokeAudio(b.strokeAudio); }
    book ||= await loadBook(firstBook());
    if (my === nav) await (PAGES[page] || home)(args);
  } catch (e) {
    console.error(e);
    app.replaceChildren(h('p', { class: 'loading' }, '資料載入失敗。請確認網路連線後，重新整理頁面。'));
  }
}
addEventListener('hashchange', route);
// 別的分頁改了紀錄，或從背景回到這一頁：更新畫面（練習到一半就不打斷）
const refresh = () => { store.load(); if (book && !location.hash.startsWith('#/play') && !location.hash.startsWith('#/learn')) route(); };
addEventListener('storage', refresh);
addEventListener('pageshow', e => { if (e.persisted) refresh(); });
route();
