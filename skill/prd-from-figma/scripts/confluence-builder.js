// Confluence 上稿輔助（雲端版新編輯器；在頁面內用 javascript_tool 執行）。只往「空白頁」貼內容。
// 操作順序寫在 PUBLISH-CONFLUENCE.md。每個函式遇到不符預期的狀態都會 throw，讓 browser_batch 停下來。
(() => {
  const C = (window.C = window.C || {});
  C.W = (ms) => new Promise((r) => setTimeout(r, ms));
  C.F = C.F || {}; C.MD = C.MD || {};
  C.ed = () => { const e = document.querySelector('.ProseMirror'); if (!e) throw new Error('NO EDITOR (頁面不在編輯狀態)'); return e; };
  const STRUCT = 'h1,h2,h3,h4,h5,h6,table,li,pre,blockquote,[data-layout-section],img:not(.ProseMirror-separator)';

  // ---- 檔案：建暫存 input → file_upload 送 builder、草稿 .md、該頁的圖 → load ----
  C.stage = () => {
    document.getElementById('__prd_files')?.remove();
    const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.id = '__prd_files';
    i.setAttribute('aria-label', 'prd image staging input');
    i.style.cssText = 'position:fixed;bottom:4px;left:4px;z-index:99999;opacity:0.01;width:20px;height:20px';
    document.body.appendChild(i); return 'staged';
  };
  C.load = async () => {
    const i = document.getElementById('__prd_files'); if (!i) throw new Error('NO STAGING INPUT');
    const names = [];
    for (const f of Array.from(i.files)) { names.push(f.name); if (/\.md$|\.js$/.test(f.name)) C.MD[f.name] = await f.text(); else C.F[f.name] = f; }
    i.remove(); return names;
  };

  // ---- 解析草稿：左圖右說明 → %%COL-n%%，獨立圖 → %%IMG-n%%，交叉引用 → 純文字（另記在 P.refs）----
  C.parse = (name) => {
    let md = C.MD[name]; if (!md) throw new Error('NO MD ' + name);
    const P = (C.P = { name, cols: [], imgs: [], refs: [], title: '' });
    md = md.replace(/\r/g, '');
    md = md.replace(/^# (.+)\n/, (m, t) => { P.title = t.trim(); return ''; });
    const ref = (s) => s.replace(/\[([^\]]+)\]\(#([^)]+)\)/g, (m, t, a) => { P.refs.push({ text: t, target: a }); return t; });
    md = md.replace(/<table>([\s\S]*?)<\/table>/g, (m, body) => {
      const out = [];
      const rest = body.replace(/<tr><td[^>]*>\s*!\[[^\]]*\]\(images\/([^)\s]+)\)\s*<\/td><td[^>]*>([\s\S]*?)<\/td><\/tr>/g, (mm, img, right) => {
        P.cols.push({ img, right: ref(right.trim()) }); out.push('%%COL-' + (P.cols.length - 1) + '%%'); return '';
      });
      if (rest.trim()) throw new Error('UNPARSED TABLE BODY: ' + rest.trim().slice(0, 120));
      return '\n' + out.join('\n\n') + '\n';
    });
    md = md.replace(/^!\[[^\]]*\]\(images\/([^)\s]+)\)\s*$/gm, (m, img) => { P.imgs.push(img); return '\n%%IMG-' + (P.imgs.length - 1) + '%%\n'; });
    md = ref(md);
    if (/<\/?(table|tr|td)\b/.test(md)) throw new Error('LEFTOVER HTML');
    // Confluence 的 Markdown 貼上：連結文字含空白、且連結前面緊貼其他字時不會轉成連結（實測）。前面補一個空白就會轉。
    const sp = (t) => t.replace(/([^\s|])(\[[^\]]+\]\(https?:)/g, '$1 $2');
    P.cols.forEach((c) => { c.right = sp(c.right); });
    P.main = sp(md).replace(/\n{3,}/g, '\n\n').trim();
    const need = [...P.cols.map((c) => c.img), ...P.imgs];
    return { title: P.title, cols: P.cols.length, imgs: P.imgs.length, refs: P.refs.map((r) => r.text + '→' + r.target), missingFiles: need.filter((n) => !C.F[n]), mainLen: P.main.length };
  };

  // ---- 貼上：對編輯器派送合成 paste 事件（文字走 Markdown 轉換，檔案走圖片上傳）----
  const caretEl = () => { const n = getSelection().anchorNode; return n && (n.nodeType === 1 ? n : n.parentElement); };
  const focused = () => { const ed = C.ed(); const a = document.activeElement; if (!(a === ed || ed.contains(a))) throw new Error('EDITOR NOT FOCUSED: ' + a.tagName); return ed; };
  C.pasteText = (text) => { const dt = new DataTransfer(); dt.setData('text/plain', text); focused().dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); };
  C.pasteFile = async (name) => {
    const f = C.F[name]; if (!f) throw new Error('NO FILE ' + name);
    const dt = new DataTransfer(); dt.items.add(new File([await f.arrayBuffer()], f.name, { type: f.type || 'image/png' }));
    focused().dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  };
  const caretInto = async (el, atEnd) => {
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(!atEnd);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); C.ed().focus(); await C.W(400);
  };

  // 頁面必須是空的才貼正文（先用真實點擊把游標放進正文）
  C.pasteMain = async () => {
    const ed = focused();
    const n = ed.querySelectorAll(STRUCT).length; if (n) throw new Error('PAGE NOT EMPTY: ' + n + ' blocks');
    if (ed.children.length > 1) throw new Error('PAGE NOT EMPTY: ' + ed.children.length + ' paragraphs');
    C.pasteText(C.P.main); await C.W(3000);
    return { headings: ed.querySelectorAll('h2,h3,h4').length, tables: ed.querySelectorAll('table').length, placeholders: (ed.innerText.match(/%%(COL|IMG)-\d+%%/g) || []).length };
  };

  // 選取佔位字（之後按真實的 Backspace 清掉）
  C.sel = async (ph) => {
    const ed = C.ed(); const ps = Array.from(ed.querySelectorAll('p')).filter((p) => p.textContent.trim() === ph);
    if (ps.length !== 1) throw new Error('PLACEHOLDER COUNT ' + ps.length + ' for ' + ph);
    if (ps[0].closest('[data-layout-column], td, th')) throw new Error('PLACEHOLDER INSIDE A CONTAINER ' + ph);
    ps[0].scrollIntoView({ block: 'center' });
    const r = document.createRange(); r.selectNodeContents(ps[0]); const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed.focus(); await C.W(400);
    if (getSelection().toString().trim() !== ph) throw new Error('SEL MISMATCH ' + getSelection().toString());
    C.cur = ph; return 'selected ' + ph;
  };
  // Backspace 之後：游標要在頂層的空段落
  C.empty = async () => {
    await C.W(300); const el = caretEl(); const p = el && el.closest('p');
    if (!p || p.textContent.replace(/[​-‍﻿]/g, '').trim() !== '' || p.closest('[data-layout-column], td, th')) throw new Error('NOT AN EMPTY TOP-LEVEL PARAGRAPH after clearing ' + C.cur);
    return 'empty ok';
  };
  // 打完 /layout 之後：確認快速插入選單開著，而且第一個選項是兩欄版面（之後按 Enter）
  C.menu = async () => {
    for (let g = 0; g < 20; g++) {
      const opts = Array.from(document.querySelectorAll('[role="listbox"] [role="option"], [role="option"]')).map((o) => o.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean);
      if (opts.length) { if (/^2\s*(欄|栏|column)/i.test(opts[0])) return 'menu ok: ' + opts[0].slice(0, 20); throw new Error('FIRST OPTION IS NOT 2 COLUMNS: ' + opts[0].slice(0, 30)); }
      await C.W(150);
    }
    throw new Error('LAYOUT MENU NOT OPEN');
  };
  // 兩欄版面建好後：左欄貼圖 → 右欄貼說明 → 改成「左窄右寬」
  C.fillCol = async (n) => {
    await C.W(900); const ed = C.ed(); const el = caretEl(); const sec = el && el.closest('[data-layout-section]');
    if (!sec) throw new Error('CARET NOT IN LAYOUT for COL-' + n);
    const cols = () => Array.from(sec.querySelectorAll('[data-layout-column]'));
    if (cols().length !== 2) throw new Error('COLUMNS ' + cols().length);
    if (!cols()[0].contains(el) || cols()[0].querySelectorAll(STRUCT).length) throw new Error('CARET NOT IN EMPTY LEFT COLUMN');
    const c = C.P.cols[n]; await C.pasteFile(c.img);
    let ok = false; for (let g = 0; g < 60; g++) { await C.W(500); const im = cols()[0].querySelector('img:not(.ProseMirror-separator)'); if (im && im.complete && im.naturalWidth > 0) { ok = true; break; } }
    if (!ok) throw new Error('IMAGE NOT INSERTED ' + c.img);
    await C.W(800);
    const rp = cols()[1].querySelector('p'); if (!rp || cols()[1].querySelectorAll(STRUCT).length) throw new Error('RIGHT COLUMN NOT EMPTY');
    await caretInto(rp, false);
    if (!cols()[1].contains(caretEl())) throw new Error('CARET NOT IN RIGHT COLUMN');
    C.pasteText(c.right); await C.W(2500);
    const btn = Array.from(document.querySelectorAll('button')).find((b) => /左側邊欄|左侧边栏|left sidebar/i.test(b.getAttribute('aria-label') || ''));
    if (btn) { btn.click(); await C.W(800); }
    const w = cols().map((x) => Math.round(x.getBoundingClientRect().width));
    return { col: n, img: c.img, leftImgs: cols()[0].querySelectorAll('img:not(.ProseMirror-separator)').length, rightTables: cols()[1].querySelectorAll('table').length, widths: w, sidebarLayout: !!btn };
  };
  // 獨立圖：佔位字清掉後直接貼圖
  C.fillImg = async (n) => {
    await C.empty(); const ed = C.ed(); const before = ed.querySelectorAll('img:not(.ProseMirror-separator)').length;
    await C.pasteFile(C.P.imgs[n]);
    for (let g = 0; g < 60; g++) { await C.W(500); if (ed.querySelectorAll('img:not(.ProseMirror-separator)').length > before) return { img: C.P.imgs[n] }; }
    throw new Error('IMAGE NOT INSERTED ' + C.P.imgs[n]);
  };

  // ---- 頁內交叉引用：選文字 → cmd+K → 填「本頁網址#標題文字（空白換成 -）」→ Enter ----
  C.anchor = (target) => {
    const h = Array.from(C.ed().querySelectorAll('h2,h3,h4,h5,h6')).map((x) => x.textContent.replace(/[​-‍﻿]/g, '').trim()).filter((t) => t === target || t.startsWith(target + ' '));
    if (h.length !== 1) throw new Error('HEADING COUNT ' + h.length + ' for ' + target);
    return location.origin + location.pathname + '#' + h[0].replace(/\s+/g, '-');
  };
  C.ref = async (target) => {
    const texts = Array.from(new Set(C.P.refs.filter((r) => r.target === target).map((r) => r.text))).sort((a, b) => b.length - a.length);
    if (!texts.length) throw new Error('NO REF FOR ' + target);
    const ed = C.ed(); const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); let tn; let hit = null;
    while (!hit && (tn = w.nextNode())) { if (tn.parentElement.closest('a, pre, h1, h2, h3, h4, h5, h6')) continue; for (const t of texts) { const i = tn.data.indexOf(t); if (i >= 0) { hit = { tn, i, t }; break; } } }
    if (!hit) throw new Error('NO UNLINKED REF FOR ' + target);
    hit.tn.parentElement.scrollIntoView({ block: 'center' });
    const r = document.createRange(); r.setStart(hit.tn, hit.i); r.setEnd(hit.tn, hit.i + hit.t.length);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); ed.focus(); await C.W(500);
    if (getSelection().toString() !== hit.t) throw new Error('REF SEL ' + getSelection().toString());
    return { sel: hit.t };
  };
  // cmd+K 之後：確認焦點在連結輸入框且是空的，填入錨點網址（之後按 Enter）
  C.linkType = async (target) => {
    let a; for (let g = 0; g < 20; g++) { a = document.activeElement; if (a && a.tagName === 'INPUT' && (/link/i.test(a.getAttribute('data-testid') || '') || /link|連結|链接/i.test(a.placeholder || ''))) break; a = null; await C.W(150); }
    if (!a) throw new Error('NOT LINK INPUT: ' + document.activeElement.tagName);
    if (a.value) throw new Error('LINK INPUT NOT EMPTY');
    const url = C.anchor(target); document.execCommand('insertText', false, url); await C.W(500);
    if (a.value !== url) throw new Error('LINK VALUE MISMATCH ' + String(a.value).length + ' vs ' + url.length);
    return 'link typed for ' + target;
  };

  // ---- 驗收：重新載入、重傳檔案後執行 ----
  const norm = (t) => t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1').replace(/\*\*/g, '').replace(/`/g, '').replace(/[\s​-‍﻿]+/g, '');
  C.expect = (name) => {
    const out = []; let code = false;
    for (const line of C.MD[name].replace(/\r/g, '').split('\n')) {
      let s = line.trim();
      if (s.startsWith('```')) { code = !code; continue; }
      if (code || !s || s.startsWith('<') || s.startsWith('![') || /^# /.test(s)) continue;
      if (s.startsWith('>')) s = s.replace(/^>\s*/, '');
      if (s.startsWith('|')) { if (/^\|[\s\-:|]+\|$/.test(s)) continue; s.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()).filter(Boolean).forEach((c) => out.push(c)); continue; }
      s = s.replace(/^#{2,6}\s+/, '').replace(/^(-|\*|\d+\.)\s+/, ''); if (s) out.push(s);
    }
    return out.filter((t) => norm(t));
  };
  C.verify = async (name) => {
    const ed = C.ed(); const all = norm(ed.innerText); const exp = C.expect(name);
    const missing = exp.filter((t) => !all.includes(norm(t)));
    const secs = Array.from(ed.querySelectorAll('[data-layout-section]')).map((s) => { const c = Array.from(s.querySelectorAll('[data-layout-column]')); const im = c[0] ? Array.from(c[0].querySelectorAll('img:not(.ProseMirror-separator)')) : []; return c.length === 2 && im.length === 1 && im[0].complete && im[0].naturalWidth > 0 && c[1].querySelectorAll('table').length === 1; });
    const imgs = Array.from(ed.querySelectorAll('img:not(.ProseMirror-separator)'));
    const links = Array.from(ed.querySelectorAll('a')).filter((a) => (a.getAttribute('href') || '').includes('#')).map((a) => a.innerText + '→' + decodeURIComponent(a.getAttribute('href').split('#')[1]).slice(0, 12));
    return { expected: exp.length, missing: missing.map((t) => t.slice(0, 50)), layouts: secs.length, badLayouts: secs.filter((x) => !x).length, images: imgs.length, imagesLoaded: imgs.filter((i) => i.complete && i.naturalWidth > 0).length, codeBlocks: ed.querySelectorAll('.code-block').length, rawMarkdown: (ed.innerText.match(/\]\(https?:|\*\*[^*\n]+\*\*/g) || []).map((x) => x.slice(0, 20)), anchorLinks: links, leftoverPlaceholders: ed.innerText.match(/%%(COL|IMG)-\d+%%/g) || [] };
  };
  return 'confluence builder ready';
})();
