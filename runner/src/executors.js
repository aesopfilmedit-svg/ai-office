import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import spawn from 'cross-spawn';

// 每個執行器都只在 cwd（該 AI 專屬的工作資料夾）裡工作。
// 指令參數用陣列傳遞、不經過 shell，所以任務內容不會被當成指令執行。

function run(command, args, { cwd, signal, env }) {
  return new Promise((resolve) => {
    let out = '', err = '';
    let child;
    try {
      child = spawn(command, args, { cwd, env: { ...process.env, ...(env || {}) }, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      resolve({ code: -1, out, err: String(e?.message || e) });
      return;
    }
    const kill = () => { try { child.kill('SIGINT'); setTimeout(() => child.kill('SIGKILL'), 5000); } catch {} };
    signal?.addEventListener('abort', kill, { once: true });
    child.stdout.on('data', (d) => { out += d; if (out.length > 2_000_000) out = out.slice(-1_000_000); });
    child.stderr.on('data', (d) => { err += d; if (err.length > 200_000) err = err.slice(-100_000); });
    child.on('error', (e) => resolve({ code: -1, out, err: e.code === 'ENOENT' ? `找不到指令「${command}」，請確認已安裝並登入。` : String(e.message) }));
    child.on('close', (code) => { signal?.removeEventListener('abort', kill); resolve({ code, out, err }); });
  });
}

const tail = (s, n = 400) => (s || '').trim().slice(-n);

async function claude(prompt, cfg, ctx) {
  const args = ['-p', prompt, '--output-format', 'json', '--permission-mode', cfg.permissionMode || 'acceptEdits', ...(cfg.extraArgs || [])];
  const r = await run(cfg.command || 'claude', args, ctx);
  let j = null;
  try { j = JSON.parse(r.out.trim().split('\n').pop()); } catch {}
  if (j) return { ok: r.code === 0 && !j.is_error, result: j.result ?? '', cost: j.total_cost_usd ?? null, note: j.is_error ? tail(j.result, 200) : null };
  return { ok: false, result: r.out, note: tail(r.err) || `結束代碼 ${r.code}` };
}

async function codex(prompt, cfg, ctx) {
  const outFile = path.join(os.tmpdir(), `ai-office-codex-${process.pid}-${Date.now()}.txt`);
  const args = ['exec', '--sandbox', cfg.sandbox || 'workspace-write', '--skip-git-repo-check', '-o', outFile, ...(cfg.extraArgs || []), prompt];
  const r = await run(cfg.command || 'codex', args, ctx);
  let result = '';
  try { result = fs.readFileSync(outFile, 'utf8'); fs.unlinkSync(outFile); } catch { result = r.out; }
  return { ok: r.code === 0, result, note: r.code === 0 ? null : tail(r.err) || `結束代碼 ${r.code}` };
}

async function gemini(prompt, cfg, ctx) {
  const args = ['-p', prompt, '--output-format', 'json', ...(cfg.extraArgs || [])];
  const r = await run(cfg.command || 'gemini', args, ctx);
  let j = null;
  try { j = JSON.parse(r.out); } catch {}
  if (j) return { ok: r.code === 0 && !j.error, result: j.response ?? '', note: j.error ? tail(j.error.message || JSON.stringify(j.error), 200) : null };
  return { ok: r.code === 0, result: r.out, note: r.code === 0 ? null : tail(r.err) || `結束代碼 ${r.code}` };
}

// GPT 沒有官方命令列工具，這裡直接呼叫 OpenAI API（只回文字、不碰任何檔案）。
async function gpt(prompt, cfg, { signal }) {
  const key = process.env[cfg.apiKeyEnv || 'OPENAI_API_KEY'];
  if (!cfg.model) return { ok: false, result: '', note: '請在 config.json 的 agents.gpt.model 填入要用的模型名稱。' };
  if (!key) return { ok: false, result: '', note: `找不到環境變數 ${cfg.apiKeyEnv || 'OPENAI_API_KEY'}。` };
  try {
    const res = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: cfg.model, input: prompt }),
    });
    const j = await res.json();
    if (!res.ok) return { ok: false, result: '', note: tail(j?.error?.message || res.statusText, 200) };
    const text = (j.output || []).flatMap((o) => o.content || []).filter((c) => c.type === 'output_text').map((c) => c.text).join('\n');
    return { ok: true, result: text };
  } catch (e) {
    return { ok: false, result: '', note: e.name === 'AbortError' ? '已停止' : tail(String(e.message), 200) };
  }
}

export const EXECUTORS = { claude, codex, gemini, gpt };

export async function checkInstalled(kind, cfg) {
  if (kind === 'gpt') return Boolean(cfg.model && process.env[cfg.apiKeyEnv || 'OPENAI_API_KEY']);
  const r = await run(cfg.command || kind, ['--version'], { cwd: os.homedir() });
  return r.code === 0;
}
