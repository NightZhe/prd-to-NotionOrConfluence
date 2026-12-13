# 上稿：把草稿貼到 Notion 或 Confluence

上稿是用使用者的 Chrome（Claude in Chrome 外掛，工具名 `mcp__claude-in-chrome__*`）操作網頁完成的。沒有這個外掛就不上稿：交付 Markdown 草稿，並在回報講明。

平台做法各自一份，只讀使用者選的那一份：

- Notion → `PUBLISH-NOTION.md`
- Confluence → `PUBLISH-CONFLUENCE.md`

## 兩個平台共通的規矩

1. **只新增，不動既有內容**。只在使用者指定的上層頁面底下建新頁，只往自己剛建的空白頁貼內容。使用者原有的頁面除了多出這些子頁的連結之外保持原樣。
2. **登入留給使用者**。看到登入頁就停下來，請使用者自己登入後再繼續。
3. **檔案走暫存 input**。網頁上的「上傳檔案」按鈕會開系統檔案視窗，改走這條路：
   - 用 `javascript_tool` 執行下面這段，在頁面加一個暫存 input：
     ```js
     document.getElementById('__prd_files')?.remove();
     const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.id = '__prd_files';
     i.setAttribute('aria-label', 'prd image staging input');
     i.style.cssText = 'position:fixed;bottom:4px;left:4px;z-index:99999;opacity:0.01;width:20px;height:20px';
     document.body.appendChild(i); 'staged'
     ```
   - `find`「prd image staging input」拿到 ref → `file_upload` 把上稿腳本（`.js`）、該頁草稿（`.md`）、該頁的圖一次送進去。一次合計 10 MB 以內。`file_upload` 只能讀這個 session 工作資料夾內的檔案：技能資料夾讀不到時，先把腳本複製到輸出資料夾的 `_publish/` 再送。
   - 載入腳本：`const f = [...document.getElementById('__prd_files').files].find(x => x.name.endsWith('-builder.js')); (0, eval)(await f.text());`
   - 草稿內容從檔案直接進頁面，不經過你重打。
4. **每個破壞性按鍵前都有檢查**。腳本的函式遇到不符預期的狀態會 throw，`browser_batch` 會跟著停。停了就先截圖看頁面現況，補做或修正後再往下，不要整批重跑。
5. **座標要換算**。點擊座標 = CSS 像素 × (截圖寬 ÷ `window.innerWidth`)。縮小倍率的截圖，先換回全尺寸座標再點。
6. **一個 `browser_batch` 約 100 個動作以內**。更長的拆成幾批（例如前 8 組、後 8 組、連結）。
7. **以重新載入後的驗收為準**。貼完後真正重新載入頁面（換到別頁再回來，確認腳本的全域物件消失），重傳腳本與草稿，跑 `verify()`。驗收結果不乾淨的頁面，回報時逐項列出，不寫成「已完成」。

## 上稿順序

先建總覽頁與所有功能頁的空殼（只有標題），再逐頁貼內容。功能頁都驗收過後，最後貼總覽頁。

## 回報

每頁一列：頁面網址｜`verify()` 的句數（`expected`）與缺漏數（`missing`）｜左圖右說明組數｜圖片載入數（`imagesLoaded`／`images`）｜交叉引用連結數｜沒做到或沒驗到的事。數字都從 `verify()` 的回傳值抄。
