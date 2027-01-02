# 工作單：二下（第 4 冊）神祕圖案 12 張

給 Codex：請用內建的生圖功能（`$imagegen`）畫下面 12 張圖，存到這個資料夾。

## 怎麼做

1. 確認目前在 `claude/zen-ptolemy-guzfor` 分支，先 `git pull`。
2. 看 `art/style.jpg`：這是二上已經畫好的 12 張。新圖的畫風、線條、用色要跟它像同一套。
3. 依序畫第 1 到第 12 課，**一次只畫一張**。提示詞＝「共用開頭」＋該課的 `Subject`＋「共用結尾」。
4. 每張存成 `art/k114-2b/<課次>.png`，例如 `art/k114-2b/1.png`。生圖工具存在別處的話，請複製過來並改名。
5. 資料夾裡已經有的課次就跳過，所以中斷後可以從這裡接著做。
6. 存好後打開檢查，不合格就重畫，同一課最多重畫 2 次；還是不行就留下最好的一張，最後告訴使用者是哪一課。
7. 全部完成後，只把 `art/k114-2b/` 的圖片 commit 並 push 到同一個分支。

## 每張圖的要求

- 正方形 1024×1024，中等品質就好。
- 背景透明。做不到的話，改用**純洋紅色 `#FF00FF`** 背景（整片同一色、沒有漸層和陰影），不要自己去背。
- 所有東西要連成一團，不能有分開飄著的小物件（遊戲會先顯示剪影，再一塊一塊露出來）。
- 四周留一點空白，不能被切到。
- 不能有文字、數字、注音、簽名或浮水印。
- 是給 7 歲孩子看的：表情友善、不可怕，手腳和手指數量正確。
- 原創角色，不要畫成任何現有的卡通人物。

不要改這個資料夾以外的檔案，也不要執行 `tools/` 裡的程式：縮圖、去背、逐塊露出的順序之後會另外處理。

## 共用開頭

```
Children's sticker-style illustration, original design, for a 7-year-old's reward game.
```

## 共用結尾

```
Single connected compact group centered, clear recognizable silhouette, fills about 88% of the square frame, nothing cropped. Style: flat gouache shapes with soft texture, clean dark-plum outlines, warm cheerful palette (tomato, honey yellow, leaf green, sky blue), friendly simple faces. No text, no letters, no numbers, no ground shadow, no background scenery. Transparent background.
```

## 12 張圖

### 1. 春天的顏色：探出頭的小田鼠

存成 `art/k114-2b/1.png`

```
Subject: a cute field mouse popping up out of a round mound of earth, holding a big pink peach blossom branch, with one chubby bee sitting on the blossoms.
```

### 2. 花衣裳：拼布花裙子

存成 `art/k114-2b/2.png`

```
Subject: a twirly child-size purple dress sewn from colorful flower-patterned patches, a big bow at the waist, with an open pair of round-tipped scissors and a spool of thread resting against the hem.
```

### 3. 彩色王國：彩色蠟筆城堡

存成 `art/k114-2b/3.png`

```
Subject: a little castle whose towers are giant crayons in different colors, each crayon tower with a different funny face (smiling, surprised, grumpy, sleepy), a golden crown on the tallest one and flowers blooming at the base.
```

### 4. 爸爸：爸爸和星星

存成 `art/k114-2b/4.png`

```
Subject: a smiling father carrying his sleeping little child on his shoulder, his strong arm hugging the child, the child holding a big glowing yellow star.
```

### 5. 我的家人：爺爺的香蕉

存成 `art/k114-2b/5.png`

```
Subject: a cheerful grandpa in a straw hat hugging a huge bunch of yellow bananas, a small toy airplane resting on top of the bananas.
```

### 6. 愛笑的大樹：愛笑的大樹

存成 `art/k114-2b/6.png`

```
Subject: a big round leafy tree with a laughing face on its trunk, branches raised like happy arms, a small bicycle leaning against the trunk.
```

### 7. 月光河：月亮船

存成 `art/k114-2b/7.png`

```
Subject: a white rabbit and a little brown monkey sitting together in a boat shaped like a golden crescent moon, riding on one curl of blue river wave.
```

### 8. 黃狗生蛋：抱著大蛋的黃狗

存成 `art/k114-2b/8.png`

```
Subject: a surprised yellow dog sitting and hugging one gigantic ostrich egg, a small yellow duckling standing on top of the egg.
```

### 9. 神筆馬良：神筆馬良

存成 `art/k114-2b/9.png`

```
Subject: a boy in simple old Chinese village clothes riding on a giant Chinese calligraphy brush, the brush tip painting a curling blue wave with a small sailing boat on it.
```

### 10. 小熊的邀請：跳舞的小熊和袋鼠

存成 `art/k114-2b/10.png`

```
Subject: a brown bear cub on tiptoe and a kangaroo dancing together hand in hand, a small woodpecker perched on the bear's ear.
```

### 11. 小讀者樂園：舉書的大力士甲蟲

存成 `art/k114-2b/11.png`

```
Subject: a friendly rhinoceros beetle standing upright like a strongman, lifting a tall stack of colorful storybooks above its head, a magnifying glass leaning at its feet.
```

### 12. 巨人山：睡著的巨人山

存成 `art/k114-2b/12.png`

```
Subject: a sleepy friendly giant sitting curled up so his body looks like a green mountain, little trees growing as his hair, one eye just opening, a big wooden bucket of food in his lap.
```
