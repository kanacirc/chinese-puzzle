#!/usr/bin/env python3
"""把原始資料組成遊戲用的 data/*.json 與 data/audio/*.mp3。

python3 tools/fetch_strokes.py <筆順資料夾>
python3 tools/build_data.py --strokes <筆順資料夾> \
    --dict dict_concised_*.xlsx --wav dict_concised_music_word_*.zip --revised <@leonsilicon/moedict-data>/dict-revised.json

--revised 只用來排除「其實存在」的假詞，不會寫進輸出。每冊的課文、生字、多音字讀音放在 tools/books/k*.json；
筆畫名稱的人工校正在 tools/stroke_overrides.json，造詞規則在 tools/word_rules.json，都是各冊共用。
"""
import argparse, collections, concurrent.futures, glob, io, json, os, random, re, subprocess, wave, zipfile, array
import openpyxl
from stroke_names import names, flat

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STROKE_SYL = {'橫':'ㄏㄥˊ','豎':'ㄕㄨˋ','點':'ㄉㄧㄢˇ','撇':'ㄆㄧㄝˇ','挑':'ㄊㄧㄠˇ','捺':'ㄋㄚˋ','折':'ㄓㄜˊ','鉤':'ㄍㄡ','斜':'ㄒㄧㄝˊ','臥':'ㄨㄛˋ','彎':'ㄨㄢ','曲':'ㄑㄩ','長':'ㄔㄤˊ','頓':'ㄉㄨㄣˋ'}
BOUND = '葡蘿玻琵蜻蚯蜘蝙駱檸鸚螞蝴蟋膀愉綻咪絡蟑'
# 康軒「認識筆畫名稱」表的 28 種筆畫與例字（字＋第幾筆），順序同表；用來畫筆畫按鈕
STROKE_EX = '''橫 二1,豎 十2,點 六1,撇 八1,挑 泡3,捺 人2,橫折 五3,豎折 七2,橫撇 又1,橫鉤 你4,豎鉤 小1,豎挑 比2,斜鉤 我5,臥鉤 心2,彎鉤 手4,橫折鉤 高7,
橫曲鉤 九2,豎曲鉤 起10,橫斜鉤 虱1,豎撇 青5,撇橫 牙2,撇挑 去4,撇頓點 好1,長頓點 不4,橫折橫 朵2,豎橫折 吳4,豎橫折鉤 弟5,橫撇橫折鉤 奶5'''
RARE = '橫折橫折 凸4'   # 表上沒有的筆畫，只在用得到的那一冊出現
HAN = re.compile(r'^[\u4e00-\u9fff]+$')

def load_dict(path):
    ws = openpyxl.load_workbook(path, read_only=True).worksheets[0]
    rows = ws.iter_rows(values_only=True); head = next(rows)
    assert head[0] == '字詞名' and head[6] == '注音一式', head
    words, chars, corpus = {}, collections.defaultdict(list), []
    for r in rows:
        w = str(r[0]).strip(); z = re.sub(r'[\s\u3000]+', ' ', str(r[6] or '')).strip()
        z = z.replace('（', '(').split('(')[0].strip().replace('一', 'ㄧ')
        corpus.append(re.sub(r'_x000D_|\s', '', str(r[13] or '')))
        if len(w) == 1:
            kind = str(r[7] or '').strip()
            chars[w].append({'kind': kind, 'z': z, 'id': re.sub(r'\D', '', str(r[1])), 'r': str(r[2]).strip(), 'n': int(r[3]), 'ord': int(r[5] or 0),
                             'eg': [e for m in re.findall(r'\[例\]([^\n\[]*)', str(r[13] or '')) for e in re.split(r'[、。，\s]+', m) if 2 <= len(e) <= 3 and HAN.match(e) and w in e]})
        elif HAN.match(w) and len(z.split()) == len(w): words.setdefault(w, z)
    for c, v in chars.items():   # 又音、語音、讀音不列；整個字只有這幾種時（角、滑、弄…）以語音優先
        plain = [x for x in v if not x['kind']]
        chars[c] = sorted(plain or v, key=lambda x: (x['kind'] != '語音' if not plain else 0, x['ord']))
    return words, chars, '\n'.join(corpus)

def stroke_data(d, ch, fix, radical):
    out = []
    f = lambda v: str(round(v))
    src = []
    for st in json.load(open(f'{d}/{ord(ch):x}.json'))['strokes']:   # 原始檔偶有重複的筆畫（例如「年」的最後一豎）
        if src and all(abs(src[-1]['track'][k][a] - st['track'][k][a]) < 30 for k in (0, -1) for a in 'xy'): continue
        src.append(st)
    auto = names(src, radical)
    for i, st in enumerate(src):
        p = ''.join(o['type'] + ' '.join(f(o[k]['x']) + ' ' + f(o[k]['y']) for k in ('control', 'control1', 'control2', 'end') if k in o) for o in st['outline'])
        P = flat(st['outline']); xs, ys = zip(*P)
        out.append({'n': fix.get(str(i + 1)) or auto[i], 'd': p + 'Z', 't': [[round(q['x']), round(q['y'])] for q in st['track']],
                    'b': [round(min(xs)), round(min(ys)), round(max(xs)), round(max(ys))]})
    return out

