// 唯讀抽字：把一個 Figma page 的文字與 SPEC 表格逐段吐出來。只讀屬性＋return，不寫入任何東西。
// 用法：把 PAGE_ID 換成 page 的節點 id（例如 12:34），PART 換成 0、1、2…，整段丟給 use_figma。
//      回傳第一行有 total 與 part=n/m；m 是幾就要跑幾段（PART = 0 … m-1）。
//      只需要其中某個區塊時，抽到涵蓋那個區塊的段就可以停。
// 輸出標記：
//   ## <id> <type> <name>        page 底下的每個頂層節點
//   [TABLE <id> @x,y]            SPEC 表格，逐列逐格輸出（格內換行以 ⏎ 表示）
//   [T @x,y] 文字                 一般文字節點
//   [STICKY @x,y] 文字 ／ [SHAPE_WITH_TEXT @x,y] 文字   便利貼與帶字的形狀
//   [SCREEN <id> @x,y WxH] 名稱   手機畫面：只記 id 與名稱。畫面內的文字與座標用 figma-frame.js 讀，圖用 get_screenshot 截
// 「手機畫面」的判斷：寬 390 或 375、高 600～900 的 frame／instance／component，名稱含 Description 的除外
//  （有些設計檔用同尺寸的 Description frame 放說明文字，那些文字要照常輸出）。尺寸或命名不同的設計檔，改下面 isPhone 那一行。
// 「## <id> …」那一行的 id 就是各 SPEC 區塊的節點 id，可拿去截圖或寫進草稿的 Figma `節點id`。
// @x,y 是相對所屬頂層節點左上角的位置。會略過隱藏圖層。
const page = await figma.getNodeByIdAsync('PAGE_ID');
await figma.setCurrentPageAsync(page);
const isPhone = n => (n.type==='FRAME'||n.type==='INSTANCE'||n.type==='COMPONENT') && (Math.round(n.width)===390||Math.round(n.width)===375) && n.height>=600 && n.height<=900 && !/Description/i.test(n.name);
const lines = [];
const abs = n => { const t = n.absoluteTransform; return [Math.round(t[0][2]), Math.round(t[1][2])]; };
function tableText(t){
  const rows=[];
  for(let r=0;r<t.numRows;r++){ const cells=[]; for(let c=0;c<t.numColumns;c++){ cells.push(t.cellAt(r,c).text.characters.replace(/\n/g,' ⏎ ')); } rows.push('| '+cells.join(' | ')+' |'); }
  return rows.join('\n');
}
function walk(n, origin, inPhone){
  if (n.visible===false) return;
  const [ax,ay]=abs(n); const rx=ax-origin[0], ry=ay-origin[1];
  if (n.type==='TABLE'){ lines.push(`  [TABLE ${n.id} @${rx},${ry}]\n`+tableText(n)); return; }
  if (n.type==='TEXT'){ if(!inPhone){ const s=n.characters.trim(); if(s) lines.push(`  [T @${rx},${ry}] `+s.replace(/\n/g,' ⏎ ')); } return; }
  if (n.type==='STICKY'||n.type==='SHAPE_WITH_TEXT'){ const s=n.text.characters.trim(); if(s) lines.push(`  [${n.type} @${rx},${ry}] `+s.replace(/\n/g,' ⏎ ')); return; }
  let phone=inPhone;
  if(!inPhone && isPhone(n)){ lines.push(`  [SCREEN ${n.id} @${rx},${ry} ${Math.round(n.width)}x${Math.round(n.height)}] ${n.name}`); phone=true; }
  if('children' in n) for(const c of n.children) walk(c, origin, phone);
}
for(const top of page.children){
  lines.push(`\n## ${top.id} ${top.type} ${top.name} (${Math.round(top.width)}x${Math.round(top.height)})`);
  walk(top, abs(top), false);
}
const out = lines.join('\n');
const SZ=13000; const part=PART; // 中文內容一段超過約 13000 字會超出回傳上限
return `PAGE ${page.name} total=${out.length} part=${part}/${Math.ceil(out.length/SZ)}\n`+out.slice(part*SZ,(part+1)*SZ);
