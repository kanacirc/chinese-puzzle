// 端對端測試：node tests/e2e.cjs [截圖資料夾]（需要 playwright）
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2];
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.pdf': 'application/pdf' };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : b); });
});
const book = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/k115-2a.json')));

(async () => {
  await new Promise(r => srv.listen(0, r));
  const url = `http://localhost:${srv.address().port}/`;
  const br = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  async function open(opt = {}) {
    const c = await br.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, ...opt });
    await c.addInitScript(() => { window.__spoken = []; });
    const p = await c.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
    p.on('response', r => r.status() >= 400 && !/favicon/.test(r.url()) && errs.push(r.status() + ' ' + r.url()));
    p.shot = n => OUT && p.screenshot({ path: path.join(OUT, n + '.png') });
    return p;
  }
  const at = async (p, sel) => { const b = await p.locator(sel).boundingBox(); return ([x, y]) => [b.x + x / 2048 * b.width, b.y + y / 2048 * b.height]; };
  async function draw(p, t, rev) {
    const m = await at(p, 'svg.write'), pts = (rev ? [...t].reverse() : t).map(m);
    await p.mouse.move(...pts[0]); await p.mouse.down();
    for (const q of pts.slice(1)) await p.mouse.move(...q, { steps: 5 });
    await p.mouse.up();
  }
  const stars = async p => { await p.waitForSelector('.result .stars'); return p.locator('.result > .stars .on').count(); };
  const start = (p, mode, c) => p.goto(`${url}#/play/${mode}/${encodeURIComponent(c)}`).then(() => p.waitForSelector('.play'));

  const flows = {
    async 選範圍與總覽() {
      const p = await open(); await p.goto(url); await p.waitForSelector('.lesson');
      assert.equal(await p.locator('.lesson').count(), 12);
      assert.equal(await p.locator('.sem:not([disabled])').count(), 1);
      assert.ok(await p.locator('.btn.big').isDisabled());
      await p.click('.lesson >> nth=0'); await p.click('.lesson >> nth=3'); await p.waitForTimeout(300); await p.shot('home');
      await p.click('.btn.big'); await p.waitForSelector('.cell'); assert.equal(await p.locator('.cell').count(), 36);
      await p.waitForTimeout(300); await p.shot('chars');
      await p.goto(url + '#/home'); await p.click('.check');
      assert.match(await p.textContent('.sum'), /39 個/); // 18+2 + 18+2，「聲」重複只算一次
    },
    async 教學頁筆順與筆畫名稱() {
      const p = await open(); await p.goto(url + '#/learn/' + encodeURIComponent('力')); await p.waitForSelector('.chips');
      assert.equal(await p.locator('.chip').count(), 2);
      await p.waitForTimeout(1200);
      await p.evaluate(() => { __spoken.length = 0; }); await p.click('text=▶ 看筆順');
      await p.waitForSelector('text=■ 停止'); await p.waitForSelector('text=▶ 看筆順', { timeout: 15000 });
      assert.deepEqual(await p.evaluate(() => __spoken), book.chars['力'].strokes.map(s => s.n));
      await p.goto(url + '#/learn/' + encodeURIComponent('望')); await p.waitForTimeout(300); await p.click('text=▶ 看筆順'); await p.waitForTimeout(3200); await p.shot('learn');
    },
    async 新手練習全對三顆星() {
      const p = await open(); await start(p, 'trace', '位'); await p.evaluate(() => { __spoken.length = 0; });
      const S = book.chars['位'].strokes;
      for (const [i, s] of S.entries()) {
        await draw(p, s.t); await p.waitForFunction(n => document.querySelectorAll('.write .ink').length === n, i + 1);
        if (i === 3) await p.shot('trace');
      }
      assert.equal(await stars(p), 3); await p.waitForTimeout(700); await p.shot('result');
      assert.deepEqual((await p.evaluate(() => __spoken)).slice(0, S.length), S.map(s => s.n));
    },
    async 筆順大師寫錯會提示() {
      const p = await open(); await start(p, 'blank', '只'); const S = book.chars['只'].strokes;
      assert.equal(await p.locator('.ghost .g').count(), 0); await p.shot('blank');
      await draw(p, S[2].t); assert.match(await p.textContent('.tip'), /第 3 筆/);
      await draw(p, S[0].t, true); assert.match(await p.textContent('.tip'), /方向反了/);
      assert.equal(await p.locator('.peek').count(), 0);
      await draw(p, S[0].t, true); await p.waitForSelector('.peek', { state: 'attached' });
      for (const s of S) await draw(p, s.t);
      assert.equal(await stars(p), 2);
    },
    async 造詞高手() {
      await Promise.all([[0, 3], [2, 2], [3, 1]].map(async ([wrong, want]) => {
        const p = await open(); await start(p, 'words', '聰'); const good = new Set(book.chars['聰'].words.map(w => w[0]));
        if (!wrong) { await p.shot('words'); assert.equal(await p.locator('.ask b, .quiz-card .hi').count(), 0); } // 作答前不能洩題
        for (let i = 0; i < 5; i++) {
          await p.waitForFunction(n => document.querySelectorAll('.dots .yes,.dots .nope').length === n && !document.querySelector('.ox').disabled, i);
          const w = (await p.textContent('.quiz-card')).trim(), ok = good.has(w);
          await p.click((i < wrong ? !ok : ok) ? '.ox.o' : '.ox.x');
          if (i === 0 && wrong === 2) await p.shot('words-wrong');
        }
        assert.equal(await stars(p), want);
      }));
    },
    async 拼字遊戲計分() {
      const c = '坐', S = book.chars[c].strokes, mid = s => [(s.b[0] + s.b[2]) / 2, (s.b[1] + s.b[3]) / 2];
      const cases = [['順序對、一次對', [1, 2, 3, 4, 5, 6], 0, 3], ['順序錯', [6, 2, 1, 3, 4, 5], 0, 2], ['放錯一次', [1, 2, 3, 4, 5, 6], 1, 2], ['都錯', [6, 2, 1, 3, 4, 5], 1, 1]];
      await Promise.all(cases.map(async ([name, order, slip, want]) => {
        const p = await open(); await start(p, 'puzzle', c); await p.waitForTimeout(200); if (want === 3) await p.shot('puzzle');
        const m = await at(p, 'svg.puzzle');
        const drag = async (i, to) => {
          const b = await p.locator(`.piece[data-i="${i}"]`).boundingBox();
          await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(...m(to), { steps: 6 });
          if (want === 3 && i === 3) await p.shot('puzzle-drag');
          await p.mouse.up();
        };
        if (slip) { const q = mid(S[1]); await drag(1, [q[0] + 500, q[1] + 700]); await p.waitForTimeout(400); assert.equal(await p.locator('.piece').count(), 6); }
        for (const i of order) { const q = mid(S[i]); await drag(i, [q[0] + 50, q[1] - 50]); }
        assert.equal(await stars(p), want, name);
      }));
    },
    async 整課三星得到貼紙() {
      const p = await open(); await p.goto(url); const L = book.lessons[0].chars, last = '只';
      await p.evaluate(([L, last]) => {
        const stars = {}; for (const c of L) if (c !== last) stars['k115-2a/' + c] = { trace: 3 };
        localStorage.setItem('chinese-puzzle.v1', JSON.stringify({ stars, stickers: { 'k115-2a/2/words': '2026-09-10', 'k115-2a/4/puzzle': '2026-09-12' } }));
      }, [L, last]);
      await p.reload(); await start(p, 'trace', last);
      for (const s of book.chars[last].strokes) await draw(p, s.t);
      await p.waitForSelector('.prize'); await p.waitForTimeout(700); await p.shot('prize');
      await p.goto(url + '#/stickers'); await p.waitForSelector('.album'); assert.equal(await p.locator('.sticker:not(.empty)').count(), 3);
      await p.waitForTimeout(300); await p.shot('album');
      await p.reload(); await p.waitForSelector('.album'); assert.equal(await p.locator('.sticker:not(.empty)').count(), 3);
    },
    async 直式平板與手機() {
      for (const [n, width, height] of [['wide', 1024, 768], ['tablet', 768, 1024], ['phone', 390, 844]]) {
        const p = await open({ viewport: { width, height }, isMobile: true });
        for (const [k, h] of [['home', '#/home'], ['learn', '#/learn/籃'], ['trace', '#/play/trace/籃'], ['puzzle', '#/play/puzzle/籃'], ['words', '#/play/words/蝴'], ['stickers', '#/stickers']]) {
          await p.goto(url + encodeURI(h)); await p.waitForTimeout(450); await p.shot(`${n}-${k}`);
          if (k === 'puzzle') { // 拼片和格子要同時在畫面裡，不然沒辦法拖
            const last = await p.locator('.piece').last().boundingBox(); assert.ok(last.y + last.height <= height, `${n} 拼片超出畫面 ${last.y + last.height}`);
          }
          const w = await p.evaluate(() => document.documentElement.scrollWidth); assert.ok(w <= width, `${n} ${k} 橫向溢出 ${w}`);
        }
      }
    },
  };
  let bad = 0;
  await Promise.all(Object.entries(flows).map(async ([n, f]) => {
    try { await f(); console.log('通過', n); } catch (e) { bad++; console.log('失敗', n, '\n   ', e.message.split('\n').slice(0, 6).join('\n    ')); }
  }));
  if (errs.length) { bad++; console.log('頁面錯誤', [...new Set(errs)].slice(0, 8)); }
  await br.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