def first_sound(raw):
    """官方單字音檔開頭第一段就是字音，後面接部首筆畫；只節錄開頭那一段"""
    w = wave.open(io.BytesIO(raw)); r = w.getframerate(); pcm = w.readframes(w.getnframes())
    # 官方檔案的聲音資料裡又包了一層 WAV 檔頭，不切掉的話開頭會「喀」一聲
    if pcm[:4] == b'RIFF': pcm = pcm[pcm.index(b'data') + 8:]
    a = array.array('h', pcm); H = r // 100
    e = [max(map(abs, a[i:i + H]), default=0) for i in range(0, r * 2, H)]; pk = max(e[:60]); last = 0
    for i, v in enumerate(e):
        if v > pk * .15: last = i
        elif i - last > 25 and last > 12: break      # 字音後面至少停 0.25 秒才接部首
    s = next(i for i, v in enumerate(e) if v > pk * .06)
    return pcm, r, max(0, s - 2) / 100, (last + 6) / 100

def main():
    ap = argparse.ArgumentParser()
    for k in ('strokes', 'dict', 'revised'): ap.add_argument('--' + k, required=True)
    ap.add_argument('--wav', required=True)
    ap.add_argument('--words-only', help='只產生注音與造詞，寫到這個檔案供審查'); A = ap.parse_args()
    words, chars, corpus = load_dict(A.dict)
    words.update(json.load(open(ROOT + '/tools/word_rules.json'))['word_z'])
    rev = {str(e.get('title') or '') for e in json.load(open(A.revised))}
    real = set(words) | rev
    cf = collections.Counter(corpus) + collections.Counter(''.join(words))
    homo = collections.defaultdict(list)
    for c, rs in chars.items():
        homo[rs[0]['z']].append(c)   # 只用主要讀音，避免冷僻音的怪陷阱
    for v in homo.values(): v.sort(key=lambda c: -cf[c])
    by = collections.defaultdict(list)
    for w in words:
        if 2 <= len(w) <= 4:
            for c in set(w): by[c].append(w)
    wc = collections.Counter(corpus[i:i + n] for n in (2, 3, 4) for i in range(len(corpus) - n) if corpus[i:i + n] in words)
    wf = lambda w: wc[w]   # 在辭典釋義裡出現幾次，當作常用程度
    W = json.load(open(ROOT + '/tools/word_rules.json')); fixes = json.load(open(ROOT + '/tools/stroke_overrides.json'))
    have_wav = {re.sub(r'\D', '', n.split('/')[-1]) for n in zipfile.ZipFile(A.wav).namelist() if n.endswith('.wav')}
    def sound(z, i):   # 少數字沒有官方音檔，改用完全同音的字
        return i if i in have_wav else next((x['id'] for c in homo[z] for x in chars[c] if x['z'] == z and x['id'] in have_wav), None)
    audio, books, review, mute = set(), [], {}, set()
    for path in sorted(glob.glob(ROOT + '/tools/books/k*.json')):
        B = json.load(open(path)); out = {}
        B['extra'] = {**W['extra'], **B['extra']}
        words.update({w: z for w, z in B['extra'].items() if w not in words}); real |= set(B['extra'])
        for L in B['lessons']:
            for c in L['chars'] + L['read']:
                rs = chars[c]; lw = [w for w in L['words'] if c in w]
                z = B['readings'].get(c)
                if not z:
                    got = [words[w].split()[w.index(c)] for w in lw if w in words]
                    z = next((g for g in got if any(x['z'] == g for x in rs)), rs[0]['z'])
                    if len(rs) > 1 and not any(any(x['z'] == g for x in rs) for g in got): print('多音待確認', B['id'], c, L['n'], [x['z'] for x in rs], '→', z, lw)
                me = next(x for x in rs if x['z'] == z)
                ok = lambda w: words[w].split()[w.index(c)] == z and w.count(c) == 1 or (w.count(c) > 1 and words[w].split()[w.index(c)] == z)
                drop = set(W['drop'])
                first = [w for w in lw if w in words and ok(w)]
                cand = [w for w in by[c] if ok(w) and w not in drop and len(w) <= 3]
                sc = {w: wf(w) * (1 if len(w) == 2 else .8) + min(cf[x] for x in w) / 400 for w in cand}
                rank = list(dict.fromkeys(first + sorted(cand, key=lambda w: -sc[w])))
                pick = [w for w in rank if w in first or wf(w) >= 3][:6]           # 冷僻詞只在詞不夠時才補
                if len(pick) < 3: pick += [w for w in B['extra'] if c in w and ok(w) and w not in pick]
                pick += [w for w in rank if w not in pick][:max(0, 3 - len(pick))]
                # 詞目不夠時，用辭典釋義裡的短例子補；讀音由單字音組成，遇到多音字就跳過
                for w in me['eg']:
                    if len(pick) >= 6: break
                    if w in pick or w in drop or w.count(c) > 1: continue
                    zs = [z if x == c else (chars[x][0]['z'] if len(chars[x]) == 1 else None) for x in w]
                    if all(zs): words.setdefault(w, ' '.join(zs)); real.add(w); pick.append(w)
                if len(pick) < 3: print('造詞不足', B['id'], c, pick)
                bad, nohomo = set(W['trap_ok']), W['no_homophone']
                # 同音異字陷阱：先換生字本身，不夠再換詞裡其他字
                traps = []
                for own in (True, False):
                    for w in [w for w in pick if len(w) <= 3]:
                        zs = words[w].split()
                        for i, x in enumerate(w):
                            if (x == c) != own: continue
                            for h in homo[zs[i]][:6]:
                                t = w[:i] + h + w[i + 1:]
                                if h != x and h not in nohomo['*'] and h not in nohomo.get(x, '') and h not in w and cf[h] > 60 and t not in real and t not in bad and not any(p[2] == w or p[0] == t for p in traps):
                                    traps.append([t, words[w], w]); break
                    if len(traps) >= 3: break
                traps = traps[:4]
                # 完全錯誤的詞：配上只出現在固定詞裡的字（葡萄的葡、蜻蜓的蜻…），保證不會湊出真的詞
                rnd = random.Random(c + B['id'])
                fakes = [t for o in rnd.sample(BOUND, len(BOUND)) for t in [c + o if rnd.random() < .5 else o + c]
                         if o != c and t not in real and t not in corpus and all(t != x[0] for x in traps)][:5]
                if A.words_only:
                    review.setdefault(B['id'], {})[c] = {'z': z, 'r': me['r'], 'words': [[w, words[w]] for w in pick], 'traps': traps, 'lesson': L['n']}; continue
                S = stroke_data(A.strokes, c, fixes.get(c, {}), me['r'])
                if len(S) != me['n']: print('筆畫數不同', B['id'], c, '筆順', len(S), '辭典', me['n'])
                out[c] = {'c': c, 'z': z, 'r': me['r'], 'a': sound(z, me['id']), 'more': [x['z'] for x in rs if x['z'] != z],
                          'words': [[w, words[w]] for w in pick], 'traps': traps, 'fakes': fakes, 'strokes': S}
                audio.add(out[c]['a'])
                if not out[c]['a']: mute.add(c)
        if A.words_only: continue
        json.dump({'lessons': [{k: l[k] for k in ('n', 'title', 'chars', 'read')} for l in B['lessons']], 'chars': out},
                  open(f"{ROOT}/data/{B['id']}.json", 'w'), ensure_ascii=False, separators=(',', ':'))
        books.append({**{k: B[k] for k in ('id', 'grade', 'sem', 'vol', 'year')}, 'file': B['id'] + '.json', **({'pics': f"pics-{B['id']}.json"} if os.path.exists(f"{ROOT}/data/pics-{B['id']}.json") else {})})
        print(B['id'], len(out), '字')
    if A.words_only: return json.dump(review, open(A.words_only, 'w'), ensure_ascii=False)
    have = {(b['grade'], b['sem']) for b in books}
    books += [{'id': f'{g}-{s}', 'grade': g, 'sem': s, 'vol': g * 2 - 2 + s} for g in range(1, 7) for s in (1, 2) if (g, s) not in have]
    books.sort(key=lambda b: b['vol'])
    syl = {k: sound(z, next(x['id'] for x in chars[k] if x['z'] == z)) for k, z in STROKE_SYL.items()}
    shapes = []
    for x in STROKE_EX.replace('\n', '').split(',') + [RARE]:
        n, ex = x.split(); st = stroke_data(A.strokes, ex[0], {}, '')[int(ex[1:]) - 1]
        shapes.append({'n': n, 'd': st['d'], 'b': st['b'], **({'rare': True} if x == RARE else {})})
    json.dump({'books': books, 'strokeAudio': syl, 'strokeShapes': shapes}, open(ROOT + '/data/books.json', 'w'), ensure_ascii=False, indent=1)
    zf = zipfile.ZipFile(A.wav); dst = ROOT + '/data/audio/'; os.makedirs(dst, exist_ok=True)
    want = sorted((audio | set(syl.values())) - {None})
    for f in os.listdir(dst):
        if f[:-4] not in want: os.remove(dst + f)
    blob = {i: zf.read(f'word_wav/word_wav/{i}.wav') for i in want if not os.path.exists(f'{dst}{i}.mp3')}
    def clip(i):
        pcm, rate, a, b = first_sound(blob[i])
        if not .2 < b - a < 1.2: print('音檔長度怪', i, a, b)
        subprocess.run(['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(rate), '-ac', '1', '-i', 'pipe:0', '-ss', str(a), '-to', str(b), '-b:a', '48k', f'{dst}{i}.mp3'], input=pcm, check=True)
    with concurrent.futures.ThreadPoolExecutor(4) as ex: list(ex.map(clip, blob))
    print('音檔', len(want), '；沒有聲音的字：', sorted(mute))

main()
