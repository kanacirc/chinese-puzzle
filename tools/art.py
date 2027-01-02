#!/usr/bin/env python3
"""檢查 art/<冊別>/ 裡的神祕圖案原圖，並把 PNG 轉成 WebP（轉好就刪掉 PNG）。需要 pillow。

python3 tools/art.py            # 列出每一冊還缺哪幾課
python3 tools/art.py k115-1a    # 轉檔並檢查這一冊
"""
import glob, json, os, sys
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def lessons(book): return [l['n'] for l in json.load(open(f'{ROOT}/tools/books/{book}.json', encoding='utf-8'))['lessons']]
def find(book, n): return next((f for e in ('webp', 'png') if os.path.exists(f := f'{ROOT}/art/{book}/{n}.{e}')), None)

def problems(im):
    """回傳這張圖的問題；im 是 1024×1024 的 RGBA"""
    a = im.getchannel('A').point(lambda v: 255 * (v > 40)); box = a.getbbox()
    if not box: return ['整張是空的']
    if all(im.getpixel(p)[3] > 200 for p in ((2, 2), (1021, 2), (2, 1021), (1021, 1021))):
        return [] if all(r > 200 and g < 60 and b > 200 for r, g, b, _ in map(im.getpixel, ((2, 2), (1021, 2), (2, 1021), (1021, 1021)))) else ['背景不是透明，也不是純洋紅色']
    out = []
    if min(box[:2]) < 6 or max(box[2:]) > 1018: out.append('貼到邊緣，可能被切到')
    if max(box[2] - box[0], box[3] - box[1]) < 760: out.append('圖案太小')
    s = a.resize((256, 256)).load(); left = {(x, y) for x in range(256) for y in range(256) if s[x, y] > 100}; total = len(left); parts = []
    while left:   # 有沒有分開飄著的小物件
        todo = [left.pop()]; n = 0
        while todo:
            x, y = todo.pop(); n += 1
            for q in ((x + i, y + j) for i in (-1, 0, 1) for j in (-1, 0, 1)):
                if q in left: left.remove(q); todo.append(q)
        parts.append(n)
    loose = sum(parts) - max(parts)
    if loose > total * .004: out.append(f'有 {sum(p > 12 for p in parts) - 1} 塊沒有連在一起')
    return out

def main(books):
    if not books:
        for d in sorted(glob.glob(f'{ROOT}/art/k*/')):
            b = os.path.basename(d[:-1]); miss = [n for n in lessons(b) if not find(b, n)]
            print(b, '全部畫好了' if not miss else f'還缺第 {"、".join(map(str, miss))} 課')
        return 0
    bad = 0
    for b in books:
        for n in lessons(b):
            f = find(b, n)
            if not f: print(f'{b} 第 {n} 課：還沒有圖'); bad += 1; continue
            im = Image.open(f).convert('RGBA'); w, h = im.size; p = [] if w == h else [f'不是正方形（{w}×{h}）']
            im = im.resize((1024, 1024), Image.LANCZOS) if im.size != (1024, 1024) else im
            p += problems(im)
            if f.endswith('.png') and w == h:
                im.save(f[:-3] + 'webp', quality=92, method=6); os.remove(f)
            print(f'{b} 第 {n} 課：' + ('、'.join(p) or '合格')); bad += bool(p)
    return 1 if bad else 0

if __name__ == '__main__': sys.exit(main(sys.argv[1:]))
