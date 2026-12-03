import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './common.js';

// 把「通報」裝進 Claude Code（~/.claude/settings.json）和 Codex（~/.codex/hooks.json）。重複執行沒關係。
const script = path.join(ROOT, 'hooks', 'report.mjs');
const cmd = (kind, ev) => `"${process.execPath}" "${script}" ${kind} ${ev}`;
const MARK = 'report.mjs';

function merge(file, kind, events) {
  let j = {};
  try { j = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if (fs.existsSync(file)) { console.error(`✖ ${file} 不是有效的 JSON，略過`); return; } }
  j.hooks = j.hooks || {};
  for (const [event, ev] of Object.entries(events)) {
    const list = (j.hooks[event] || []).filter((g) => !(g.hooks || []).some((h) => String(h.command || '').includes(MARK)));
    list.push({ hooks: [{ type: 'command', command: cmd(kind, ev), timeout: 5 }] });
    j.hooks[event] = list;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) fs.copyFileSync(file, file + '.ai-office-backup');
  fs.writeFileSync(file, JSON.stringify(j, null, 2));
  console.log(`✔ 已裝好 ${kind} 通報：${file}`);
}

function statusLine(file) {
  let j = {}; try { j = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return; }
  if (j.statusLine && !String(j.statusLine.command || '').includes(MARK)) { console.log('ℹ Claude Code 已經有自己的狀態列，略過（額度改由派工時更新）'); return; }
  j.statusLine = { type: 'command', command: cmd('claude', 'status') };
  fs.writeFileSync(file, JSON.stringify(j, null, 2));
  console.log('✔ 已裝好 Claude 額度狀態列');
}

const home = os.homedir();
merge(path.join(home, '.claude', 'settings.json'), 'claude', { UserPromptSubmit: 'start', Stop: 'stop', SessionEnd: 'stop' });
statusLine(path.join(home, '.claude', 'settings.json'));
merge(path.join(process.env.CODEX_HOME || path.join(home, '.codex'), 'hooks.json'), 'codex', { UserPromptSubmit: 'start', Stop: 'stop', SessionEnd: 'stop' });
console.log('完成。Codex 第一次打開時會請你確認新的 hooks（輸入 /hooks 按同意即可）。');
