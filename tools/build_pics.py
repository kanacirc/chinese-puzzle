#!/usr/bin/env python3
"""神祕圖案：縮圖並算出逐塊露出的順序。

python3 tools/build_pics.py <冊別 id> <原圖資料夾>   # 原圖為去背的 <課次>.webp 或 .png

名稱與「最後才露出的重點」寫在 tools/books/pics-<id>.json：{"課次": {"name": 名稱, "key": [x%, y%]}}
輸出 assets/pics/<id>/<課次>.webp 與 data/pics-<id>.json（p 為每一塊的 [x%, y%, 半徑%]）。
"""
import json, os, sys
import numpy as np
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
N, SIZE = 12, 640

def patches(alpha, key):
    ys, xs = np.nonzero(alpha[::6, ::6] > 128); P = np.stack([xs, ys], 1) * 6 / SIZE * 100
    rng = np.random.default_rng(5); C = P[rng.choice(len(P), N, replace=False)]
    for _ in range(40):   # k-means，讓每一塊都落在圖案上、大小差不多
        who = ((P[:, None] - C[None]) ** 2).sum(2).argmin(1)
        C = np.array([P[who == i].mean(0) if (who == i).any() else C[i] for i in range(N)])
    d = np.sqrt(((P - C[who]) ** 2).sum(1))
    R = [float(np.percentile(d[who == i], 92)) for i in range(N)]
    order = sorted(range(N), key=lambda i: -((C[i] - key) ** 2).sum())   # 離重點越遠越早露出
    return [[round(float(C[i][0]), 1), round(float(C[i][1]), 1), round(R[i], 1)] for i in order]

def main(book, src):
    meta = json.load(open(f'{ROOT}/tools/books/pics-{book}.json')); out = {}
    dst = f'{ROOT}/assets/pics/{book}'; os.makedirs(dst, exist_ok=True)
    for n, m in meta.items():
        f = next(f'{src}/{n}.{e}' for e in ('webp', 'png') if os.path.exists(f'{src}/{n}.{e}'))
        im = Image.open(f).convert('RGBA'); im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 40)).getbbox())
        im.thumbnail((SIZE - 20, SIZE - 20), Image.LANCZOS)
        sq = Image.new('RGBA', (SIZE, SIZE)); sq.paste(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2))
        sq.save(f'{dst}/{n}.webp', quality=82, method=6)
        out[n] = {'name': m['name'], 'p': patches(np.array(sq.getchannel('A')), np.array(m['key'], float))}
    json.dump(out, open(f'{ROOT}/data/pics-{book}.json', 'w'), ensure_ascii=False, separators=(',', ':'))

main(*sys.argv[1:3])
