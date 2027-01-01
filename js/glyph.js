// 生字 SVG：米字格、筆畫外框、筆順動畫。座標系與教育部筆順資料相同（2048 × 2048）
const NS = 'http://www.w3.org/2000/svg';
export const SIZE = 2048;
let uid = 0;

export function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}

export function grid() {
  const m = SIZE / 2, e = SIZE - 12;
  return s('g', { class: 'grid' },
    s('rect', { x: 12, y: 12, width: SIZE - 24, height: SIZE - 24, rx: 40 }),
    s('path', { d: `M${m} 12V${e}M12 ${m}H${e}M12 12L${e} ${e}M${e} 12L12 ${e}` }));
}

export const board = (cls = '', withGrid = true) =>
  s('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'board ' + cls }, ...(withGrid ? [grid()] : []));

export const strokePath = (st, cls = 'ink') => s('path', { d: st.d, class: cls });

// 長得太像、小孩分不出來的筆畫，遊戲裡當成同一種
const SAME = { 豎撇: '撇', 長頓點: '點' };
export const kind = n => SAME[n] || n;

/** 單獨一筆的小圖（筆畫按鈕、拼片用） */
export function strokeIcon(st, pad = 120) {
  const [x0, y0, x1, y1] = st.b, m = Math.max(x1 - x0, y1 - y0, 420) + pad;
  return s('svg', { viewBox: `${(x0 + x1 - m) / 2} ${(y0 + y1 - m) / 2} ${m} ${m}` }, strokePath(st));
}

/** 靜態的整個字 */
export function still(data, cls = '') {
  const b = board(cls, false);
  data.strokes.forEach(st => b.append(strokePath(st)));
  return b;
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const pathLen = t => t.slice(1).reduce((n, p, i) => n + dist(t[i], p), 0);

/** 沿著中心軌跡把一筆「寫」出來；回傳 Promise 與取消函式 */
export function writeStroke(svg, st, { cls = 'ink', ms } = {}) {
  const id = 'c' + (++uid), L = pathLen(st.t);
  const clip = s('clipPath', { id }, s('path', { d: st.d }));
  const ext = (a, b, k) => { const d = dist(a, b) || 1; return [a[0] + (a[0] - b[0]) / d * k, a[1] + (a[1] - b[1]) / d * k]; };
  const t = [ext(st.t[0], st.t[1], 40), ...st.t.slice(1, -1), ext(st.t.at(-1), st.t.at(-2), 90)];
  const len = pathLen(t) + 10;
  const line = s('polyline', {
    points: t.map(p => p.join()).join(' '), class: cls + ' brush', 'clip-path': `url(#${id})`,
    'stroke-dasharray': `${len} ${len + 400}`, 'stroke-dashoffset': len,
  });
  const g = s('g', {}, clip, line);
  svg.append(g);
  const dur = ms ?? Math.max(450, Math.min(1500, L * 0.75));
  let raf, stop = false, finish;
  const p = new Promise(res => {
    finish = res;
    const t0 = performance.now();
    (function tick(now) {
      if (stop) return;
      const k = Math.min(1, Math.max(0, now - t0) / dur);
      line.setAttribute('stroke-dashoffset', len * (1 - k));
      if (k < 1) raf = requestAnimationFrame(tick);
      else { g.replaceChildren(strokePath(st, cls)); res(g); }
    })(t0);
  });
  return { done: p, el: g, cancel() { stop = true; cancelAnimationFrame(raf); g.remove(); finish(null); } };
}
