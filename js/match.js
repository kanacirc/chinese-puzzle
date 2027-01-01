// 手寫筆畫比對（純函式，方便單元測試）。座標皆為 2048 格
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function resample(pts, n = 32) {
  const seg = [0];
  for (let i = 1; i < pts.length; i++) seg.push(seg[i - 1] + dist(pts[i - 1], pts[i]));
  const L = seg.at(-1);
  if (!L) return Array.from({ length: n }, () => [...pts[0]]);
  const out = [];
  for (let k = 0, i = 1; k < n; k++) {
    const d = L * k / (n - 1);
    while (i < pts.length - 1 && seg[i] < d) i++;
    const f = (d - seg[i - 1]) / ((seg[i] - seg[i - 1]) || 1);
    out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]);
  }
  return out;
}
const length = p => p.slice(1).reduce((s, q, i) => s + dist(p[i], q), 0);

/** 回傳 {ok, score}；score 越小越像 */
export function compare(user, track) {
  const Lu = length(user), Lt = length(track);
  const a = resample(user), b = resample(track), n = a.length;
  const avg = a.reduce((s, p, i) => s + dist(p, b[i]), 0) / n;
  const d0 = dist(a[0], b[0]), d1 = dist(a[n - 1], b[n - 1]);
  let cos = 0;
  const st = 4;
  for (let i = st; i < n; i++) {
    const u = [a[i][0] - a[i - st][0], a[i][1] - a[i - st][1]], v = [b[i][0] - b[i - st][0], b[i][1] - b[i - st][1]];
    cos += (u[0] * v[0] + u[1] * v[1]) / ((Math.hypot(...u) * Math.hypot(...v)) || 1);
  }
  cos /= n - st;
  const short = Lt < 420; // 點很短，方向與長度放寬
  const ratio = Lu / Lt;
  const ok = avg < 270 && d0 < 400 && d1 < 430 && cos > (short ? 0.35 : 0.6)
    && ratio > (short ? 0.25 : 0.5) && ratio < (short ? 3 : 1.8);
  return { ok, score: avg + d0 * .3 + d1 * .3 + (1 - cos) * 300 };
}

/** 去掉手抖：太靠近的點略過，不然短筆畫的長度會被灌水 */
function calm(pts, d = 34) {
  const o = [pts[0]];
  for (const p of pts) if (dist(p, o.at(-1)) >= d) o.push(p);
  if (o.length < 2 || dist(pts.at(-1), o.at(-1)) > 8) o.push(pts.at(-1));
  return o;
}

/** 判斷使用者這一筆：'ok'｜'reverse'（方向反了）｜'order'（寫成別筆）｜'no' */
export function judge(user, strokes, want) {
  if (user.length < 2 || length(user) < 40) return { r: 'tap' };
  user = calm(user);
  const me = compare(user, strokes[want].t);
  // 相鄰的平行筆畫容易都「夠近」：若明顯更像後面某一筆，就是筆順不對
  let best = -1, bs = Infinity;
  for (let i = want + 1; i < strokes.length; i++) {
    const c = compare(user, strokes[i].t);
    if (c.ok && c.score < bs) { bs = c.score; best = i; }
  }
  const back = compare([...user].reverse(), strokes[want].t);
  if (back.ok && back.score < me.score * 0.6) return { r: 'reverse' };
  if (me.ok && !(best >= 0 && bs < me.score * 0.45 && me.score > 260)) return { r: 'ok' };
  if (best >= 0) return { r: 'order', at: best };
  if (back.ok) return { r: 'reverse' };
  return { r: 'no' };
}

/**
 * 新手練習與筆順大師的星星。wrong 只算筆順或方向錯，「差一點點」不算
 * 沒看提示：錯 5 次以內三顆星，10 次以內兩顆星；看提示 3 次以內且錯 5 次以內兩顆星；其餘一顆星
 */
export function writeStars(wrong, hints) {
  if (!hints) return wrong <= 5 ? 3 : wrong <= 10 ? 2 : 1;
  return hints <= 3 && wrong <= 5 ? 2 : 1;
}
export const wordStars = right => right >= 5 ? 3 : right >= 3 ? 2 : 1;
export const puzzleStars = (inOrder, clean) => inOrder && clean ? 3 : inOrder || clean ? 2 : 1;
