# 上稿到 Confluence

實測環境：Confluence **雲端版**（`*.atlassian.net`）的**即時文件**（live doc），介面語言繁體中文，2026-12。
以下情況沒有實測過，遇到就停下來回報、交付 Markdown 草稿：自架版（Data Center／Server）、一般「頁面」（要按發佈的那種）、其他介面語言下選單項目對不上。
先讀 `PUBLISH.md` 的共通規矩。腳本是 `scripts/confluence-builder.js`，載入後所有函式掛在 `window.C`。

## 建頁

1. 使用者給上層頁面的網址。在左側頁面樹把滑鼠移到上層頁面那一列，點出現的「+」（為該頁建立子系內容），選「即時文件」。
2. 新頁會直接開啟。點標題欄 → cmd+A → 用 JS 確認焦點在標題的 `TEXTAREA` 且全選 → 打標題 → 按 Tab（焦點移進正文，標題才會存檔）。等幾秒，確認左側頁面樹的名稱更新了。
3. **標題要在加交叉引用之前定好**：錨點網址含頁面路徑，改標題會改路徑。
4. 頁寬維持預設。內容貼上後才改寬，表格與兩欄會留在舊寬度而錯位。

## 一頁的流程

1. 照 `PUBLISH.md` 第 3 條建暫存 input，送 `confluence-builder.js`、該頁 `.md`、該頁所有圖，載入腳本。
2. JS：`await C.load()` → `C.parse('<檔名>.md')`。回傳的 `missingFiles` 必須是空的。
3. 真實點擊正文空白處（讓游標進編輯器）→ JS `await C.pasteMain()` → 按 Esc（關掉貼上選項）。
4. 每個左圖右說明（`n` 從 0 到 `cols-1`）：
   JS `await C.sel('%%COL-n%%')` → 按 Backspace → JS `await C.empty()` → 打 `/layout` → JS `await C.menu()` → 按 Enter → JS `await C.fillCol(n)` → 按 Esc。
   `fillCol` 會貼圖、貼右欄說明，並把版面改成左窄右寬；回傳的 `widths` 約是 `[262, 522]`、`sidebarLayout` 為 true。
5. 每張獨立圖：JS `await C.sel('%%IMG-n%%')` → 按 Backspace → JS `await C.fillImg(n)`。
6. 交叉引用，對 `C.P.refs` 的每一筆（`t` 是目標小節，例如 `5-1`）：
   JS `await C.ref(t)` → 按 cmd+K → JS `await C.linkType(t)` → 按 Enter → 等 1.5 秒。
7. 重新載入（換到別頁再回來，確認 `window.C` 不見了）→ 重傳腳本與 `.md` → JS `await C.verify('<檔名>.md')`。
   通過的樣子：`missing` 空、`badLayouts` 為 0、`leftoverPlaceholders` 空、`rawMarkdown` 空、`layouts` 等於草稿的組數、`images` 與 `imagesLoaded` 都等於草稿的圖片數、`anchorLinks` 的筆數等於草稿的交叉引用數。草稿的這些數字看 `lint.py` 印的那一行。

一頁 2 組左圖右說明＋1 張獨立圖＋2 個連結，實測可以放在同一個 `browser_batch`（34 個動作）一次跑完。

## 和 Notion 不一樣的地方

- **mermaid 不會畫成圖**，只顯示成程式碼區塊。照樣貼上，並在回報講明「Confluence 的流程圖是程式碼，不是圖」。規範2 另有巢狀清單可讀。
- 錨點連到的是「頁面網址#標題文字（空白換成 -）」，和 Confluence 自己「複製標題連結」產生的格式相同。小節標題之後改字，連結會失效。
- 連結文字含空白、而且前面緊貼其他字時，Confluence 不會把 Markdown 連結轉成連結。`C.parse` 會自動在這種連結前面補一個空白；`verify()` 的 `rawMarkdown` 會抓出沒轉成功的。
