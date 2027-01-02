# 神祕圖案繪圖工作單（共用規則）

每個 `art/<冊別>/README.md` 是一冊的工作單。二上、二下已經完成，還要畫的有 111 張，建議順序：

| 冊別 | | 張數 |
|---|---|---|
| `k115-3a` | 三上（第 5 冊） | 12 |
| `k114-1b` | 一下（第 2 冊） | 12 |
| `k115-1a` | 一上（第 1 冊） | 6 |
| `k114-3b` | 三下（第 6 冊） | 12 |
| `k115-4a` | 四上（第 7 冊） | 12 |
| `k114-4b` | 四下（第 8 冊） | 12 |
| `k115-5a` | 五上（第 9 冊） | 12 |
| `k114-5b` | 五下（第 10 冊） | 12 |
| `k115-6a` | 六上（第 11 冊） | 12 |
| `k114-6b` | 六下（第 12 冊） | 9 |

## 給 Codex：怎麼做

1. 確認在 `claude/zen-ptolemy-guzfor` 分支，先 `git pull`。
2. 執行 `python3 tools/art.py` 看還缺哪些課（需要 pillow）。使用者指定了冊別就畫那一冊，沒指定就照上表順序，從第一個還沒畫完的冊開始。
3. 看 `art/style.jpg`：已經畫好的 12 張。新圖的畫風、線條、用色要跟它像同一套。
4. 用內建的生圖功能（`$imagegen`）**一次畫一張**。提示詞＝下面的「共用開頭」＋該課的 `Subject`＋「共用結尾」。
5. 存到 `art/<冊別>/<課次>.png`，打開來看過。已經有圖的課次（`.webp` 或 `.png`）直接跳過，所以中斷後可以接著做。
6. 一冊畫完後執行 `python3 tools/art.py <冊別>`：它會把 PNG 轉成 WebP（檔案小很多）並檢查透明背景、邊緣、有沒有連成一團。不合格的重畫，同一課最多重畫 2 次；還是不行就留最好的一張，最後告訴使用者是哪一課。
7. **每畫完一冊就 commit 並 push 一次**，只加入 `art/<冊別>/` 的 WebP 圖片，不要 commit PNG。額度快用完時，把已經畫好的先轉檔、commit、push，再停下來。

除了 `art/<冊別>/` 的圖片，不要改其他檔案。逐塊露出的順序之後會另外處理。

## 每張圖的要求

- 正方形 1024×1024，中等品質就好。
- 背景透明。做不到的話，改用**純洋紅色 `#FF00FF`** 背景（整片同一色、沒有漸層和陰影），不要自己去背。
- 所有東西要連成一團，不能有分開飄著的小物件（遊戲會先顯示剪影，再一塊一塊露出來）。
- 四周留一點空白，不能被切到。
- 不能有文字、數字、注音、簽名、商標或浮水印。書本、獎牌、旗子上都留白。
- 是給國小孩子看的：表情友善、不可怕、不血腥，手腳和手指數量正確。
- 原創角色，不要畫成任何現有的卡通人物、品牌吉祥物或真實人物。

## 共用開頭

```
Children's sticker-style illustration, original design, for a 7-year-old's reward game.
```

## 共用結尾

```
Single connected compact group centered, clear recognizable silhouette, fills about 88% of the square frame, nothing cropped. Style: flat gouache shapes with soft texture, clean dark-plum outlines, warm cheerful palette (tomato, honey yellow, leaf green, sky blue), friendly simple faces. No text, no letters, no numbers, no ground shadow, no background scenery. Transparent background.
```
