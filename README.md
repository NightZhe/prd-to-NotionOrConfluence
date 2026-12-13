# prd-to-NotionOrConfluence

一個 [Claude Code](https://claude.com/claude-code) skill：把 Figma 設計稿與 SPEC 整理成「左圖右說明」格式的 PRD，再選擇要不要上稿到 Notion 或 Confluence。

安裝後在 Claude Code 輸入：

```
/prd-from-figma <Figma 網址>
```

## 它會做什麼

1. **盤點 Figma**：列出檔案裡的 page，提出「哪幾個 page 寫成哪一頁 PRD」的拆頁方案給你確認。
2. **寫草稿**：一個功能模組一頁 Markdown。每個畫面左邊放截圖（框起來並編號），右邊用表格說明每個編號是什麼。
3. **獨立驗收**：另派一個沒看過撰寫過程的 agent，拿草稿逐句回 Figma 比對，找出沒有依據或寫錯的地方。
4. **上稿（選用）**：把草稿貼到 Notion 或 Confluence，做成兩欄版面、上傳圖片、加上頁內連結，重新載入後再檢查一次。

Markdown 草稿是正本，Notion／Confluence 都是從它貼出去的。

### 三條規矩

- **有依據**：每一句規格都指得回 Figma 的某個節點。Figma 沒寫的標「未定義」，矛盾或看不出來的標「待確認」，不用常識補。
- **唯讀**：只讀 Figma，不改設計檔。
- **不自驗**：寫的 agent 和驗的 agent 不是同一個。

Figma 裡完全找不到的東西會列成一份 `待補清單.md`。你補上文字或競品截圖後，輸入 `/prd-from-figma 補充` 併回草稿。競品截圖只當參考圖並標明「競品參考，非本產品設計」，規格只收你自己寫的文字。

## 安裝

需要 Node.js 18 以上。

```bash
npx github:NightZhe/prd-to-NotionOrConfluence
```

這會把 skill 複製到 `~/.claude/skills/prd-from-figma/`，所有專案都能用。裝完重新開一個 Claude Code session。

| 想做的事 | 指令 |
|---|---|
| 只裝在目前專案（`.claude/skills/`） | `npx github:NightZhe/prd-to-NotionOrConfluence --project` |
| 更新到新版（覆蓋） | `npx github:NightZhe/prd-to-NotionOrConfluence --force` |
| 移除 | `npx github:NightZhe/prd-to-NotionOrConfluence --uninstall` |

不想用 npx 也可以：下載這個 repo，把 `skill/prd-from-figma/` 整個資料夾複製到 `~/.claude/skills/`。

## 需要的環境

| 項目 | 必要嗎 | 用途 |
|---|---|---|
| Claude Code（桌面版或 CLI） | 必要 | 執行 skill |
| Figma 外掛（已登入，對該檔有讀取權限） | 必要 | 讀設計稿與 SPEC、截圖 |
| Python 3 | 必要 | 格式檢查（每一步的完成條件） |
| `curl` | 必要 | 下載 Figma 截圖（macOS／Linux 內建；Windows 未測試） |
| Pillow（`pip install pillow`） | 選用 | 截圖裁切與加框編號。沒有的話圖不裁切，改用文字描述位置 |
| Claude in Chrome 外掛 | 選用 | 上稿到 Notion／Confluence。沒有的話只交付 Markdown 草稿 |

## 產出

```
docs/prd/
  00-總覽.md
  01-<功能名>.md …
  images/
  待補清單.md
  驗收報告/review-NN.md
```

每個功能頁的章節固定：需求改動 Log → 文件超連結 → 背景 → 產品價值 → wireframe → 功能架構圖 → 邏輯流程圖 → page flow → Spec 規範（左圖右說明）→ 不在本文件範圍 → 待確認事項。
完整格式見 [`skill/prd-from-figma/FORMAT.md`](skill/prd-from-figma/FORMAT.md)，範例見 [`skill/prd-from-figma/examples/01-範例登入.md`](skill/prd-from-figma/examples/01-範例登入.md)（內容虛構）。

## 使用前要知道的限制

- **Figma 額度**：每個功能頁大約用 20～30 次 Figma 呼叫（經驗值）。額度依 Figma 帳號方案而定，頁數多時可能要分幾天做。
- **上稿是操作網頁完成的**，Notion 或 Confluence 改版後可能失效。失效時草稿仍然可用。
- **Notion**：在網頁版、英文介面下實測過。
- **Confluence**：只在雲端版（`*.atlassian.net`）的「即時文件」實測過。自架版與一般頁面（要按發佈的那種）沒有測過。
- **Confluence 不會把 mermaid 畫成圖**，流程圖會以程式碼區塊呈現。
- 假設 Figma 檔裡有手機畫面（寬 390 或 375）與表格形式的 SPEC。結構差很多的檔案，抽出來的文字可能不完整。
- 只在 macOS 上用過。
- skill 的說明文件是繁體中文，產出的 PRD 也是繁體中文（Figma 上的文案照原字）。

## 資料去哪裡

這個套件本身只是一組說明文件與腳本，不會把資料傳到任何地方。Figma 的內容由你自己的 Claude Code session 讀取；上稿是在你自己的瀏覽器、用你自己的帳號進行。

## 資料夾內容

```
bin/install.js               安裝程式
skill/prd-from-figma/
  SKILL.md                   主流程
  FORMAT.md                  PRD 格式
  WRITER-BRIEF.md            給寫草稿的 agent
  REVIEW-BRIEF.md            給驗收的 agent
  SUPPLEMENT.md              補充模式
  PUBLISH*.md                上稿到 Notion／Confluence
  templates/                 空白骨架
  examples/                  虛構的範例頁
  scripts/                   截圖標記、格式檢查、Figma 抽字與讀畫面、上稿腳本
```

## 授權

[MIT](LICENSE)
