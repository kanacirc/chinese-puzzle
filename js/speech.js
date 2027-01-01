// 聲音：單字與筆畫名稱播教育部的真人錄音；造詞用裝置內建的繁中語音（Web Speech API）；音效用 WebAudio
import { setting } from './store.js';
const syn = window.speechSynthesis;
let voice = null, token = 0, ac;
function audio() {
  if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); }
  return ac;
}

function pick() {
  const vs = syn?.getVoices() || [];
  const tw = vs.filter(v => /zh[-_]TW|cmn.*TW|zh[-_]Hant/i.test(v.lang));
  voice = tw.find(v => /premium|enhanced|natural|online/i.test(v.name)) || tw.find(v => /mei-?jia|美佳|google/i.test(v.name)) || tw[0]
    || vs.find(v => /^(zh|cmn)/i.test(v.lang) && !/HK|yue/i.test(v.lang)) || null;
}
if (syn) { pick(); syn.addEventListener?.('voiceschanged', pick); }

export const hasVoice = () => !!voice;

/** 念出文字；念完（或逾時、被打斷）才 resolve */
export function speak(text, { rate = setting('rate'), quiet = false } = {}) {
  const my = ++token;
  stopClips();
  if (!quiet) window.__spoken?.push(text); // 測試用
  if (!syn || !setting('sound') || !text) return Promise.resolve();
  return new Promise(res => {
    const done = () => { clearTimeout(t); res(); };
    const t = setTimeout(done, 1500 + text.length * 450);
    const go = () => {
      if (my !== token) return done();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-TW'; u.rate = rate;
      if (voice) u.voice = voice;
      u.onend = u.onerror = done;
      syn.speak(u);
    };
    if (syn.speaking || syn.pending) { syn.cancel(); setTimeout(go, 60); } else go(); // cancel 後立刻 speak 在部分瀏覽器會被吃掉
  });
}

// ---------- 真人錄音 ----------
let strokeAudio = {}, playing = [];
const bufs = {};
const clip = id => bufs[id] ||= fetch(`data/audio/${id}.mp3`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
  .then(b => new Promise((ok, no) => audio().decodeAudioData(b, ok, no))).catch(e => { delete bufs[id]; throw e; });
export function setStrokeAudio(map) { strokeAudio = map; }

/** 依序播放幾段錄音；播完才 resolve。失敗時退回語音合成 */
async function play(ids, fallback) {
  const my = ++token;
  syn?.cancel(); stopClips();
  window.__spoken?.push(fallback);
  if (!setting('sound')) return;
  try {
    if (!ids.every(Boolean) || !audio()) throw new Error('no clip');
    const list = await Promise.all(ids.map(clip));
    if (my !== token) return;
    if (ac.state !== 'running') await Promise.race([ac.resume(), new Promise((_, no) => setTimeout(no, 400, new Error('suspended')))]);
    if (my !== token) return;
    let t = ac.currentTime + 0.03;
    for (const b of list) {
      const n = ac.createBufferSource(); n.buffer = b; n.connect(ac.destination); n.start(t);
      playing.push(n); t += b.duration * 0.9; // 稍微接緊一點，聽起來像一個詞
    }
    await new Promise(r => setTimeout(r, (t - ac.currentTime) * 1000 + 60));
  } catch { if (my === token) { token--; return speak(fallback, { quiet: true }); } }
}
function stopClips() { playing.forEach(n => { try { n.stop(); } catch { /* 已經播完 */ } }); playing = []; }
export const sayStroke = n => play([...n].map(c => strokeAudio[c]), n);
export const sayChar = d => play([d.a], d.c);
export const hush = () => { token++; syn?.cancel(); stopClips(); };

// iOS 需要在使用者手勢裡先啟動一次語音與音效
export function unlock() {
  audio()?.resume?.();
  if (syn && !unlock.done) { unlock.done = true; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; syn.speak(u); }
}
function tone(f, at, dur, type = 'sine', vol = 0.12) {
  if (!ac || !setting('sound')) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
}
export const sfx = {
  ok: () => { tone(880, 0, .12); tone(1320, .08, .18); },
  no: () => tone(190, 0, .22, 'triangle', .16),
  snap: () => tone(620, 0, .07, 'square', .05),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .1, .3)),
};
