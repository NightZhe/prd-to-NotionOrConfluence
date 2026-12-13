#!/usr/bin/env python3
"""PRD 草稿格式檢查。規則的本體在 FORMAT.md，這支只檢查機器看得出來的部分。
用法：
  python3 lint.py <輸出資料夾>            檢查資料夾裡所有「兩位數字-名稱.md」的草稿，最後一行印「通過 n／共 m」；有錯時結束碼為 1
  python3 lint.py 01-登入.md 02-首頁.md   只檢查指定的檔案
  python3 lint.py --count <輸出資料夾>    印出各功能頁〈待確認事項〉的列數與合計（給總覽頁的子頁清單表用，不含 00- 總覽頁）
檔名以 00- 開頭的當成總覽頁，其餘當成功能頁。
"""
import glob, io, os, re, sys

PAGE_HEADS = ['## 需求改動Log 表', '## 文件超連結', '## 1. 背景', '## 2. 產品價值', '## 規範1. wireframe',
              '## 規範2. Funciton Flow(產品功能架構圖)', '## 規範3. Flow Chart_(全局（局部）功能邏輯圖)',
              '## 規範4 page Flow', '## 5. Sepc 規範', '### 全局屬性（ViewList）', '### 頁面功能介紹',
              '### 不在本文件範圍', '### 待確認事項']
OVERVIEW_HEADS = ['## 需求改動Log 表', '## 文件超連結', '## 1. 背景', '## 2. 產品價值', '## 3. 功能架構',
                  '## 4. 全站共用規則', '## 5. 不在本文件範圍', '## 6. 待確認事項']
VIEWLIST = ['來源（From）', '返回（Return）', '排序規則', '手勢操作', '過場動畫（Loading）',
            '判斷條件與彈跳視窗', '弱提示（Toast）', 'Loading & 錯誤處理', '備註']
MAX_GROUPS, MAX_REFS = 16, 6


def read(p):
    return io.open(p, encoding='utf-8').read().replace('\r', '')


def section(s, head):
    """回傳某個標題底下、到下一個同級或更高級標題之前的內容。"""
    k = s.find('\n' + head + '\n')
    if k < 0:
        return ''
    level = len(head) - len(head.lstrip('#'))
    rest = s[k + len(head) + 2:]
    m = re.search(r'^#{1,%d} ' % level, rest, re.M)
    return rest[:m.start()] if m else rest


def table_rows(block):
    rows = [l for l in block.split('\n') if l.strip().startswith('|')]
    return [r for r in rows[1:] if not re.match(r'^\|[\s\-:|]+\|$', r.strip())]


def open_items(s, overview):
    return len(table_rows(section(s, '## 6. 待確認事項' if overview else '### 待確認事項')))


