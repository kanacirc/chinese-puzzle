// 神祕圖案：先看到剪影，練過的字越多露出越多塊，全部練完才揭曉
import { h } from './util.js';

/** 練了 done／total 個字時該露出幾塊（共 n 塊）；最後一塊一定留到全部練完 */
export const shown = (done, total, n) => done >= total ? n : Math.min(n - 1, Math.floor(done / total * n));

/** 還要再練幾個字才會多露出一塊 */
export function toNext(done, total, n) {
  const now = shown(done, total, n);
  for (let d = done + 1; d <= total; d++) if (shown(d, total, n) > now) return d - done;
  return 0;
}

// mask-position 的百分比會扣掉圖塊本身大小，所以換算成「左上角在 x%」要除以 (1 - 寬)
const place = ([x, y, r]) => {
  const w = Math.min(r * 2, 99), fx = (x - w / 2) / (100 - w) * 100, fy = (y - w / 2) / (100 - w) * 100;
  return { img: 'radial-gradient(circle closest-side, #000 88%, transparent)', pos: `${fx}% ${fy}%`, size: `${w}% ${w}%` };
};
function masked(src, ps, cls) {
  const im = h('img', { src, class: cls, alt: '', draggable: 'false' });
  const m = ps.map(place);
  for (const pre of ['mask', 'webkitMask']) {
    im.style[pre + 'Image'] = m.map(x => x.img).join(); im.style[pre + 'Position'] = m.map(x => x.pos).join();
    im.style[pre + 'Size'] = m.map(x => x.size).join(); im.style[pre + 'Repeat'] = 'no-repeat';
  }
  return im;
}

/** pic：{name, src, p:[[x%,y%,半徑%]…]}；k：露出幾塊；fresh：剛剛露出的塊數（會有動畫） */
export function mystery(pic, k, fresh = 0) {
  const all = k >= pic.p.length, old = pic.p.slice(0, k - fresh), neu = pic.p.slice(k - fresh, k);
  const box = h('div', { class: 'mystery' + (all ? ' all' : ''), role: 'img', 'aria-label': all ? pic.name : `神祕圖案，露出 ${k}／${pic.p.length}` },
    h('img', { src: pic.src, class: 'sil', alt: '', draggable: 'false' }));
  if (all) box.append(h('img', { src: pic.src, class: fresh ? 'fresh' : '', alt: '', draggable: 'false' }));
  if (old.length && (!all || fresh)) box.append(masked(pic.src, old, ''));
  if (neu.length && !all) box.append(masked(pic.src, neu, 'fresh'));
  return box;
}

export const guess = (k, n) => k < n * .3 ? '露出一小塊了！猜猜看是什麼？' : k < n * .6 ? '越來越清楚了，猜到了嗎？' : k < n - 1 ? '快要看出來了，繼續加油！' : '只差最後一塊！';
