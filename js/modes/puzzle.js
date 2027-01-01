// 拼字遊戲：拖曳筆畫拼片
import { h, shuffle } from '../util.js';
import { board, strokePath, s, SIZE } from '../glyph.js';
import { puzzleStars, resample } from '../match.js';
import { sayStroke, sfx } from '../speech.js';

const NEAR = 300;   // 吸附距離（格子寬是 2048，約 15%）
const ALMOST = 480; // 再遠一點算「差一點點」：拼片會回去，但不算放錯

/** 兩個拼片長得幾乎一樣（例如並排的橫），放在彼此的位置也算對 */
export function alike(a, b) {
  if (a.n !== b.n) return false;
  const [A, B] = [a, b].map(x => resample(x.t, 12).map(p => [p[0] - x.c[0], p[1] - x.c[1]]));
  return A.every((p, i) => Math.hypot(p[0] - B[i][0], p[1] - B[i][1]) < 120);
}

/** 拼片 i 放在 pos（拼片中心）時，會吸到哪一筆？沒有就 -1。距離差不多時優先筆順在前的 */
export function snapTo(strokes, left, i, pos, near = NEAR) {
  const d = j => Math.hypot(pos[0] - strokes[j].c[0], pos[1] - strokes[j].c[1]);
  const can = left.filter(j => (j === i || alike(strokes[i], strokes[j])) && d(j) < near);
  return can.sort((a, b) => d(a) - d(b))[0] ?? -1;
}

export function mountPuzzle(root, data, { done }) {
  const st = data.strokes.map(x => {
    const xs = x.b; // [x0,y0,x1,y1] 外框
    return { ...x, c: [(xs[0] + xs[2]) / 2, (xs[1] + xs[3]) / 2] };
  });
  const svg = board('puzzle'), inkG = s('g');
  svg.append(inkG);
  const only = st.length === 1;
  if (!only) inkG.append(strokePath(st[0], 'ink first'));
  let left = st.map((_, i) => i).slice(only ? 0 : 1), inOrder = true, wrong = 0, dead = false;

  const tray = h('div', { class: 'tray' + (left.length > 9 ? ' many' : '') });
  const tip = h('p', { class: 'tip', 'aria-live': 'polite' }, '把拼片拖到格子裡，照筆順拼會有更多星星');
  const wrapEl = h('div', { class: 'board-wrap' }, svg);
  root.append(h('div', { class: 'stage puzzle-stage' }, wrapEl, h('div', { class: 'side' }, tray, tip)));

  const piece = i => {
    const [x0, y0, x1, y1] = st[i].b, m = Math.max(x1 - x0, y1 - y0, 420) + 120, [cx, cy] = st[i].c;
    const el = h('div', { class: 'piece', role: 'button', 'aria-label': `拼片 ${st[i].n}` },
      s('svg', { viewBox: `${cx - m / 2} ${cy - m / 2} ${m} ${m}` }, strokePath(st[i])), h('span', {}, st[i].n));
    el.dataset.i = i;
    el.addEventListener('pointerdown', e => grab(e, el));
    return el;
  };
  tray.append(...shuffle(left).map(piece));

  let busy = false;
  function grab(e, el) {
    if (busy || dead || e.button > 0) return;
    e.preventDefault(); busy = true;
    const i = +el.dataset.i, r = svg.getBoundingClientRect(), k = r.width / SIZE;
    const fly = s('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'fly', style: `width:${r.width}px;height:${r.height}px` }, strokePath(st[i], 'ink held'));
    document.body.append(fly);
    el.classList.add('out');
    const lift = e.pointerType === 'touch' ? 40 : 0; // 手指不要蓋住拼片
    let cx, cy;
    const move = ev => {
      if (ev.pointerId !== e.pointerId) return;
      cx = ev.clientX; cy = ev.clientY - lift;
      fly.style.transform = `translate(${cx - st[i].c[0] * k}px,${cy - st[i].c[1] * k}px)`;
    };
    move(e);
    const end = ev => {
      if (ev.pointerId !== e.pointerId) return;
      removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      if (dead) return fly.remove();
      const b = svg.getBoundingClientRect(), pos = [(cx - b.left) / k, (cy - b.top) / k];
      const inside = pos[0] > -100 && pos[1] > -100 && pos[0] < SIZE + 100 && pos[1] < SIZE + 100;
      const j = inside && ev.type !== 'pointercancel' ? snapTo(st, left, i, pos) : -1;
      if (j >= 0) { fly.remove(); busy = false; return place(i, j, el); }
      if (inside && ev.type !== 'pointercancel') {
        if (snapTo(st, left, i, pos, ALMOST) >= 0) tip.textContent = '差一點點，再靠近一點';
        else { wrong++; sfx.no(); tip.textContent = '位置不太對，拼片回去了，再試試看'; }
      }
      const t = el.getBoundingClientRect();
      fly.classList.add('back');
      fly.style.transform = `translate(${t.left + t.width / 2 - st[i].c[0] * k * .2}px,${t.top + t.height / 2 - st[i].c[1] * k * .2}px) scale(.2)`;
      setTimeout(() => { fly.remove(); el.classList.remove('out'); busy = false; }, 280);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }

  function place(i, j, el) {
    if (j !== left[0]) { inOrder = false; tip.textContent = `位置對了！不過這是第 ${j + 1} 筆`; }
    else tip.textContent = '';
    left = left.filter(x => x !== j);
    inkG.append(strokePath(st[j], 'ink land'));
    if (i !== j) { // 放的是長得一樣的拼片：另一片頂替它
      const other = [...tray.children].find(p => +p.dataset.i === j);
      if (other) other.replaceWith(piece(i));
    }
    el.remove();
    sfx.snap();
    const said = sayStroke(st[j].n);
    if (!left.length) {
      svg.classList.add('finished');
      said.then(() => { if (!dead) done(puzzleStars(inOrder, !wrong), { inOrder, wrong }); });
    }
  }
  return () => { dead = true; document.querySelectorAll('.fly').forEach(x => x.remove()); };
}
