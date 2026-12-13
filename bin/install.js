#!/usr/bin/env node
// 把 skill/prd-from-figma 複製到 Claude Code 的 skills 資料夾。
// 用法：npx github:NightZhe/prd-to-NotionOrConfluence [--project] [--dir <路徑>] [--force] [--uninstall]
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const NAME = 'prd-from-figma';
const USAGE = [
  '安裝 Claude Code skill「' + NAME + '」',
  '',
  '  npx github:NightZhe/prd-to-NotionOrConfluence            裝到 ~/.claude/skills（所有專案都能用）',
  '  npx github:NightZhe/prd-to-NotionOrConfluence --project  裝到目前資料夾的 .claude/skills（只有這個專案）',
  '  ... --dir <路徑>     裝到指定的 skills 資料夾',
  '  ... --force          已經裝過時覆蓋（更新版本用；你在那個資料夾裡改過的內容會消失）',
  '  ... --uninstall      移除',
].join('\n');
const fail = (msg) => { console.error(msg); process.exit(1); };

// 參數：不認得的一律報錯退出，避免打錯字時裝到預期以外的位置
const opt = { project: false, force: false, uninstall: false, dir: undefined };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--help' || a === '-h') { console.log(USAGE); process.exit(0); }
  else if (a === '--project') opt.project = true;
  else if (a === '--force') opt.force = true;
  else if (a === '--uninstall') opt.uninstall = true;
  else if (a === '--dir') { opt.dir = argv[++i]; if (!opt.dir || opt.dir.startsWith('--')) fail('--dir 後面要接資料夾路徑'); }
  else if (a.startsWith('--dir=')) { opt.dir = a.slice(6); if (!opt.dir) fail('--dir 後面要接資料夾路徑'); }
  else fail('不認得的參數：' + a + '\n\n' + USAGE);
}
if (opt.dir && opt.project) fail('--dir 和 --project 只能擇一');

const skillsDir = opt.dir
  ? path.resolve(opt.dir)
  : opt.project
    ? path.join(process.cwd(), '.claude', 'skills')
    : path.join(os.homedir(), '.claude', 'skills');
const dest = path.join(skillsDir, NAME);
const src = path.join(__dirname, '..', 'skill', NAME);
const isOurs = (d) => {
  const f = path.join(d, 'SKILL.md');
  return fs.existsSync(f) && /^name:\s*prd-from-figma\s*$/m.test(fs.readFileSync(f, 'utf8'));
};
const real = (p) => { try { return fs.realpathSync(p); } catch (e) { return path.resolve(p); } };
const inside = (child, parent) => { const r = path.relative(parent, child); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };

if (opt.uninstall) {
  if (!fs.existsSync(dest)) { console.log('沒有安裝：' + dest); process.exit(0); }
  if (inside(real(dest), real(src)) || inside(real(src), real(dest))) fail('這是套件自己的原始檔，不移除：' + dest);
  if (!isOurs(dest)) fail('這個資料夾不是 ' + NAME + '，不動它：' + dest);
  fs.rmSync(dest, { recursive: true, force: true });
  console.log('已移除：' + dest);
  process.exit(0);
}

if (!fs.existsSync(path.join(src, 'SKILL.md'))) fail('找不到 skill 檔案：' + src);
if (inside(real(dest), real(src)) || inside(real(src), real(dest))) fail('安裝位置和套件自己的原始檔重疊，請換一個 --dir：' + dest);
if (fs.existsSync(skillsDir) && !fs.statSync(skillsDir).isDirectory()) fail('這個路徑是檔案，不是資料夾：' + skillsDir);
if (fs.existsSync(dest)) {
  if (!opt.force) fail('已經安裝過：' + dest + '\n要更新請加 --force（會覆蓋這個資料夾）。');
  if (!isOurs(dest)) fail('這個資料夾不是 ' + NAME + '，不覆蓋：' + dest);
  fs.rmSync(dest, { recursive: true, force: true });
}
fs.mkdirSync(skillsDir, { recursive: true });
fs.cpSync(src, dest, { recursive: true });
const count = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(path.join(d, e.name)) : 1), 0);
console.log([
  '已安裝 ' + NAME + '（' + count(dest) + ' 個檔案）：' + dest,
  '',
  '下一步：重新開一個 Claude Code session，輸入',
  '  /prd-from-figma <Figma 網址>',
  '',
  '需要：Claude Code、Figma 外掛（已登入、對該檔有讀取權限）、Python 3。',
  '選用：Pillow（截圖裁切與加框編號）、Claude in Chrome 外掛（上稿到 Notion／Confluence）。',
].join('\n'));
