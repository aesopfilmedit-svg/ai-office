import { loadConfig, KINDS, KIND_NAME } from './common.js';
import { checkInstalled } from './executors.js';

const cfg = loadConfig();
console.log('檢查這台電腦上的 AI 工具：');
for (const k of KINDS) {
  const a = cfg.agents[k] || {};
  if (a.enabled === false) { console.log(`  ${KIND_NAME[k].padEnd(7)} 已在 config.json 關閉`); continue; }
  const ok = await checkInstalled(k, a);
  console.log(`  ${KIND_NAME[k].padEnd(7)} ${ok ? '✔ 可以使用' : `✖ 找不到「${a.command || k}」指令`}`);
}
console.log(`工作資料夾：${cfg.workspaceRoot}`);
