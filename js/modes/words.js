// 造詞高手：5 題 OX
import { h, rubyWord, shuffle, wait } from '../util.js';
import { wordStars } from '../match.js';
import { speak, sfx } from '../speech.js';

/** 正確 2–3 題，其餘是同音異字陷阱與完全錯誤的詞 */
export function makeQuiz(data) {
  const good = shuffle(data.words).map(([w, z]) => ({ w, z, ok: true, say: w }));
  const trap = shuffle(data.traps).map(([w, z, real]) => ({ w, z, ok: false, kind: 'trap', say: real, real }));
  const fake = shuffle(data.fakes).map(w => ({ w, ok: false, kind: 'fake', say: w }));
  const g = good.splice(0, Math.random() < .5 ? 2 : 3);
  const t = trap.splice(0, Math.min(5 - g.length - 1, Math.random() < .5 ? 1 : 2));
  const f = fake.splice(0, 5 - g.length - t.length);
  const q = [...g, ...t, ...f];
  for (const pool of [good, trap, fake]) while (q.length < 5 && pool.length) q.push(pool.pop());
  return shuffle(q);
}

export function mountWords(root, data, { done }) {
  const quiz = makeQuiz(data);
  let i = 0, right = 0, dead = false, lock = true;
  const dots = h('div', { class: 'dots' }, quiz.map(() => h('i')));
  const card = h('div', { class: 'quiz-card' });
  const tip = h('p', { class: 'tip', 'aria-live': 'polite' });
  const btn = (ok, label) => h('button', { class: 'ox ' + (ok ? 'o' : 'x'), 'aria-label': label, onclick: () => answer(ok) },
    h('span', {}, ok ? 'O' : 'X'));
  const O = btn(true, '對'), X = btn(false, '錯');
  const say = h('button', { class: 'btn ghost-btn', onclick: () => speak(quiz[i].say) }, '🔊 再聽一次');
  root.append(h('div', { class: 'quiz' }, dots, card, say, h('div', { class: 'ox-row' }, O, X), tip));

  function ask() {
    const q = quiz[i];
    card.className = 'quiz-card';
    card.replaceChildren(rubyWord(q.w)); // 作答前不標出生字，免得看顏色就知道答案
    tip.textContent = '這個詞寫對了嗎？';
    lock = false; O.disabled = X.disabled = false;
    speak(q.say);
  }
  async function answer(a) {
    if (lock) return;
    lock = true; O.disabled = X.disabled = true;
    const q = quiz[i], hit = a === q.ok;
    if (hit) { right++; sfx.ok(); } else sfx.no();
    dots.children[i].className = hit ? 'yes' : 'nope';
    card.classList.add(hit ? 'yes' : 'nope');
    if (q.ok) { card.replaceChildren(rubyWord(q.w, q.z, data.c)); tip.textContent = hit ? '答對了！' : '這個詞是對的喔'; }
    else if (q.kind === 'trap') {
      card.replaceChildren(h('s', {}, q.w), rubyWord(q.real, q.z, data.c));
      tip.textContent = hit ? '好眼力！這是同音字' : '小心同音字，要這樣寫才對';
    } else { card.replaceChildren(h('s', {}, q.w)); tip.textContent = hit ? '答對了！沒有這個詞' : '沒有這個詞喔'; }
    await wait(hit ? 1500 : 2600);
    if (dead) return;
    if (++i < quiz.length) ask(); else done(wordStars(right), { right });
  }
  ask();
  return () => { dead = true; };
}
