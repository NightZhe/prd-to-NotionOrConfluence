---
name: prd-from-figma
description: 把 Figma 設計稿與 SPEC 整理成「左圖右說明」格式的 PRD 草稿，可再上稿到 Notion 或 Confluence。用法：/prd-from-figma <Figma 網址>；補資料後用 /prd-from-figma 補充
disable-model-invocation: true
argument-hint: "<Figma 網址> | 補充"
---

# prd-from-figma

把一份 Figma 檔（設計稿＋SPEC）整理成 PRD：一個功能模組一頁，每個畫面左圖右說明。
Markdown 草稿是**正本**；Notion／Confluence 都從正本貼出去。

參數是「補充」→ 只做 `SUPPLEMENT.md`。其餘情況照下面的步驟。
下文的 `scripts/`、`templates/` 與其他 `.md` 都在技能資料夾（這份檔案所在的資料夾）底下；執行指令、派工時寫完整路徑。

## 三條規矩（全程適用）

- **有依據**：每一句規格都指得回 Figma 節點。Figma 沒寫的寫「未定義」，矛盾或看不出來的寫「待確認」，完全沒有、要使用者另外補資料的進 `待補清單.md`。
- **唯讀**：Figma 只讀。`use_figma` 的腳本只讀屬性＋return。
- **不自驗**：寫草稿的 agent 和驗收的 agent 不是同一個；驗收者是沒看過撰寫過程的新 agent。

## 步驟

### 1. 檢查環境

- Figma 工具（`create_session`、`use_figma`、`get_screenshot`）：用 ToolSearch 找得到。找不到就停，告訴使用者要先裝 Figma 外掛並登入。
- `python3 --version`：格式檢查（`scripts/lint.py`）是每一步的完成條件，沒有 Python 3 就停，請使用者先安裝。
- `python3 -c "import PIL"`：失敗時截圖無法裁切與加框編號。告訴使用者（可 `pip install pillow`），使用者不裝就照 `WRITER-BRIEF.md` 的替代寫法繼續。
- 使用者要上稿時才需要 Claude in Chrome（`mcp__claude-in-chrome__*`）。

完成：四項各有一個明確結論，缺的那項已告訴使用者會少做什麼。

### 2. 盤點 Figma，提出拆頁方案

從使用者給的網址取出 fileKey（`figma.com/design/<fileKey>/…`）。用 Skill 工具載入 `figma:figma-use`，`create_session`（fileKey＋一句任務描述），再用一次唯讀 `use_figma`（`skillNames` 帶 `figma-use`）列出所有 page：

```js
return figma.root.children.map(p => `${p.id}｜${p.name}`).join('\n');
```

依 page 名稱提出拆頁方案：哪幾個 Figma page 對應哪一個功能頁、每頁的檔名（`NN-功能名.md`）與圖片前綴（短英文）。設計稿 page 和它的 SPEC page 歸同一個功能頁。

完成：有一張對照表「功能頁｜Figma page id｜圖片前綴」，涵蓋每一個 Figma page（歸入某頁，或標明不做與原因）。

### 3. 開工前一次問完

用 AskUserQuestion 一次問：

1. 輸出到哪：只要 Markdown 草稿／Notion／Confluence（選後兩者再問上層頁面的網址）
2. 要排除的內容（例如某類功能、某幾個 page）
3. 第 2 步的拆頁方案是否照做
4. 修改人名字（Log 表用），以及 Jira、原型連結（沒有就寫待確認）

同時告訴使用者 Figma 額度的估計：每個功能頁約用 20～30 次 Figma 呼叫（經驗值），額度依帳號方案而定（實測遇過每天 200 次）。頁數多到一天做不完時，和使用者約定先做哪幾頁。

完成：四個答案都拿到；輸出資料夾定了（預設是目前專案的 `docs/prd/`，已存在同名草稿時先問要不要覆蓋）。

### 4. 寫草稿

每個功能頁派一個寫手 subagent（一般等級的模型即可，例如 sonnet）。派工訊息只放參數，做法指向說明檔：

```
請讀 <技能資料夾>/WRITER-BRIEF.md 並照做。
技能資料夾：<絕對路徑>
功能頁名稱：<…>　草稿路徑：<輸出資料夾>/NN-<功能名>.md　圖片前綴：<…>
Figma 網址：<使用者給的網址>　fileKey：<…>　本頁的 page id：<…>
要排除的內容：<…>
修改人名字：<…>　今天日期：<…>
Jira／原型連結：<…或「待確認」>
暫存資料夾：<session 暫存資料夾>/<圖片前綴>/
```

Figma 每分鐘的呼叫數有限：同時最多跑 3 個寫手。

完成：每一頁的草稿都存在，`python3 scripts/lint.py <輸出資料夾>` 最後一行是「通過 n／共 n」，n 等於功能頁數。寫手回報的「待補項目」都收進 `<輸出資料夾>/待補清單.md`（格式照 `templates/todo.md`；沒有任何待補項目就不建這個檔）。

### 5. 驗收

每頁派一個**新的**驗收 subagent（用手上最強的模型，例如 opus），派工訊息同樣只放參數：

```
請讀 <技能資料夾>/REVIEW-BRIEF.md 並照做。
技能資料夾：<絕對路徑>
草稿路徑：<…>　圖片前綴：<…>
Figma fileKey：<…>　本頁的 page id：<…>
要排除的內容：<…>
驗收報告路徑：<輸出資料夾>/驗收報告/review-NN.md
暫存資料夾：<session 暫存資料夾>/review-<圖片前綴>/
```

依報告把「必修」項目逐條改進草稿（改的是事實就回 Figma 原文確認後再改），改完重跑 lint。
總評是「不通過」的頁面，改完後再派一個新的驗收 subagent 做第二輪；其餘頁面一輪即可。

完成：每頁的報告都在；每條必修都已處理，或寫明為什麼不改；每頁做了幾輪有記錄。

### 6. 總覽頁

功能頁都驗收完才寫 `00-總覽.md`（骨架 `templates/overview.md`，規則見 `FORMAT.md` 第 7 節）。子頁清單表的待確認數用 `python3 scripts/lint.py --count <輸出資料夾>` 的輸出。總覽頁有 Figma 才有的內容（例如全站共用規則）時，同樣派一個新的驗收 subagent 驗一輪。

完成：`python3 scripts/lint.py <輸出資料夾>` 全部通過（含 `00-總覽.md`）；子頁清單表的每個數字和 `--count` 的輸出一致。

### 7. 上稿（使用者選了 Notion 或 Confluence 才做）

照 `PUBLISH.md` 做。上稿前先把草稿資料夾的位置告訴使用者；使用者要先看草稿再上稿，就等他看完。

完成：每一頁重新載入後的 `verify()` 結果都拿到了。

### 8. 回報

結論先行，然後一張表，每頁一列：草稿檔｜左圖右說明組數｜待確認數｜驗收輪數與總評｜上稿結果（網址與 `verify()` 摘要，或「未上稿」）。
表格之後列出：`待補清單.md` 有幾項、請使用者補哪些資料；沒做到或沒驗到的事（例如沒有加框的圖、Confluence 的流程圖只是程式碼、額度用完沒做的頁面）。
