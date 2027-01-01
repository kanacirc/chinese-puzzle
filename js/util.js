// 小工具：建立 DOM、注音排版、洗牌
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter(x => x != null && x !== false));
  return el;
}

export function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const wait = ms => new Promise(r => setTimeout(r, ms));

const TONES = 'ˊˇˋ';
/** 直式注音（同康軒課本）：ˊˇˋ 標在最後一個符號的右上角，輕聲標在最上面 */
export function zhuyin(z) {
  const light = z.includes('˙');
  const tone = [...z].find(c => TONES.includes(c)) || '';
  const body = [...z].filter(c => c !== '˙' && !TONES.includes(c));
  return h('span', { class: 'zy', role: 'img', 'aria-label': z },
    light && h('i', { class: 'zy-light' }, '˙'),
    body.map((c, i) => h('i', {}, c === '一' ? 'ㄧ' : c, tone && i === body.length - 1 && h('span', { class: 'zy-tone' }, tone))));
}

/** 國字＋右側注音。z 是以空白分隔的音節 */
export function rubyWord(w, z, hi = '') {
  const s = (z || '').split(/[\s　]+/).filter(Boolean);
  return h('span', { class: 'word' }, [...w].map((c, i) =>
    h('span', { class: 'rb' + (c === hi ? ' hi' : '') }, h('b', {}, c), s[i] && zhuyin(s[i]))));
}

export function starRow(n, cls = '') {
  return h('span', { class: 'stars ' + cls, role: 'img', 'aria-label': `${n} 顆星` },
    [1, 2, 3].map(i => h('i', { class: i <= n ? 'on' : '' })));
}
