// 唯讀：讀一個畫面（frame）裡的東西——每個節點相對畫面左上角的位置與尺寸，以及文字節點的原文。只讀屬性＋return。
// 用法：把 FRAME_ID 換成畫面的節點 id（例如抽字結果裡 [SCREEN 3:103353 …] 的 id），整段丟給 use_figma。
// 用途：(1) 加框編號——把要框的節點的 x,y,w,h 換成 annotate.py 的 "x0,y0,x1,y1"（x1=x+w、y1=y+h，各往外加 3～4）；
//      (2) 畫面內的文案——figma-extract.js 不輸出手機畫面內的文字，從這裡照抄原字。
// 輸出：第一行是畫面本身的 id、名稱、寬高；之後每行一個節點「id｜類型｜x,y,w,h｜名稱｜文字」。
//      文字節點全部列出；其他節點只列到第 DEPTH 層（預設 2，要更細就把下面的 2 改大）。會略過隱藏圖層。
//      座標單位是 Figma 的 1x 像素，和 get_screenshot 對手機畫面截出來的圖同尺寸；截圖若比畫面大，先算出邊距再換算。
const root = await figma.getNodeByIdAsync('FRAME_ID');
if (!root || !root.absoluteBoundingBox) return '找不到這個節點，或它不是畫面上的圖層：FRAME_ID';
let page = root; while (page && page.type !== 'PAGE') page = page.parent;
if (page) await figma.setCurrentPageAsync(page);
const DEPTH = 2;
const o = root.absoluteBoundingBox;
const lines = [`FRAME ${root.id}｜${root.type}｜${Math.round(o.width)}x${Math.round(o.height)}｜${root.name}`];
function walk(n, d) {
  if (n.visible === false) return;
  const b = n.absoluteBoundingBox;
  if (b && n !== root && (n.type === 'TEXT' || d <= DEPTH)) {
    const pos = `${Math.round(b.x - o.x)},${Math.round(b.y - o.y)},${Math.round(b.width)},${Math.round(b.height)}`;
    lines.push(`${n.id}｜${n.type}｜${pos}｜${n.name.slice(0, 30).replace(/\n/g, ' ')}｜${n.type === 'TEXT' ? n.characters.replace(/\n/g, ' ⏎ ') : ''}`);
  }
  if ('children' in n && n.type !== 'TEXT') for (const c of n.children) walk(c, d + 1);
}
walk(root, 0);
const out = lines.join('\n');
return out.length > 13000 ? out.slice(0, 13000) + `\n…（共 ${out.length} 字，已截斷；把 DEPTH 改小或改讀子節點）` : out;
