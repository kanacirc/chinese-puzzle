#!/bin/sh
# 從 @fontsource/iansui 取出繁中分片字型：tools/vendor-font.sh <解開的套件目錄>
set -e
P=$1; D=$(dirname "$0")/../assets/fonts
cp "$P"/files/iansui-chinese-traditional-400-normal-[0-9]*.woff2 "$D"/
# 只留編號分片（未分片的整包 CSS 區塊不在 index.css 內）
sed 's#\./files/#./#' "$P"/index.css > "$D"/iansui.css
grep -o "url([^)]*woff2)" "$D"/iansui.css | sed 's/url(.\///;s/)//' | while read -r f; do [ -f "$D/$f" ] || cp "$P/files/$f" "$D/"; done
