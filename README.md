# 生字小拼圖

幫國小學生熟悉康軒國語課本生字的網頁遊戲，以平板觸控為主。目前收錄 **115 學年度二年級上學期（第三冊）** 12 課、216 個生字與 24 個認讀字。

純靜態網頁，沒有後端、不用建置。成績存在瀏覽器的 localStorage。

```sh
npm start          # http://localhost:8000
npm test           # 單元測試（資料完整性、手寫比對、計分）
npm run e2e        # 端對端測試，需要 playwright
```

部署到 GitHub Pages：Settings → Pages → 選分支與根目錄即可（路徑都是相對的）。

## 玩法與計分

| 練習 | 三顆星 | 兩顆星 | 一顆星 |
|---|---|---|---|
| 新手練習（有灰色底字）、筆順大師（空白） | 沒看提示，錯 ≤ 5 次 | 沒看提示、錯 6–10 次；或看提示 ≤ 3 次且錯 ≤ 5 次 | 其餘 |
| 造詞高手（5 題 OX） | 全對 | 對 3–4 題 | 其餘 |
| 拼字遊戲 | 筆順正確且沒放錯 | 只達成其中一項 | 其餘 |

- 筆順大師可以手寫，也可以點 28 種筆畫按鈕讓它自動寫出來，兩種可以混著用；點錯筆畫算一次錯。撇和豎撇、點和長頓點互相點到都算對。
- 「差一點點」（寫歪）不算錯，只有筆順或方向錯才算。
- 提示要自己按「看提示」才會出現；筆順大師寫錯筆順時，會閃一下正確的筆畫，不算看提示。
- 勾選兩課以上一起練，會出現其中一課的神祕圖案：先是剪影，練過的字越多露出越多塊，全部練過一遍才揭曉並收進收集冊（共 12 張）。進度依「選取範圍＋練習種類」跨天累積。
- 一課的生字在**同一種練習**全部三顆星，得到一張貼紙：12 課 × 4 種 = 48 張。認讀字不計入。
- 同名的筆畫（例如好幾個「橫」）視為同一種拼片（撇和豎撇、點和長頓點也算同一種），放下時吸到最近的空位。拼片離正確位置 15% 格寬以內會自動吸上去；再遠一點算「差一點點」，會退回但不算放錯。

## 加新的一冊

1. 在 `tools/books/` 仿照 `k115-2a.json` 新增一冊：`lessons`（課名、生字、認讀字、語詞）取自[教育百科生字詞彙表](https://pedia.cloud.edu.tw/Bookmark/Textword)。
2. 下載原始資料，執行：

   ```sh
   pip install openpyxl           # 另外需要 ffmpeg
   python3 tools/build_data.py \
     --strokes  <npm @rejc2/zh-stroke-data>/generated \
     --revised  <npm @leonsilicon/moedict-data>/dict-revised.json \
     --dict     dict_concised_*.xlsx \
     --wav      dict_concised_music_word_*.zip
   ```

   後兩個檔案在[教育部國語辭典公眾授權網](https://language.moe.gov.tw/001/Upload/Files/site_content/M0001/respub/dict_concised_download.html)。
3. 看輸出訊息校正：「多音」確認讀音（改 `readings`）、「筆畫數不同」、「造詞不足」（補 `extra`）；筆畫名稱判讀錯的寫在 `strokes`（`{"字": {"第幾筆": "名稱"}}`）。不適合的詞與陷阱字放 `tools/word_rules.json`。

神祕圖案（沒有也能玩，只是不會出現圖案）：把去背原圖 `<課次>.webp` 放在一個資料夾，在 `tools/books/pics-<id>.json` 寫名稱與重點位置，再跑 `python3 tools/build_pics.py <id> <資料夾>`（需要 numpy、pillow），最後重跑 `build_data.py`。

## 資料來源與授權

- **注音、部首、造詞、單字發音**：中華民國教育部（Ministry of Education, R.O.C.）。《國語辭典簡編本》（版本編號：2014_20260929）http://dict.concised.moe.edu.tw/ ，[創用 CC 姓名標示－禁止改作 3.0 臺灣](http://creativecommons.org/licenses/by-nd/3.0/tw/legalcode)。詞目與音讀照錄；發音檔節錄開頭的字音。[使用說明全文](data/教育部國語辭典簡編本公眾授權使用說明.pdf)。
  `tools/books/*.json` 的 `extra`，以及詞目不足時取自釋義例子的詞（例如「煎蛋」），注音是由單字音組成，並非辭典詞目。
- **筆順**：教育部《國字標準字體筆順學習網》，經 [zh-stroke-data](https://www.npmjs.com/package/@rejc2/zh-stroke-data) 整理。該網站聲明**不得用於商業用途**。
- **生字表**：教育部教育雲《教育百科》115 學年度上學期康軒版。
- **筆畫名稱**：依康軒「認識筆畫名稱」表；每一筆的名稱是由程式判讀、再對照圖片人工校正。
- **神祕圖案**：以 AI 繪圖工具為本專案繪製的原創插圖，並非課本插圖。
- **字型**：[芫荽 Iansui](https://github.com/ButTaiwan/iansui)，SIL OFL 1.1。

本遊戲並非教育部或康軒文教出品。
