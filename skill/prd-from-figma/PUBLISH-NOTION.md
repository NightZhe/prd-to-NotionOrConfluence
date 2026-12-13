# 上稿到 Notion

實測環境：Notion 網頁版（Chrome），**介面語言為英文**，2026-12。腳本靠介面上的英文字判斷狀態（`2 columns`、`Paste link`、`Link to block`）；介面是其他語言時，請使用者先切成英文，或停下來回報。
先讀 `PUBLISH.md` 的共通規矩。腳本是 `scripts/notion-builder.js`，載入後所有函式掛在 `window.B`。

## 建頁

1. 使用者給上層頁面的網址。點上層頁面內容最下方的空白處（Notion 會在最後給一個空 block；這是唯一會動到上層頁面的地方，只新增子頁連結），打 `/page`，確認選單第一項是 Page 後按 Enter，打標題（用草稿的 `# 標題`），Notion 會直接進到新頁。
2. 新頁右上「…」→ Appearance & layout → 打開 Full width（右欄的四欄表需要寬度）。判斷有沒有開成功，量 `.notion-column-block` 的寬度，不要量 `.notion-page-content`（它不會變）。

## 一頁的流程

從側欄點進該頁（站內換頁不會清掉 `window.B`；重新整理或 `navigate` 會清掉，要重傳）。

1. 照 `PUBLISH.md` 第 3 條建暫存 input，送 `notion-builder.js`、該頁 `.md`、該頁所有圖，載入腳本。
2. JS：`await B.load()` → `B.parse('<檔名>.md')`。回傳的 `missingFiles` 必須是空的。
3. JS：`await B.titleEnd('<標題>')` → 按 Enter（進正文第一個空 block）→ JS：`await B.pasteMain()` → 按 Esc（關掉 Suggested actions）。
4. 每個左圖右說明（`n` 從 0 到 `cols-1`）：
   JS `await B.sel('%%COL-n%%')` → 按 Backspace → JS `await B.empty()` → 打 `/2 columns` → JS `await B.menu()` → 按 Enter → JS `await B.fillCol(n)` → 按 Esc。
5. 每張獨立圖（`n` 從 0 到 `imgs-1`）：
   JS `await B.sel('%%IMG-n%%')` → 按 Backspace → JS `await B.fillImg(n)`。
6. 交叉引用：先 JS `await B.heads()`（收集各 `5-x` 小節的 block id），再對 `B.P.refs` 的每一筆（`t` 是目標小節，例如 `5-1`）：
   JS `await B.ref(t)` → 按 cmd+K → JS `await B.pre()` → 按 Esc → JS `await B.ref(t)` → 按 cmd+K → JS `await B.linkType(t)` → 按 Enter → 按 Esc。
   （表格儲存格裡第一次 cmd+K 會開到全站搜尋，關掉後再來一次才會開連結框，所以每個連結都做兩輪。）
7. 重新載入 → 重傳腳本與 `.md` → JS `await B.verify('<檔名>.md')`。
   通過的樣子：`missing` 空、`badColumnLists` 為 0、`leftoverPlaceholders` 空、`columnLists` 等於草稿的組數、`images` 與 `imagesLoaded` 都等於草稿的圖片數、`links` 的筆數等於草稿的交叉引用數、`mermaid` 等於草稿的流程圖數。草稿的這些數字看 `lint.py` 印的那一行。

## 已知的坑

- 頁面是虛擬捲動，畫面外的 block 不在 DOM。腳本找佔位字時會自己邊捲邊找；你自己寫檢查時也要捲。
- `B.verify()`、`B.linkCount()` 會把頁面捲到底，選取狀態會跑掉：別夾在「選取文字」和「cmd+K」中間。
- 連結只能連到區塊。「同 5-1 ③」連到的是 5-1 小節標題，不是表格的第 ③ 列。
- 改表格儲存格的字要用真實點擊進儲存格 → cmd+A → 打字；用 JS 改 DOM，Notion 不會存。
- 側欄的「New page」很靠近頁面清單。誤點了就別打字、直接離開，Notion 會丟掉那個空白頁。
- JS 回傳值裡沒有 dash 的長十六進位字串會被工具遮掉：block id 帶著 dash、放在物件裡回傳。
- 流程圖只能用 `flowchart`（Notion 的 mermaid 不支援 mindmap）。
