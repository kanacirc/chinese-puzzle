#!/usr/bin/env python3
"""從教育部《國字標準字體筆順學習網》取得各冊生字的筆順資料，存成 <輸出資料夾>/<unicode>.json。

python3 tools/fetch_strokes.py <輸出資料夾> [其他要抓的字]     # 已經抓過的會略過；請勿調高同時連線數
"""
import glob, json, os, re, subprocess, sys, time
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PARTS = {'埡': [('坡', 0, 3), ('啞', 3, 11)]}   # 筆順學習網沒有的字，用同部件的字組成：土（坡）＋亞（啞）
URL = 'https://stroke-order.learningweb.moe.edu.tw/dictView.jsp?ID=%d'

def parse(xml):
    xy = lambda p, i='': {'x': float(p.get('x' + i)), 'y': float(p.get('y' + i))}
    out = []
    for s in ET.fromstring(xml).iter('Stroke'):
        o = []
        for p in s.find('Outline'):
            if p.tag in ('MoveTo', 'LineTo'): o.append({'type': p.tag[0], 'end': xy(p)})
            elif p.tag == 'QuadTo': o.append({'type': 'Q', 'control': xy(p, '1'), 'end': xy(p, '2')})
            elif p.tag == 'CubicTo': o.append({'type': 'C', 'control1': xy(p, '1'), 'control2': xy(p, '2'), 'end': xy(p, '3')})
            else: raise ValueError(p.tag)
        out.append({'outline': o, 'track': [xy(p) for p in s.find('Track')]})
    return out

def fetch(c, dst):
    f = f'{dst}/{ord(c):x}.json'
    if os.path.exists(f): return True
    page = subprocess.run(['curl', '-sSL', '-m', '30', '--retry', '2', URL % ord(c)], capture_output=True).stdout.decode('utf-8', 'replace')
    time.sleep(.15)
    m = re.search(r'xml\[%d\]=("(?:[^"\\]|\\.)*")' % ord(c), page)
    st = parse(json.loads(m[1].replace("\\'", "'"))) if m else []
    if not st and c in PARTS:
        st = [x for d, a, b in PARTS[c] if fetch(d, dst) for x in json.load(open(f'{dst}/{ord(d):x}.json'))['strokes'][a:b]]
    if not st: return False
    json.dump({'strokes': st}, open(f, 'w'), separators=(',', ':')); return True

if __name__ == '__main__':
    dst = sys.argv[1]; os.makedirs(dst, exist_ok=True)
    cs = [c for f in sorted(glob.glob(ROOT + '/tools/books/k*.json')) for l in json.load(open(f))['lessons'] for c in l['chars'] + l['read']]
    cs = list(dict.fromkeys(cs + list(''.join(sys.argv[2:]))))
    with ThreadPoolExecutor(4) as ex: ok = list(ex.map(lambda c: fetch(c, dst), cs))
    print(len(cs), '字，沒有資料：', ''.join(c for c, k in zip(cs, ok) if not k))
