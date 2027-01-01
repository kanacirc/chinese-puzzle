// 新手練習（有底字）與筆順大師（空白）共用
import { h } from '../util.js';
import { board, strokePath, writeStroke, s, SIZE } from '../glyph.js';
import { judge, writeStars } from '../match.js';
import { sayStroke, sfx } from '../speech.js';

const HINT_AFTER = 3;

export function mountWrite(root, data, { ghost, done }) {
  const svg = board('write');
  const n = data.strokes.length;
  let at = 0, wrong = 0, miss = 0, hints = 0, dead = false, hint = null, ending = false;

  const ghostG = s('g', { class: 'ghost' });
  if (ghost) data.strokes.forEach(st => ghostG.append(strokePath(st, 'g')));
  const inkG = s('g'), hintG = s('g'), penG = s('g');
  svg.append(ghostG, inkG, hintG, penG);

  const tip = h('p', { class: 'tip', 'aria-live': 'polite' }, ghost ? '從第一筆開始，照著灰色的字寫' : '想一想，第一筆是什麼？');
  const count = h('p', { class: 'count' });
  const name = h('p', { class: 'stroke-name', 'aria-live': 'polite' });
  const upd = () => { count.textContent = `第 ${Math.min(at + 1, n)} 筆，共 ${n} 筆`; };
  upd();
  root.append(h('div', { class: 'stage' }, h('div', { class: 'board-wrap' }, svg), h('div', { class: 'side' }, count, name, tip)));

  function showHint() {
    hints++; miss = 0;
    hint?.cancel();
    const w = hint = writeStroke(hintG, data.strokes[at], { cls: 'peek', ms: 900 });
    tip.textContent = '偷偷告訴你，這一筆是這樣寫';
    w.done.then(() => setTimeout(() => w.el.remove(), 500));
  }

  // 有觸控筆時忽略手掌
  let pts = null, line = null, pid = null, penSeen = 0;
  const pos = e => {
    const r = svg.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * SIZE, (e.clientY - r.top) / r.height * SIZE];
  };
  svg.addEventListener('pointerdown', e => {
    if (dead || ending || pid !== null || e.button > 0) return;
    if (e.pointerType === 'pen') penSeen = Date.now();
    if (e.pointerType === 'touch' && Date.now() - penSeen < 4000) return;
    e.preventDefault();
    pid = e.pointerId; svg.setPointerCapture(pid);
    pts = [pos(e)];
    line = s('polyline', { class: 'pen' });
    penG.replaceChildren(line);
  });
  svg.addEventListener('pointermove', e => {
    if (e.pointerId !== pid) return;
    const evs = e.getCoalescedEvents?.() || [];
    for (const ev of evs.length ? evs : [e]) pts.push(pos(ev));
    line.setAttribute('points', pts.map(p => p.map(Math.round).join()).join(' '));
  });
  const up = e => {
    if (e.pointerId !== pid) return;
    pid = null;
    const drawn = line, got = e.type === 'pointercancel' ? { r: 'tap' } : judge(pts, data.strokes, at);
    if (got.r === 'tap') return drawn.remove();
    if (got.r === 'ok') {
      drawn.remove(); hint?.cancel(); hint = null; hintG.replaceChildren();
      const st = data.strokes[at];
      inkG.append(strokePath(st, 'ink land'));
      ghostG.children[at]?.classList.add('gone');
      name.textContent = st.n; tip.textContent = '';
      at++; miss = 0; upd();
      const said = sayStroke(st.n);
      if (at === n) {
        ending = true;
        svg.classList.add('finished');
        said.then(() => { if (!dead) done(writeStars(n, wrong, hints), { wrong, hints }); });
      }
      return;
    }
    wrong++; miss++;
    sfx.no();
    drawn.classList.add('bad'); setTimeout(() => drawn.remove(), 450);
    tip.textContent = got.r === 'order' ? `這是第 ${got.at + 1} 筆，現在要寫第 ${at + 1} 筆`
      : got.r === 'reverse' ? '方向反了，換另一頭開始寫' : '差一點點，再試一次';
    if (miss >= HINT_AFTER) showHint();
  };
  svg.addEventListener('pointerup', up);
  svg.addEventListener('pointercancel', up);
  return () => { dead = true; hint?.cancel(); };
}
