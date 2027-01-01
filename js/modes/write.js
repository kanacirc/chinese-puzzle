// 新手練習（有底字）與筆順大師（空白，可以手寫，也可以點筆畫按鈕）共用
import { h } from '../util.js';
import { board, strokePath, strokeIcon, writeStroke, kind, s, SIZE } from '../glyph.js';
import { judge, writeStars } from '../match.js';
import { sayStroke, sfx } from '../speech.js';

/** 手寫的線直接畫在 canvas 上，每次只補新的一小段，寫再快也跟得上 */
function makePen(svg) {
  const el = h('canvas', { class: 'pen' }), g = el.getContext('2d', { desynchronized: true });
  const r = svg.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
  el.width = Math.round(r.width * dpr); el.height = Math.round(r.height * dpr);
  const k = el.width / SIZE;
  g.scale(k, k); g.lineWidth = 74; g.lineCap = g.lineJoin = 'round';
  let last = null;
  const pen = {
    el, rect: r,
    to(p) { g.strokeStyle = '#2b7fc4'; g.beginPath(); g.moveTo(...(last || p)); g.lineTo(...p); g.stroke(); last = p; },
    bad() {
      g.globalCompositeOperation = 'source-in'; g.fillStyle = '#d2452d'; g.fillRect(0, 0, SIZE, SIZE);
      requestAnimationFrame(() => el.classList.add('bad')); setTimeout(() => el.remove(), 480);
    },
  };
  svg.after(el);
  return pen;
}

/** shapes：有給就多一排筆畫按鈕，點對了會自動寫出那一筆，可以跟手寫混著用 */
export function mountWrite(root, data, { ghost, shapes, done }) {
  const svg = board('write');
  const n = data.strokes.length;
  let at = 0, wrong = 0, hints = 0, dead = false, hint = null, ending = false;

  const ghostG = s('g', { class: 'ghost' });
  if (ghost) data.strokes.forEach(st => ghostG.append(strokePath(st, 'g')));
  const inkG = s('g'), hintG = s('g');
  svg.append(ghostG, inkG, hintG);

  const tip = h('p', { class: 'tip', 'aria-live': 'polite' }, ghost ? '從第一筆開始，照著灰色的字寫' : '第一筆是什麼？寫出來，或點下面的筆畫');
  const count = h('p', { class: 'count' });
  const name = h('p', { class: 'stroke-name', 'aria-live': 'polite' });
  const hintBtn = h('button', { class: 'btn ghost-btn small hint-btn', onclick: showHint }, '💡 看提示');
  const upd = () => { count.textContent = `第 ${Math.min(at + 1, n)} 筆，共 ${n} 筆`; };
  upd();
  const keys = shapes && h('div', { class: 'keys', role: 'group', 'aria-label': '筆畫按鈕' }, shapes.map(x =>
    h('button', { 'aria-label': x.n, onclick: e => choose(x.n, e.currentTarget) }, strokeIcon(x, 60), h('span', {}, x.n))));
  root.append(h('div', { class: 'stage' + (keys ? ' with-keys' : '') }, h('div', { class: 'board-wrap' }, svg), h('div', { class: 'side' }, count, name, tip, hintBtn, keys)));

  const clearHint = () => { hint?.cancel(); hint = null; hintG.replaceChildren(); };
  function showHint() { // 只有自己按才算看提示
    if (ending || hint) return; // 正在播就不重複算
    hints++; clearHint();
    const w = hint = writeStroke(hintG, data.strokes[at], { cls: 'peek', ms: 900 });
    tip.textContent = '這一筆是這樣寫';
    w.done.then(() => setTimeout(() => { w.el.remove(); if (hint === w) hint = null; }, 500));
  }
  function blink() { // 空白模式筆順錯了：閃一下正確的那一筆，不算看提示
    clearHint();
    const p = strokePath(data.strokes[at], 'blink');
    p.addEventListener('animationend', () => p.remove());
    hintG.append(p);
  }

  /** 這一筆完成了（手寫或點按鈕）；drawn 是寫字動畫，全部寫完要等它 */
  function next(drawn) {
    const st = data.strokes[at];
    clearHint();
    ghostG.children[at]?.classList.add('gone');
    name.textContent = st.n; tip.textContent = '';
    at++; upd();
    const said = sayStroke(st.n);
    if (at < n) return;
    ending = true; hintBtn.disabled = true;
    Promise.all([said, drawn]).then(() => {
      if (dead) return;
      svg.classList.add('finished');
      done(writeStars(wrong, hints), { wrong, hints });
    });
  }
  function choose(picked, btn) { // 點筆畫按鈕
    if (dead || ending || pid !== null) return;
    const st = data.strokes[at];
    if (kind(picked) === kind(st.n)) { // 對了就幫忙寫
      next(writeStroke(inkG, st, { ms: 420 }).done);
      if (picked !== st.n) tip.textContent = `很接近！這一筆叫「${st.n}」`;
      return;
    }
    wrong++; sfx.no();
    btn.classList.remove('nope'); void btn.offsetWidth; btn.classList.add('nope');
    tip.textContent = `第 ${at + 1} 筆不是「${picked}」`;
    blink();
  }

  // 有觸控筆時忽略手掌
  let pts = null, pen = null, pid = null, penSeen = 0;
  const pos = e => [(e.clientX - pen.rect.left) / pen.rect.width * SIZE, (e.clientY - pen.rect.top) / pen.rect.height * SIZE];
  const add = e => { const p = pos(e); pts.push(p); pen.to(p); };
  svg.addEventListener('pointerdown', e => {
    if (dead || ending || pid !== null || e.button > 0) return;
    if (e.pointerType === 'pen') penSeen = Date.now();
    if (e.pointerType === 'touch' && Date.now() - penSeen < 4000) return;
    e.preventDefault();
    pid = e.pointerId; svg.setPointerCapture(pid);
    pts = []; pen = makePen(svg);
    add(e);
  });
  svg.addEventListener('pointermove', e => {
    if (e.pointerId !== pid) return;
    const evs = e.getCoalescedEvents?.() || [];
    for (const ev of evs.length ? evs : [e]) add(ev);
  });
  const up = e => {
    if (e.pointerId !== pid) return;
    pid = null;
    if (e.type === 'pointerup') add(e); // 寫很快時，最後一小段只會出現在放開的那一刻
    const got = e.type === 'pointercancel' ? { r: 'tap' } : judge(pts, data.strokes, at);
    if (got.r === 'tap') return pen.el.remove();
    if (got.r === 'ok') {
      pen.el.remove();
      inkG.append(strokePath(data.strokes[at], 'ink land'));
      next();
      return;
    }
    pen.bad();
    if (got.r === 'no') { tip.textContent = '差一點點，再試一次'; return; } // 寫歪了不算錯
    wrong++; sfx.no();
    tip.textContent = got.r === 'order' ? `這是第 ${got.at + 1} 筆，現在要寫第 ${at + 1} 筆` : '方向反了，換另一頭開始寫';
    if (got.r === 'order' && !ghost) blink();
  };
  svg.addEventListener('pointerup', up);
  svg.addEventListener('pointercancel', up);
  return () => { dead = true; clearHint(); };
}
