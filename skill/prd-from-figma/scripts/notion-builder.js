// Notion 建頁輔助（在 Notion 頁面的 console／javascript_tool 內執行）。只新增內容，不改既有頁面。
// 流程：stage() 建暫存 input → file_upload 送 .md 與圖 → await B.load() → B.parse('xx.md')
//      → 游標放在新頁正文第一個空 block → await B.pasteMain() → 逐一處理佔位字（見 notes）。
(() => {
  const B = (window.B = window.B || {});
  B.W = (ms) => new Promise((r) => setTimeout(r, ms));
  B.sc = () => Array.from(document.querySelectorAll('.notion-scroller')).sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
  B.F = B.F || {}; B.MD = B.MD || {};
  B.stage = () => {
    document.getElementById('__prd_files')?.remove();
    const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.id = '__prd_files';
    i.setAttribute('aria-label', 'prd image staging input');
    i.style.cssText = 'position:fixed;top:4px;left:4px;z-index:99999;opacity:0.01;width:20px;height:20px';
    document.body.appendChild(i); return 'staged';
  };
  B.load = async () => {
    const i = document.getElementById('__prd_files'); if (!i) throw new Error('NO STAGING INPUT');
    const names = [];
    for (const f of Array.from(i.files)) { names.push(f.name); if (/\.md$|\.js$/.test(f.name)) B.MD[f.name] = await f.text(); else B.F[f.name] = f; }
    i.remove(); return names;
  };
  B.parse = (name) => {
    let md = B.MD[name]; if (!md) throw new Error('NO MD ' + name);
    const P = (B.P = { name, cols: [], imgs: [], refs: [], title: '' });
    md = md.replace(/\r/g, '');
    md = md.replace(/^# (.+)\n/, (m, t) => { P.title = t.trim(); return ''; });
    const ref = (s) => s.replace(/\[([^\]]+)\]\(#([^)]+)\)/g, (m, t, a) => { P.refs.push({ text: t, target: a }); return t; });
    md = md.replace(/<table>([\s\S]*?)<\/table>/g, (m, body) => {
      const out = []; let rest = body;
      rest = rest.replace(/<tr><td[^>]*>\s*!\[[^\]]*\]\(images\/([^)\s]+)\)\s*<\/td><td[^>]*>([\s\S]*?)<\/td><\/tr>/g, (mm, img, right) => {
        P.cols.push({ img, right: ref(right.trim()) }); out.push('%%COL-' + (P.cols.length - 1) + '%%'); return '';
      });
      if (rest.trim()) throw new Error('UNPARSED TABLE BODY: ' + rest.trim().slice(0, 120));
      return '\n' + out.join('\n\n') + '\n';
    });
    md = md.replace(/^!\[[^\]]*\]\(images\/([^)\s]+)\)\s*$/gm, (m, img) => { P.imgs.push(img); return '\n%%IMG-' + (P.imgs.length - 1) + '%%\n'; }); // 前後留空行，避免和圖下說明併成同一段
    md = ref(md);
    if (/<\/?(table|tr|td)\b/.test(md)) throw new Error('LEFTOVER HTML');
    if (/<br/i.test(B.MD[name])) throw new Error('HAS <br>');
    P.main = md.replace(/\n{3,}/g, '\n\n').trim();
    const need = [...P.cols.map((c) => c.img), ...P.imgs];
    return { title: P.title, cols: P.cols.length, imgs: P.imgs.length, refs: P.refs.map((r) => r.text + '→' + r.target), missingFiles: need.filter((n) => !B.F[n]), mainLen: P.main.length };
  };
  B.paste = (text) => {
    const dt = new DataTransfer(); dt.setData('text/plain', text);
    const el = document.activeElement; if (!el || !el.isContentEditable) throw new Error('ACTIVE ELEMENT NOT EDITABLE: ' + (el && el.tagName));
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); return 'pasted ' + text.length;
  };
  B.pasteImg = (name) => {
    const f = B.F[name]; if (!f) throw new Error('NO FILE ' + name);
    const dt = new DataTransfer(); dt.items.add(f);
    const el = document.activeElement; if (!el) throw new Error('NO ACTIVE ELEMENT');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); return 'pasted image ' + name;
  };
  B.caretBlock = () => { const s = getSelection(); const n = s.anchorNode; const el = n && (n.nodeType === 1 ? n : n.parentElement); return el && el.closest('[data-block-id]'); };
  // 確認游標在本頁正文的空 block（非標題、非欄位內）才貼正文
  B.pasteMain = async () => {
    const b = B.caretBlock(); if (!b) throw new Error('NO CARET BLOCK');
    if (!/notion-text-block/.test(b.className) || b.innerText.trim() !== '') throw new Error('CARET NOT IN EMPTY TEXT BLOCK: ' + b.className + ' / ' + b.innerText.slice(0, 40));
    if (!B.sc().contains(b)) throw new Error('CARET OUTSIDE PAGE');
    B.paste(B.P.main); await B.W(4000);
    return { leaves: B.sc().querySelectorAll('[data-content-editable-leaf]').length, height: B.sc().scrollHeight };
  };
  B.findLeaf = async (text) => {
    const sc = B.sc(); const look = () => Array.from(sc.querySelectorAll('[data-content-editable-leaf]')).filter((l) => l.innerText.trim() === text);
    let ls = look();
    if (!ls.length) { sc.scrollTop = 0; await B.W(400); for (let g = 0; g < 200; g++) { ls = look(); if (ls.length) break; if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 5) break; sc.scrollTop += 600; await B.W(250); } }
    if (ls.length !== 1) throw new Error('LEAF COUNT ' + ls.length + ' for ' + text);
    ls[0].scrollIntoView({ block: 'center' }); await B.W(400);
    ls = look(); if (ls.length !== 1) throw new Error('LEAF LOST ' + text); return ls[0];
  };
  // 選取佔位字（之後按 Backspace 清掉）
  B.sel = async (ph) => {
    const leaf = await B.findLeaf(ph); leaf.focus();
    const rg = document.createRange(); rg.selectNodeContents(leaf); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); await B.W(250);
    if (getSelection().toString().trim() !== ph) throw new Error('SEL MISMATCH ' + getSelection().toString());
    B.cur = ph; return 'selected ' + ph;
  };
  // 佔位字清掉後確認游標在空 block（打 /2 columns 之前）
  B.empty = async () => { await B.W(300); const b = B.caretBlock(); if (!b || b.innerText.trim() !== '' || !/notion-text-block/.test(b.className)) throw new Error('NOT EMPTY TEXT BLOCK after clearing ' + B.cur + ': ' + (b && b.className + '/' + b.innerText.slice(0, 30))); return 'empty ok'; };
  // /2 columns 建好後：游標應在左欄空 block → 貼圖 → 右欄貼說明
  B.fillCol = async (n) => {
    await B.W(700);
    const b = B.caretBlock(); const cl = b && b.closest('.notion-column_list-block');
    if (!cl) throw new Error('CARET NOT IN COLUMN LIST for COL-' + n);
    const cols = Array.from(cl.querySelectorAll('.notion-column-block')); if (cols.length !== 2) throw new Error('COLUMNS ' + cols.length);
    if (!cols[0].contains(b) || b.innerText.trim() !== '') throw new Error('CARET NOT IN EMPTY LEFT COLUMN');
    const c = B.P.cols[n]; B.pasteImg(c.img);
    let ok = false; for (let g = 0; g < 40; g++) { await B.W(500); if (cols[0].querySelector('.notion-image-block img')) { ok = true; break; } }
    if (!ok) throw new Error('IMAGE NOT INSERTED ' + c.img);
    await B.W(1200);
    const leaf = Array.from(cols[1].querySelectorAll('[data-content-editable-leaf]')).find((l) => l.innerText.trim() === '');
    if (!leaf) throw new Error('NO EMPTY LEAF IN RIGHT COLUMN');
    leaf.focus(); const rg = document.createRange(); rg.selectNodeContents(leaf); rg.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); await B.W(300);
    const rb = B.caretBlock(); if (!rb || !cols[1].contains(rb)) throw new Error('CARET NOT IN RIGHT COLUMN');
    B.paste(c.right); await B.W(2500);
    return { col: n, img: c.img, leftImgs: cols[0].querySelectorAll('.notion-image-block').length, rightTables: cols[1].querySelectorAll('table').length, rightLeaves: cols[1].querySelectorAll('[data-content-editable-leaf]').length };
  };
  B.fillImg = async (n) => {
    await B.W(300); const b = B.caretBlock(); if (!b || b.innerText.trim() !== '') throw new Error('NOT EMPTY for IMG-' + n);
    // 只認「貼上前不存在、而且出現在游標附近」的圖片區塊：頁面是虛擬捲動，別處的圖載入或卸載不算
    const sc = B.sc(); const ids = () => Array.from(sc.querySelectorAll('.notion-image-block[data-block-id]'));
    const before = new Set(ids().map((x) => x.dataset.blockId)); const top = b.getBoundingClientRect().top + sc.scrollTop;
    B.pasteImg(B.P.imgs[n]);
    let hit = null; for (let g = 0; g < 40 && !hit; g++) { await B.W(500); hit = ids().find((x) => !before.has(x.dataset.blockId) && Math.abs(x.getBoundingClientRect().top + sc.scrollTop - top) < 400); }
    if (!hit) throw new Error('IMAGE NOT INSERTED ' + B.P.imgs[n]);
    await B.W(2500); return { img: B.P.imgs[n], inserted: true };
  };
  // 驗收：重新整理後，邊捲邊收文字 hash，與草稿逐句比對
  const norm = (t) => t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1').replace(/\*\*/g, '').replace(/`/g, '').replace(/\s+/g, '');
  const hash = (t) => { let x = 0x811c9dc5; for (const ch of t) { x ^= ch.codePointAt(0); x = Math.imul(x, 0x01000193) >>> 0; } return x.toString(36); };
  B.expect = (name) => {
    const out = []; let code = false; let quote = '';
    const flush = () => { if (quote) { out.push(quote); quote = ''; } };
    for (const line of B.MD[name].replace(/\r/g, '').split('\n')) {
      let s = line.trim();
      if (s.startsWith('>')) { quote += s.replace(/^>\s*/, ''); continue; }
      flush();
      if (s.startsWith('```')) { code = !code; continue; }
      if (code || !s || s.startsWith('<') || s.startsWith('![')) continue;
      if (/^# /.test(s)) continue; // 頁面標題另外設定
      if (s.startsWith('|')) { if (/^\|[\s\-:|]+\|$/.test(s)) continue; s.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()).filter(Boolean).forEach((c) => out.push(c)); continue; }
      if (/^#{2,6}\s+/.test(s)) { out.push(s.replace(/^#{2,6}\s+/, '')); continue; }
      s = s.replace(/^(-|\*|\d+\.)\s+/, ''); if (s) out.push(s);
    }
    flush();
    return out.filter((t) => norm(t));
  };
  B.verify = async (name) => {
    const sc = B.sc(); const hs = new Set(); const heads = new Map(); const cls = new Map(); const merm = new Set(); const links = new Set(); const phs = new Set(); const pics = new Map();
    sc.scrollTop = 0; await B.W(800);
    for (let g = 0; g < 300; g++) {
      sc.querySelectorAll('[data-content-editable-leaf]').forEach((l) => { const t = norm(l.innerText); if (t) hs.add(hash(t)); if (/%%(COL|IMG)-\d+%%/.test(l.innerText)) phs.add(l.innerText.trim()); });
      sc.querySelectorAll('.notion-header-block, .notion-sub_header-block, .notion-sub_sub_header-block').forEach((b) => heads.set(b.dataset.blockId, b.innerText.trim()));
      // 同一個區塊裡的第幾個連結也算進 key：同一頁兩處都寫「見 5-2」要算兩個
      sc.querySelectorAll('[data-block-id]').forEach((b) => { let k = 0; b.querySelectorAll('a[href*="#"]').forEach((a) => { if (a.closest('[data-block-id]') !== b) return; links.add(a.innerText + '→' + a.getAttribute('href').split('#')[1].slice(-6) + '@' + b.dataset.blockId.slice(-6) + '.' + (k++)); }); });
      sc.querySelectorAll('.notion-image-block').forEach((b) => { const im = b.querySelector('img'); const okImg = !!(im && im.complete && im.naturalWidth > 0); pics.set(b.dataset.blockId, pics.get(b.dataset.blockId) || okImg); });
      sc.querySelectorAll('.notion-column_list-block').forEach((c) => { const im = Array.from(c.querySelectorAll('.notion-image-block img')); const p = cls.get(c.dataset.blockId) || { imgs: 0, loaded: 0 }; cls.set(c.dataset.blockId, { cols: c.querySelectorAll('.notion-column-block').length, imgs: Math.max(p.imgs, c.querySelectorAll('.notion-image-block').length), loaded: Math.max(p.loaded, im.filter((i) => i.complete && i.naturalWidth > 0).length), tables: c.querySelectorAll('table').length }); });
      sc.querySelectorAll('.notion-code-block svg').forEach((s) => { const b = s.closest('[data-block-id]'); if (b && s.getBoundingClientRect().width > 100) merm.add(b.dataset.blockId); });
      if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 5) break; sc.scrollTop += 600; await B.W(300);
    }
    const exp = B.expect(name); const missing = exp.filter((t) => !hs.has(hash(norm(t))));
    const bad = Array.from(cls.values()).filter((c) => c.cols !== 2 || c.imgs !== 1 || c.loaded !== 1 || c.tables !== 1).length;
    return { expected: exp.length, missing: missing.map((t) => t.slice(0, 50)), headings: heads.size, columnLists: cls.size, badColumnLists: bad, mermaid: merm.size, images: pics.size, imagesLoaded: Array.from(pics.values()).filter(Boolean).length, links: Array.from(links), leftoverPlaceholders: Array.from(phs) };
  };
  // ---- 2026-12-06 補：兩欄選單檢查、錨點連結 ----
  // 打完 /2 columns 後確認選單真的開了才按 Enter
  B.menu = async () => { for (let g = 0; g < 20; g++) { const t = document.body.innerText; if (t.includes('Filtered results') && t.includes('2 columns')) return 'menu ok'; await B.W(150); } throw new Error('COLUMN MENU NOT OPEN'); };
  // 新頁：游標放到標題尾端（之後按 Enter 進正文第一個空 block）
  B.titleEnd = async (expect) => {
    const h = B.sc().querySelector('h1'); if (!h || h.innerText.trim() !== expect) throw new Error('TITLE ' + (h && h.innerText));
    if (B.sc().querySelectorAll('[data-block-id]').length > 2) throw new Error('PAGE NOT EMPTY');
    const leaf = h.matches('[contenteditable]') ? h : (h.querySelector('[contenteditable="true"]') || h.closest('[contenteditable="true"]'));
    leaf.focus(); const rg = document.createRange(); rg.selectNodeContents(h); rg.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); await B.W(300); return 'caret at title end';
  };
  // 小節標題（5-x）→ block id（無 dash）
  B.heads = async () => {
    const sc = B.sc(); const m = {}; sc.scrollTop = 0; await B.W(500);
    for (let g = 0; g < 300; g++) {
      sc.querySelectorAll('[class*="header"][data-block-id]').forEach((b) => { const k = (b.innerText.trim().match(/^(5-\d+)\s/) || [])[1]; if (k) m[k] = b.dataset.blockId.replace(/-/g, ''); });
      if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 5) break; sc.scrollTop += 600; await B.W(250);
    }
    B.H = m; return m;
  };
  // 表格儲存格要先「點」過才算進入編輯；合成滑鼠事件即可（實測 Notion 會吃）
  B.synthClick = (el, x, y) => { for (const [type, Ctor] of [['pointerdown', PointerEvent], ['mousedown', MouseEvent], ['pointerup', PointerEvent], ['mouseup', MouseEvent], ['click', MouseEvent]]) el.dispatchEvent(new Ctor(type, { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, button: 0, buttons: type.endsWith('down') ? 1 : 0, pointerId: 1, pointerType: 'mouse', isPrimary: true, detail: 1 })); };
  // 找下一個「尚未加連結」的交叉引用文字並選起來；之後依序：cmd+K → B.linkInput() → 打網址 → B.linkReady() → Enter → Esc
  B.nextRef2 = async (target) => {
    const texts = Array.from(new Set(B.P.refs.filter((r) => r.target === target).map((r) => r.text))).sort((a, b) => b.length - a.length); if (!texts.length) throw new Error('NO REF FOR ' + target); // 長的先比，避免「同 5-1 ④」只連到「同 5-1」
    const sc = B.sc();
    const find = () => { for (const leaf of sc.querySelectorAll('[data-content-editable-leaf]')) { const w = document.createTreeWalker(leaf, NodeFilter.SHOW_TEXT); let tn; while ((tn = w.nextNode())) { if (tn.parentElement.closest('a')) continue; for (const t of texts) { const i = tn.data.indexOf(t); if (i >= 0) return { leaf, tn, i, t }; } } } return null; };
    let hit = find();
    if (!hit) { sc.scrollTop = 0; await B.W(400); for (let g = 0; g < 300; g++) { hit = find(); if (hit) break; if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 5) break; sc.scrollTop += 500; await B.W(250); } }
    if (!hit) throw new Error('NO UNLINKED REF FOR ' + target);
    hit.leaf.scrollIntoView({ block: 'center' }); await B.W(500); hit = find(); if (!hit) throw new Error('REF LOST');
    const mk = () => { const rg = document.createRange(); rg.setStart(hit.tn, hit.i); rg.setEnd(hit.tn, hit.i + hit.t.length); return rg; };
    const r = mk().getBoundingClientRect(); B.synthClick(hit.leaf, r.left + 2, r.top + r.height / 2); await B.W(400);
    hit = find(); if (!hit) throw new Error('REF LOST AFTER CLICK');
    hit.leaf.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(mk()); await B.W(300);
    if (getSelection().toString() !== hit.t) throw new Error('REF SEL ' + getSelection().toString());
    return { sel: hit.t, where: hit.leaf.closest('td') ? 'table cell' : 'block', ctx: hit.leaf.innerText.slice(0, 24) };
  };
  B.linkInput = async () => { for (let g = 0; g < 20; g++) { const a = document.activeElement; if (a && a.tagName === 'INPUT' && /Paste link/.test(a.placeholder || '')) return 'link input focused'; await B.W(150); } throw new Error('NOT LINK INPUT: ' + (document.activeElement.placeholder || document.activeElement.tagName)); };
  B.linkReady = async () => { for (let g = 0; g < 40; g++) { if (document.body.innerText.includes('Link to block')) return 'link to block ready'; await B.W(250); } throw new Error('NO LINK TO BLOCK'); };
  // cmd+K 後：確認連結輸入框有焦點 → 填入「本頁網址#小節 block id」→ 等「Link to block」出現（之後按 Enter、Esc）
  B.linkType = async (target) => {
    await B.linkInput(); const id = B.H && B.H[target]; if (!id) throw new Error('NO HEADING ID ' + target);
    const url = location.origin + location.pathname + '#' + id; document.execCommand('insertText', false, url); await B.W(300);
    if (document.activeElement.value !== url) throw new Error('LINK VALUE ' + String(document.activeElement.value).length + ' vs ' + url.length);
    return await B.linkReady();
  };
  // 加一個錨點連結的完整按鍵順序（實測：儲存格第一次 cmd+K 會開到全站搜尋，關掉後再選一次才會開連結框）：
  //   JS B.ref(t) → cmd+K → JS B.pre() → Esc → JS B.ref(t) → cmd+K → JS B.linkType(t) → Enter → Esc
  B.ref = async (t) => { await B.W(500); const r = await B.nextRef2(t); await B.W(600); if (getSelection().toString() !== r.sel) throw new Error('SEL LOST'); return r; };
  B.pre = async () => { await B.W(700); const a = document.activeElement; const ph = a.placeholder || ''; if (a.tagName !== 'INPUT' || !/Search or ask|Paste link/.test(ph)) throw new Error('UNEXPECTED AFTER CMDK: ' + a.tagName + ' ' + ph); if ((a.value || '') !== '' && /Paste link/.test(ph)) throw new Error('LINK INPUT NOT EMPTY'); return ph.slice(0, 12); };
  // 驗收用：頁內錨點連結（文字→目標小節）
  B.linkCount = async () => {
    const sc = B.sc(); const seen = new Map(); sc.scrollTop = 0; await B.W(500);
    for (let g = 0; g < 300; g++) {
      sc.querySelectorAll('a[href*="#"]').forEach((a) => { const leaf = a.closest('[data-content-editable-leaf]'); const key = (leaf ? leaf.innerText.slice(0, 40) : '') + '|' + a.innerText + '|' + a.getAttribute('href').split('#')[1]; seen.set(key, a.innerText); });
      if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 5) break; sc.scrollTop += 500; await B.W(250);
    }
    return seen.size;
  };
  return 'builder ready';
})();
