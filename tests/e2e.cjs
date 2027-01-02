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
    await c.addInitScript(() => { window.__spoken = []; localStorage['chinese-puzzle.v1'] ||= '{"book":"k115-2a"}'; });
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
      assert.equal(await p.locator('.sem:not([disabled])').count(), 12);
      assert.ok(await p.locator('.btn.big').isDisabled());
      await p.click('.lesson >> nth=0'); await p.click('.lesson >> nth=3'); await p.waitForTimeout(300); await p.shot('home');
      await p.click('.btn.big'); await p.waitForSelector('.cell'); assert.equal(await p.locator('.cell').count(), 36);
      await p.waitForTimeout(300); await p.shot('chars');
      await p.goto(url + '#/home'); await p.click('.check');
      assert.match(await p.textContent('.sum'), /39 個/); // 18+2 + 18+2，「聲」重複只算一次
    },
    async 換別的冊別() {
      const p = await open(), all = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/books.json'))).books;
      await p.goto(url); await p.waitForSelector('.lesson');
      for (const b of all) {
        const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', b.file)));
        await p.click(`.grade >> nth=${b.grade - 1} >> .sem >> nth=${b.sem - 1}`);
        await p.waitForFunction(t => document.querySelector('.tab.lime')?.textContent?.includes(t), `第${b.vol}冊（${b.year} 學年度）`);
        assert.equal(await p.locator('.lesson').count(), d.lessons.length, b.id);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), b.id + ' 橫向溢出');
      }
      await p.shot('home-6b'); await p.goto(url + '?again'); await p.waitForSelector('.lesson');
      assert.match(await p.textContent('.tab.lime'), /第12冊/); // 記得上次選的
      await p.click('.lesson >> nth=0'); await p.click('.lesson >> nth=1'); await p.click('.btn.big'); await p.waitForSelector('.cell');
      await p.click('.mode.trace'); await p.waitForSelector('.play'); assert.equal(await p.locator('.mys-btn').count(), 0);
      await p.goto(url + '#/album'); await p.waitForSelector('.album-tip'); assert.match(await p.textContent('.album-tip'), /還沒有神祕圖案/); assert.equal(await p.locator('.pic').count(), 0);
      await p.goto(url + '#/stickers'); await p.waitForSelector('.slot'); assert.equal(await p.locator('.slot').count(), 9 * 4);
      // 筆畫按鈕：只有「凸」那一冊多一個少見的筆畫
      await p.goto(url + '#/home/k114-5b'); await p.waitForFunction(() => document.querySelector('.tab.lime')?.textContent?.includes('第10冊')); await start(p, 'blank', '凸');
      assert.equal(await p.locator('.keys button').count(), 29);
      for (const n of ['豎', '橫', '豎', '橫折橫折', '橫']) await p.click(`.keys button[aria-label="${n}"]`);
      assert.equal(await stars(p), 3);
      // 沒有官方錄音的字，改念一個詞
      await p.goto(url + '#/home/k115-1a'); await p.waitForFunction(() => document.querySelector('.tab.lime')?.textContent?.includes('第1冊'));
      await p.evaluate(() => { __spoken.length = 0; }); await p.goto(url + '#/learn/' + encodeURIComponent('我')); await p.waitForFunction(() => __spoken.length >= 1); await p.waitForTimeout(600);
      assert.deepEqual(await p.evaluate(() => __spoken.filter((x, i, a) => x !== a[i - 1])), ['我們']); await p.shot('learn-1a');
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
    async 單字播錄音詞才用語音合成() {
      const p = await open(); await p.goto(url + '#/learn/' + encodeURIComponent('發')); await p.waitForSelector('.big-zy');
      await p.waitForFunction(() => __spoken.length >= 2); assert.deepEqual(await p.evaluate(() => __spoken), ['發', '發現']); // 平板會把單獨的「發」念成「髮」
      // 在頁面裡連按，間隔才準（從外面按，機器忙的時候第二下會太晚）
      await p.evaluate(async () => { __spoken.length = 0; const b = document.querySelector('.big-zy'); b.click(); await new Promise(r => setTimeout(r, 40)); b.click(); }); await p.waitForTimeout(1800);
      assert.deepEqual(await p.evaluate(() => __spoken), ['發', '發', '發現']); // 連按不會重疊
      await start(p, 'blank', '發'); await p.waitForTimeout(900); await p.evaluate(() => { __spoken.length = 0; }); await p.click('.ask .icon-btn');
      await p.waitForFunction(() => __spoken.length >= 2); assert.deepEqual(await p.evaluate(() => __spoken), ['發', '發現']);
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
    async 提示與計分() {
      const c = '只', S = book.chars[c].strokes, shift = (t, d) => t.map(([x, y]) => [x + d, y]);
      const finish = async p => { for (const s of S) await draw(p, s.t); return stars(p); };
      await Promise.all([
        async () => { // 差一點點不算錯，也不會自動提示
          const p = await open(); await start(p, 'trace', c);
          for (let k = 0; k < 4; k++) { await draw(p, shift(S[0].t, 750)); assert.match(await p.textContent('.tip'), /差一點點/); }
          assert.equal(await p.locator('.peek, .blink').count(), 0); assert.equal(await finish(p), 3);
        },
        async () => { // 新手練習筆順錯 2 次：不閃提示，還是三顆星
          const p = await open(); await start(p, 'trace', c);
          await draw(p, S[2].t); assert.match(await p.textContent('.tip'), /第 3 筆/); assert.equal(await p.locator('.blink').count(), 0);
          await draw(p, S[0].t, true); assert.match(await p.textContent('.tip'), /方向反了/);
          assert.equal(await finish(p), 3); assert.match(await p.textContent('.result'), /錯 2 次/);
        },
        async () => { // 錯 6 次：兩顆星
          const p = await open(); await start(p, 'trace', c);
          for (let k = 0; k < 6; k++) await draw(p, S[2].t);
          assert.equal(await finish(p), 2); assert.match(await p.textContent('.result'), /錯 6 次/);
        },
        async () => { // 空白模式筆順錯：閃一下正確的筆畫，不算看提示
          const p = await open(); await start(p, 'blank', c); assert.equal(await p.locator('.ghost .g').count(), 0);
          await draw(p, S[2].t); await p.waitForSelector('.blink', { state: 'attached' }); await p.waitForTimeout(220); await p.shot('blank-blink');
          await p.waitForSelector('.blink', { state: 'detached' }); assert.equal(await finish(p), 3);
          assert.doesNotMatch(await p.textContent('.result'), /提示/);
        },
        async () => { // 自己按提示
          const p = await open(); await start(p, 'blank', c); await p.click('.hint-btn'); await p.waitForSelector('.peek', { state: 'attached' });
          assert.equal(await finish(p), 2); assert.match(await p.textContent('.result'), /看了 1 次提示/);
        },
      ].map(f => f()));
    },
    async 筆順大師點選筆畫() {
      const key = (p, n) => p.click(`.keys button[aria-label="${n}"]`);
      await Promise.all([
        async () => { // 全部用點的，點很快也可以
          const p = await open(); await start(p, 'blank', '籃'); assert.equal(await p.locator('.keys button').count(), 28);
          const S = book.chars['籃'].strokes; for (const [i, s] of S.entries()) { await key(p, s.n); if (i === 9) { await p.waitForTimeout(500); await p.shot('keys'); } }
          assert.equal(await stars(p), 3); assert.equal(await p.locator('.write g .ink').count(), S.length);
        },
        async () => { // 手寫和點選混著用；點錯會算錯並閃一下正確的筆畫
          const p = await open(); await start(p, 'blank', '只'); const S = book.chars['只'].strokes;
          await key(p, '橫折鉤'); assert.match(await p.textContent('.tip'), /第 1 筆不是「橫折鉤」/); await p.waitForSelector('.blink', { state: 'attached' });
          await draw(p, S[0].t); await key(p, S[1].n); await draw(p, S[2].t); await key(p, S[3].n);
          await key(p, '點'); assert.match(await p.textContent('.tip'), /這一筆叫「長頓點」/); // 長得像的算對，順便教正確名稱
          assert.equal(await stars(p), 3); assert.match(await p.textContent('.result'), /寫錯 1 次/);
        },
        async () => { const p = await open(); await start(p, 'trace', '只'); assert.equal(await p.locator('.keys').count(), 0); },
      ].map(f => f()));
    },
    async 寫很快也跟得上() {
      const p = await open(); await start(p, 'trace', '胖'); const S = book.chars['胖'].strokes, m = await at(p, 'svg.write');
      for (const s of S) { // 每筆只有轉折點，中間沒有停頓
        const t = s.t.map(m); await p.mouse.move(...t[0]); await p.mouse.down(); for (const q of t.slice(1)) await p.mouse.move(...q); await p.mouse.up();
      }
      assert.equal(await stars(p), 3); assert.equal(await p.locator('canvas.pen').count(), 0);
      await start(p, 'trace', '力'); const t = book.chars['力'].strokes[1].t.map(await at(p, 'svg.write'));
      await p.mouse.move(...t[0]); await p.mouse.down(); for (const q of t.slice(1)) await p.mouse.move(...q);
      const px = await p.evaluate(([x, y]) => { const c = document.querySelector('canvas.pen'), r = c.getBoundingClientRect(), k = c.width / r.width; return c.getContext('2d').getImageData((x - r.left) * k, (y - r.top) * k, 1, 1).data[3]; }, t.at(-1));
      assert.ok(px > 0, '線要畫到手指的位置');
    },
    async 神祕圖案與收集冊() {
      const p = await open(); await p.goto(url); await p.waitForSelector('.lesson'); const all = [...book.lessons[0].chars + book.lessons[1].chars];
      // 已經練了 35 個字、只剩「力」；進度用舊紀錄的星星接續
      await p.evaluate(([all]) => { const stars = {}; all.filter(c => c !== '力').slice(0, 32).forEach(c => { stars['k115-2a/' + c] = { trace: 2 }; });
        localStorage.setItem('chinese-puzzle.v1', JSON.stringify({ stars, picked: { 'k115-2a': [1, 2] } })); }, [all]);
      await p.reload(); await p.goto(url + '#/play/trace'); await p.waitForSelector('.mys-btn'); await p.waitForTimeout(300); await p.shot('mystery-play');
      assert.match(await p.getAttribute('.mys-btn', 'aria-label'), /32 個字，共 36/); assert.equal(await p.locator('.trip').count(), 0);
      await p.click('.mys-btn'); assert.match(await p.textContent('.result'), /再練 1 個字/); await p.waitForTimeout(300); await p.shot('mystery-peek'); await p.click('text=繼續練習');
      const todo = new Set();
      for (let k = 0; k < 4; k++) { // 沒練過的字會先出現
        const c = await p.evaluate(() => document.querySelector('.ask .rb b').textContent); assert.equal(await p.locator('.ask .stars .on').count(), 0); todo.add(c);
        for (const s of book.chars[c].strokes) await draw(p, s.t);
        await p.waitForSelector('.result');
        if (k === 0) { await p.waitForSelector('.cheer'); assert.doesNotMatch(await p.textContent('.cheer'), /謎底揭曉：/); await p.waitForTimeout(1700); await p.shot('mystery-more'); }
        if (k === 3) { await p.waitForSelector('.cheer.over'); assert.match(await p.textContent('.cheer'), /謎底揭曉：/); await p.waitForTimeout(900); await p.shot('mystery-over'); }
        await p.click('text=下一個字'); await p.waitForSelector('.result', { state: 'detached' });
      }
      assert.equal(todo.size, 4);
      assert.match(await p.getAttribute('.mys-btn', 'aria-label'), /練了 0 個字/); // 換下一張
      await p.goto(url + '#/album'); await p.waitForSelector('.pics'); assert.equal(await p.locator('.pic.got').count(), 1); assert.equal(await p.locator('.pic').count(), 12);
      await p.click('.pic.got'); assert.match(await p.textContent('.result'), /第[12]課/); await p.click('text=關閉');
      await p.evaluate(() => { const k = 'chinese-puzzle.v1', s = JSON.parse(localStorage[k]); for (let n = 1; n <= 8; n++) s.pics['k115-2a/' + n] = '2027-01-02'; localStorage[k] = JSON.stringify(s); });
      await p.reload(); await p.waitForSelector('.pic.got'); await p.waitForTimeout(500); await p.shot('album-pics');
      const q = await open(); await start(q, 'trace', '力'); assert.equal(await q.locator('.mys-btn').count(), 0); // 單字練習不顯示
      await q.goto(url); await q.click('.lesson >> nth=0'); await q.goto(url + '#/play/trace'); await q.waitForSelector('.play'); assert.equal(await q.locator('.mys-btn').count(), 0); // 只選一課也不顯示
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
      const cases = [['順序對、一次對', [1, 2, 3, 4, 5, 6], 0, 3], ['同名筆畫互換', [], 'swap', 3], ['差一點點不算放錯', [1, 2, 3, 4, 5, 6], 'near', 3], ['順序錯', [6, 2, 1, 3, 4, 5], 0, 2], ['放錯一次', [1, 2, 3, 4, 5, 6], 1, 2], ['都錯', [6, 2, 1, 3, 4, 5], 1, 1]];
      await Promise.all(cases.map(async ([name, order, slip, want]) => {
        const p = await open(); await start(p, 'puzzle', c); await p.waitForTimeout(200); if (want === 3) await p.shot('puzzle');
        const m = await at(p, 'svg.puzzle');
        const drag = async (i, to) => {
          const b = await p.locator(`.piece[data-i="${i}"]`).boundingBox();
          await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(...m(to), { steps: 6 });
          if (want === 3 && !slip && i === 3) await p.shot('puzzle-drag');
          const f = await p.locator('.fly path').boundingBox(), [tx, ty] = m(to); // 拼片要跟著手指
          assert.ok(Math.abs(f.x + f.width / 2 - tx) < 6 && Math.abs(f.y + f.height / 2 - ty) < 6, `拼片偏離手指 ${f.x + f.width / 2 - tx}, ${f.y + f.height / 2 - ty}`);
          await p.mouse.up();
        };
        if (slip && slip !== 'swap') { const q = mid(S[1]); await drag(1, slip === 'near' ? [q[0], q[1] + 390] : [q[0] + 500, q[1] + 700]); await p.waitForTimeout(400); assert.equal(await p.locator('.piece').count(), 6); }
        if (slip === 'swap') { // 每次都拿同名筆畫裡最後面的那片，放到現在該放的位置
          for (let j = 1; j < S.length; j++) {
            const ids = await p.locator('.piece').evaluateAll(a => a.map(x => +x.dataset.i)), same = ids.filter(i => S[i].n === S[j].n);
            await drag(Math.max(...same), mid(S[j]));
          }
        } else for (const i of order) { const q = mid(S[i]); await drag(i, [q[0] + 130, q[1] - 130]); }
        assert.equal(await stars(p), want, name);
      }));
    },
    async 整課三星得到貼紙() {
      const p = await open(); await p.goto(url); await p.waitForSelector('.lesson'); const L = book.lessons[0].chars, last = '只';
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
    async 清除紀錄() {
      const c = await br.newContext({ viewport: { width: 768, height: 1024 } }), p = await c.newPage(), q = await c.newPage(); [p, q].forEach(x => x.setDefaultTimeout(8000));
      const KEY = 'chinese-puzzle.v1', left = () => p.evaluate(k => { const s = JSON.parse(localStorage[k]); return [s.stars, s.stickers, s.pics, s.quests].map(x => Object.keys(x).length).join(); }, KEY);
      await p.goto(url); await p.waitForSelector('.lesson');
      await p.evaluate(k => localStorage.setItem(k, JSON.stringify({ stars: { 'k115-2a/年': { trace: 3 } }, stickers: { 'k115-2a/1/trace': '2027-01-01' }, pics: { 'k115-2a/1': '2027-01-01' }, quests: { x: { done: [] } }, picked: { 'k115-2a': [1, 2] }, rate: 0.7 })), KEY);
      await p.reload(); await p.waitForSelector('.l-st .got'); await q.goto(url); await q.waitForSelector('.l-st .got'); // 另一個分頁也開著
      p.on('dialog', d => d.accept()); await p.click('.about summary'); await p.click('text=清除所有星星、貼紙和圖案');
      await p.waitForSelector('.l-st .got', { state: 'detached' }); assert.equal(await left(), '0,0,0,0'); assert.match(await p.textContent('#bar'), /收集冊 0/);
      await q.waitForSelector('.l-st .got', { state: 'detached' }); // 另一頁也會跟著更新
      await q.click('.lesson >> nth=3'); await p.waitForTimeout(150); assert.equal(await left(), '0,0,0,0'); // 在另一頁操作，舊紀錄不能跑回來
      await p.goto(url + '#/stickers'); await p.reload(); await p.waitForSelector('.album'); assert.equal(await p.locator('.sticker:not(.empty)').count(), 0);
      assert.equal(await p.evaluate(k => JSON.parse(localStorage[k]).rate, KEY), 0.7); // 設定留著
    },
    async 直式平板與手機() {
      for (const [n, width, height] of [['wide', 1024, 768], ['tablet', 768, 1024], ['phone', 390, 844]]) {
        const p = await open({ viewport: { width, height }, isMobile: true });
        await p.goto(url); await p.waitForSelector('.lesson'); await p.evaluate(() => localStorage.setItem('chinese-puzzle.v1', JSON.stringify({ picked: { 'k115-2a': [4, 5] } }))); await p.reload();
        for (const [k, h] of [['home', '#/home'], ['learn', '#/learn/籃'], ['trace', '#/play/trace/籃'], ['puzzle', '#/play/puzzle/籃'], ['words', '#/play/words/蝴'], ['stickers', '#/stickers'], ['chars', '#/chars'], ['mystery', '#/play/blank'], ['album', '#/album']]) {
          await p.goto(url + encodeURI(h)); await p.waitForTimeout(450); await p.shot(`${n}-${k}`);
          if (k === 'puzzle') { // 拼片和格子要同時在畫面裡，不然沒辦法拖
            const last = await p.locator('.piece').last().boundingBox(); assert.ok(last.y + last.height <= height, `${n} 拼片超出畫面 ${last.y + last.height}`);
          }
          if (k === 'chars') { // 調號在最後一個符號右上角，而且不能被格子切掉
            const r = await p.evaluate(() => [...document.querySelectorAll('.cell')].map(c => { const t = c.querySelector('.zy-tone'); if (!t) return 0; const a = t.getBoundingClientRect(), l = t.parentNode.getBoundingClientRect(); return a.right > c.getBoundingClientRect().right + 1 || a.top > l.top || a.left < l.left + l.width / 2 ? 1 : 0; }).reduce((x, y) => x + y, 0));
            assert.equal(r, 0, `${n} 調號位置不對 ${r} 個`);
          }
          if (k === 'mystery') { // 看提示要離筆畫按鈕遠一點，避免誤按
            const a = await p.locator('.hint-btn').boundingBox(), b = await p.locator('.keys').boundingBox();
            assert.ok(b.y - a.y - a.height >= 55, `${n} 提示和筆畫按鈕只隔 ${b.y - a.y - a.height}`);
          }
          if (k === 'mystery' && n !== 'phone') { // 筆畫按鈕要和格子同時看得到
            const b = await p.locator('.keys button').last().boundingBox(); assert.ok(b.y + b.height <= height, `${n} 筆畫按鈕超出畫面 ${b.y + b.height}`);
          }
          if (k === 'mystery') { // 圖案不能蓋到寫字的格子
            const m = await p.locator('.mys-btn').boundingBox(), g = await p.locator('svg.write').boundingBox();
            assert.ok(m.y + m.height <= g.y + 1 || m.x >= g.x + g.width, `${n} 圖案蓋到格子`);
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
