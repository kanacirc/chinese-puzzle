import { h, zhuyin, rubyWord, starRow, shuffle, wait } from './util.js';
import * as store from './store.js';
import { MODES } from './store.js';
import { speak, sayStroke, sayChar, setStrokeAudio, hush, unlock, sfx, hasVoice } from './speech.js';
import { board, strokePath, writeStroke, still, s } from './glyph.js';
import { mountWrite } from './modes/write.js';
import { mountWords } from './modes/words.js';
import { mountPuzzle } from './modes/puzzle.js';
import { MILESTONES, reached } from './cheer.js';
import { sticker, setName } from './stickers.js';

const app = document.getElementById('app'), bar = document.getElementById('bar'), overlay = document.getElementById('overlay');
const GRADES = '一二三四五六';
let books, book, leave = null;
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
    cache[id] = { ...meta, ...d };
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
    h('button', { class: 'btn small', onclick: () => go('#/stickers') }, '貼紙簿 ', h('b', {}, String(store.stickerCount()))),
    snd);
}
const show = (...kids) => { app.replaceChildren(...kids.flat().filter(Boolean)); scrollTo(0, 0); };

// ---------- 選擇範圍 ----------
async function home([id]) {
  const cur = books.find(b => b.id === id) || books.find(b => b.file);
  book = await loadBook(cur.id);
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
    h('section', { class: 'panel' }, h('h2', { class: 'tab lime' }, `康軒國語第${book.vol}冊`), h('div', { class: 'row end' }, h('label', { class: 'check' }, withRead, '也練認讀字'), all),
      h('div', { class: 'lessons' }, boxes.map(b => b.el))),
    h('div', { class: 'sticky' }, sum, start),
    about());
}
function about() {
  return h('details', { class: 'about' }, h('summary', {}, '給爸媽和老師'),
    h('p', {}, '成績只存在這台裝置的瀏覽器裡。一課的每個生字在同一種練習都拿到三顆星，就會得到一張貼紙（認讀字不算在內）。'),
    !hasVoice() && h('p', { class: 'warn' }, '這台裝置目前找不到中文語音，請到系統設定安裝「中文（台灣）」語音，才聽得到造詞。'),
    h('p', {}, '造詞朗讀速度 ', [['慢', .7], ['一般', .9], ['快', 1.1]].map(([t, r]) =>
      h('button', { class: 'btn ghost-btn small' + (store.setting('rate') === r ? ' on' : ''), onclick: e => {
        store.setting('rate', r); [...e.target.parentNode.querySelectorAll('button')].forEach(b => b.classList.toggle('on', b === e.target)); speak('希望，快樂');
      } }, t))),
    h('p', {}, h('button', { class: 'btn ghost-btn small', onclick: () => {
      if (confirm('要清除所有星星和貼紙嗎？清掉就找不回來了。')) { store.reset(); route(); }
    } }, '清除所有星星和貼紙')),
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
  const say = async () => { const my = run; await sayChar(d); if (my === run && location.hash === here && d.words.length) speak(`${d.words[0][0]}的${c}`); };
  const here = location.hash;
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
  blank: (r, d, done) => mountWrite(r, d, { ghost: false, done }),
  words: (r, d, done) => mountWords(r, d, { done }),
  puzzle: (r, d, done) => mountPuzzle(r, d, { done }),
};
const WHY = {
  write: r => [r.wrong && `筆順或方向錯 ${r.wrong} 次`, r.hints && `看了 ${r.hints} 次提示`].filter(Boolean).join('，') || '筆順全部正確！',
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
  const queue = only ? [only] : [...shuffle(need), ...shuffle(all.filter(c => !need.includes(c)))];
  const back = only ? '#/learn/' + only : '#/chars';
  let i = 0, stop = null;
  // 進度：選取範圍裡練過幾個字（跨天累積）；如果早就全部練過，就改算這一輪練了幾個
  const many = !only && pickedLessons().length > 1;
  const again = all.every(c => store.stars(book.id, c, mode));
  const doneNow = new Set();
  const progress = () => again ? doneNow.size : all.filter(c => store.stars(book.id, c, mode)).length;
  leave = () => { stop?.(); hush(); closeOverlay(); };
  const turn = () => {
    stop?.(); closeOverlay();
    const c = queue[i], d = book.chars[c];
    header(only ? m.name : `${m.name}　${i + 1}／${queue.length}`, back);
    const body = h('div', { class: 'play ' + mode });
    // 空白模式看不到字，所以用注音和造詞出題
    const w = d.words.find(x => x[0].length > 1);
    const ask = w ? `${w[0]}的${c}` : c;
    const blanked = mode === 'blank' && w ? h('span', { class: 'word' }, [...w[0]].map((x, k) => h('span', { class: 'rb' }, h('b', { class: x === c ? 'hole' : '' }, x === c ? '' : x), zhuyin(w[1].split(/[\s　]+/)[k])))) : null;
    const pc = progress() / all.length * 100;
    show(many && h('div', { class: 'trip', role: 'progressbar', 'aria-valuenow': Math.round(pc), 'aria-label': `練了 ${progress()} 個字，共 ${all.length} 個` },
      h('i', { style: { width: pc + '%' } }), MILESTONES.map(k => h('span', { class: pc >= k.at ? 'got' : '', style: { left: k.at + '%' } }, k.e))),
    h('section', { class: 'panel' }, h('div', { class: 'ask' },
      mode !== 'words' && (blanked || rubyWord(c, d.z)), mode !== 'words' && h('button', { class: 'icon-btn', 'aria-label': '念題目', onclick: () => speak(ask) }, '🔊'), starRow(store.stars(book.id, c, mode), 'sm')), body));
    stop = MOUNT[mode](body, d, async (n, r) => {
      const before = progress();
      const won = store.record(book.id, book.lessons, c, mode, n);
      doneNow.add(c);
      const up = many && reached(before, progress(), all.length);
      await wait(350);
      result(c, n, WHY[mode === 'trace' || mode === 'blank' ? 'write' : mode](r), won, up);
    });
    if (mode !== 'words') sayChar(d); // 這裡不用語音合成：iPad 念完會把接下來的錄音壓小聲
  };
  function result(c, n, why, won, up) {
    if (up) sfx.cheer(); else sfx.win();
    const last = i === queue.length - 1;
    openOverlay(h('div', { class: 'result' },
      up && cheer(up, progress(), all.length),
      h('div', { class: 'r-char' }, still(book.chars[c])), starRow(n, 'lg'),
      h('h2', {}, ['', '完成了！', '很棒！', '太厲害了！'][n]), h('p', {}, why),
      h('div', { class: 'row mid' },
        h('button', { class: 'btn ghost-btn', onclick: turn }, '再玩一次'),
        last ? h('button', { class: 'btn', onclick: () => go(back) }, '完成') : h('button', { class: 'btn', onclick: () => { i++; turn(); } }, '下一個字'))));
    if (mode === 'words') speak(['', '完成了', '很棒', '太厲害了'][n]);
    if (won) setTimeout(() => prize(won), 900);
  }
  turn();
}
function cheer(m, n, total) {
  return h('div', { class: 'cheer' },
    h('div', { class: 'confetti', 'aria-hidden': 'true' }, Array.from({ length: 24 }, (_, k) =>
      h('i', { style: { left: (k * 41 % 100) + '%', animationDelay: (k % 8) * .09 + 's', background: ['#ffb400', '#cf1257', '#2b7fc4', '#22855a'][k % 4] } }))),
    h('span', { class: 'c-e' }, m.e), h('b', {}, m.t), h('small', {}, `練了 ${n} 個字，共 ${total} 個（${Math.floor(n / total * 100)}%）`));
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

// ---------- 貼紙簿 ----------
function stickers() {
  header('貼紙簿', '#/home/' + book.id);
  show(MODES.map(m => h('section', { class: 'panel' }, h('h2', { class: 'tab ' + ({ trace: 'blue', blank: 'lilac', words: 'lime', puzzle: 'pink' })[m.id] }, `${m.name}：${setName(m.id)}`),
    h('div', { class: 'album' }, book.lessons.map(l => {
      const got = store.hasSticker(store.stickerId(book.id, l.n, m.id)), k = sticker(m.id, l.n);
      const full = l.chars.filter(c => store.stars(book.id, c, m.id) === 3).length;
      return h('div', { class: 'slot' }, h('div', { class: 'sticker' + (got ? '' : ' empty') }, h('span', {}, got ? k.e : '?')),
        h('b', {}, got ? k.n : `第${l.n}課`), h('small', {}, got ? got.replaceAll('-', '/') : `三顆星 ${full}／${l.chars.length}`));
    })))));
}

// ---------- 路由 ----------
const PAGES = { home, chars, learn, play, stickers };
let nav = 0;
async function route() {
  const my = ++nav;
  leave?.(); leave = null; closeOverlay();
  const [, page = 'home', ...args] = decodeURIComponent(location.hash).split('/');
  try {
    if (!books) { const b = await getJSON('data/books.json'); books = b.books; setStrokeAudio(b.strokeAudio); }
    book ||= await loadBook(books.find(b => b.file).id);
    if (my === nav) await (PAGES[page] || home)(args);
  } catch (e) {
    console.error(e);
    app.replaceChildren(h('p', { class: 'loading' }, '資料載入失敗。請確認網路連線後，重新整理頁面。'));
  }
}
addEventListener('hashchange', route);
route();