def lint(p):
    s = read(p)
    errs = []
    base = os.path.dirname(os.path.abspath(p))
    overview = os.path.basename(p).startswith('00-')
    if not s.startswith('# '):
        errs.append('第一行不是 # 標題')
    if re.search(r'<br', s, re.I):
        errs.append('含 <br>')
    if 'mindmap' in s:
        errs.append('含 mindmap')
    groups = [0]

    def tbl(m):
        def tr(mm):
            groups[0] += 1
            blocks = [b for b in re.split(r'\n\s*\n', mm.group(2).strip()) if b.strip()]
            tables = [b for b in blocks if b.lstrip().startswith('|')]
            others = [b for b in blocks if not b.lstrip().startswith('|')]
            if len(tables) != 1 or len(others) > 1:
                errs.append('第 %d 組左圖右說明的右欄不是「一行標題＋一張表」: %d 表 %d 其他 (%s)' % (groups[0], len(tables), len(others), mm.group(1)))
            return ''
        rest = re.sub(r'<tr><td[^>]*>\s*!\[[^\]]*\]\(images/([^)\s]+)\)\s*</td><td[^>]*>([\s\S]*?)</td></tr>', tr, m.group(1))
        if rest.strip():
            errs.append('<table> 內有解析不了的內容: ' + rest.strip()[:80])
        return ''

    main = re.sub(r'<table>([\s\S]*?)</table>', tbl, s)
    if re.search(r'</?(table|tr|td)\b', main):
        errs.append('<table> 之外殘留 HTML 標籤')
    if groups[0] > MAX_GROUPS:
        errs.append('左圖右說明 %d 組，超過 %d' % (groups[0], MAX_GROUPS))
    imgs = re.findall(r'!\[[^\]]*\]\(images/([^)\s]+)\)', s)
    for i in imgs:
        if not os.path.exists(os.path.join(base, 'images', i)):
            errs.append('圖不存在 ' + i)
    for path in re.findall(r'!\[[^\]]*\]\(([^)]*)\)', s):
        if not re.match(r'^images/[^\s/]+$', path):
            errs.append('圖片路徑要寫成 images/檔名.png，目前是: ' + path)
    for line in main.split('\n'):
        if '![' in line and not re.match(r'^!\[[^\]]*\]\(images/[^)\s]+\)$', line.strip()):
            errs.append('獨立圖要自己一行、整行只有圖: ' + line.strip()[:60])
    heads = re.findall(r'^#{2,6}\s+(.+)$', s, re.M)
    refs = re.findall(r'\[([^\]]+)\]\(#([^)]+)\)', s)
    for t, a in refs:
        if not re.match(r'^5-\d+$', a):
            errs.append('交叉引用的 # 後面只能是小節編號 5-x，目前是 #%s (%s)' % (a, t))
        elif not any(h.startswith(a + ' ') or h == a for h in heads):
            errs.append('交叉引用目標不存在 #%s (%s)' % (a, t))
    if len(refs) > MAX_REFS:
        errs.append('交叉引用 %d 個，超過 %d' % (len(refs), MAX_REFS))
    for m in re.finditer(r'(詳見|見|同)\s*\[(見|同)', s):
        errs.append('交叉引用的引導字重複：「%s」' % m.group(0))
    code = False
    ncols = None
    for n, line in enumerate(s.split('\n'), 1):
        t = line.strip()
        if t.startswith('```'):
            code = not code
            if code and t != '```mermaid':
                errs.append('L%d 非 mermaid 的程式碼區塊: %s' % (n, t))
            continue
        if code:
            continue
        if t.startswith('|'):
            c = len(re.split(r'(?<!\\)\|', t.strip('|')))
            if re.match(r'^\|[\s\-:|]+\|$', t):
                ncols = c
                continue
            if ncols and c != ncols:
                errs.append('L%d 欄數 %d 與表頭 %d 不符（儲存格內可能有 |）' % (n, c, ncols))
        else:
            ncols = None
        if re.search(r'\*\*[^*]+\*\*｜', t):
            errs.append('L%d 粗體後直接接全形符號「｜」，中間要空一格' % n)
    mer = re.findall(r'```mermaid\n([^\n]*)', s)
    for m in mer:
        if not re.match(r'^flowchart (LR|TD)\s*$', m):
            errs.append('mermaid 第一行是「%s」（只能用 flowchart LR 或 flowchart TD）' % m)
    pos = -1
    for h in (OVERVIEW_HEADS if overview else PAGE_HEADS):
        k = s.find('\n' + h + '\n')
        if k < 0:
            errs.append('缺標題 ' + h)
        elif k < pos:
            errs.append('標題順序不對 ' + h)
        else:
            pos = k
    if not overview:
        names = [r.strip().strip('|').split('|')[0].strip() for r in table_rows(section(s, '### 全局屬性（ViewList）'))]
        if names != VIEWLIST:
            errs.append('全局屬性（ViewList）不是固定九列，目前是: ' + '／'.join(names))
        body = s[:s.find('\n### 待確認事項\n')] if '\n### 待確認事項\n' in s else s
        body = '\n'.join(l for l in body.split('\n') if not l.lstrip().startswith('>'))  # 引言固定會提到「未定義」，不算
        if re.search(r'待確認|未定義', body) and open_items(s, False) == 0:
            errs.append('正文有「待確認／未定義」，但〈待確認事項〉表是空的')
    print('%s: %d 行, %d 組左圖右說明, %d 圖引用, %d 交叉引用, %d mermaid, %d 待確認' % (
        os.path.basename(p), s.count('\n'), groups[0], len(imgs), len(refs), len(mer), open_items(s, overview)))
    for e in errs:
        print('   ✗', e)
    if not errs:
        print('   ✓ 格式檢查通過')
    return not errs


def expand(args):
    """資料夾 → 裡面所有「兩位數字-名稱.md」；檔案 → 原樣。"""
    out = []
    for a in args:
        if os.path.isdir(a):
            out += sorted(p for p in glob.glob(os.path.join(a, '*.md')) if re.match(r'^\d\d-', os.path.basename(p)))
        elif os.path.isfile(a):
            out.append(a)
        else:
            sys.exit('找不到：' + a)
    if not out:
        sys.exit('沒有可檢查的草稿（檔名要是「兩位數字-名稱.md」）')
    return out


def main():
    args = sys.argv[1:]
    if not args or args == ['--count']:
        sys.exit(__doc__)
    if args[0] == '--count':
        total = 0
        for p in expand(args[1:]):
            if os.path.basename(p).startswith('00-'):
                continue
            n = open_items(read(p), False)
            total += n
            print('%s\t%d' % (os.path.basename(p), n))
        print('合計\t%d' % total)
        return
    ok = [lint(p) for p in expand(args)]
    print('通過 %d／共 %d' % (sum(ok), len(ok)))
    sys.exit(0 if all(ok) else 1)


main()
