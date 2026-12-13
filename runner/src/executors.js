import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import spawn from 'cross-spawn';
import { claudeFromEvents } from './quota.js';

// 每個執行器都只在 cwd（該 AI 專屬的工作資料夾）裡工作。
// 指令參數用陣列傳遞、不經過 shell，所以任務內容不會被當成指令執行。

function run(command, args, { cwd, signal, env }) {
  return new Promise((resolve) => {
    let out = '', err = '';
    let child;
    try {
      child = spawn(command, args, { cwd, env: { ...process.env, ...(env || {}), AI_OFFICE_RUNNER: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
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
  // 產圖、產影片的工具（OpenArt、Higgsfield）用 MCP 接在 Claude Code 上；沒裝的話這些名字不會有作用
  const MEDIA_TOOLS = ['mcp__openart', 'mcp__higgsfield1'];
  const args = ['-p', prompt, '--output-format', 'stream-json', '--verbose', '--permission-mode', cfg.permissionMode || 'acceptEdits', ...(cfg.extraArgs || []), '--allowedTools', ...(cfg.mediaTools || MEDIA_TOOLS)];
  const r = await run(cfg.command || 'claude', args, ctx);
  const events = [];
  for (const line of r.out.split('\n')) { const t = line.trim(); if (!t.startsWith('{')) continue; try { events.push(JSON.parse(t)); } catch {} }
  const j = [...events].reverse().find((e) => e.type === 'result');
  const quota = claudeFromEvents(events);
  if (j) return { ok: r.code === 0 && !j.is_error, result: j.result ?? '', cost: j.total_cost_usd ?? null, note: j.is_error ? tail(j.result, 200) : null, quota };
  return { ok: false, result: r.out, note: tail(r.err) || `結束代碼 ${r.code}`, quota };
}

async function codex(prompt, cfg, ctx) {
  const outFile = path.join(os.tmpdir(), `ai-office-codex-${process.pid}-${Date.now()}.txt`);
  const args = ['exec', '--sandbox', cfg.sandbox || 'workspace-write', '--skip-git-repo-check', '-o', outFile, ...(cfg.extraArgs || []), prompt];
  const r = await run(cfg.command || 'codex', args, ctx);
  let result = '';
  try { result = fs.readFileSync(outFile, 'utf8'); fs.unlinkSync(outFile); } catch { result = r.out; }
  return { ok: r.code === 0, result, note: r.code === 0 ? null : tail(r.err) || `結束代碼 ${r.code}` };
}

// Gemini：Google 已停止讓個人帳號登入舊的 Gemini CLI，改用 Google 的 Antigravity 指令工具（agy）。
// 登入存在這台電腦的鑰匙圈，所以目前只有代跑主機本人的 Gemini 能用。
export const agyCmd = (cfg = {}) => cfg.agyCommand || (fs.existsSync(path.join(os.homedir(), '.local', 'bin', 'agy')) ? path.join(os.homedir(), '.local', 'bin', 'agy') : 'agy');
let agyOk = { at: 0, ok: false };
export async function agyLoggedIn(cfg) {
  if (Date.now() - agyOk.at < 5 * 60_000) return agyOk.ok;
  const r = await run(agyCmd(cfg), ['login', '--status'], { cwd: os.homedir(), env: { AGY_CLI_DISABLE_AUTO_UPDATE: 'true' } });
  agyOk = { at: Date.now(), ok: r.code === 0 };
  return agyOk.ok;
}
async function gemini(prompt, cfg, ctx) {
  const args = ['-p', prompt, '--output-format', 'json', '--mode', cfg.mode || 'accept-edits', '--print-timeout', cfg.timeout || '30m', ...(cfg.model ? ['--model', cfg.model] : []), ...(cfg.extraArgs || [])];
  const r = await run(agyCmd(cfg), args, { ...ctx, env: { ...(ctx.env || {}), AGY_CLI_DISABLE_AUTO_UPDATE: 'true' } });
  let j = null;
  try { j = JSON.parse(r.out.slice(r.out.indexOf('{'))); } catch {}
  const skipped = tail(r.err, 300); // 需要核准的動作在背景模式會被略過，只在 stderr 提示
  if (j) {
    const ok = r.code === 0 && j.status === 'SUCCESS';
    if (!ok && /auth/i.test(j.error || '')) agyOk = { at: 0, ok: false };
    return { ok, result: j.response ?? '', note: ok ? (skipped || null) : tail(j.error || skipped || `結束代碼 ${r.code}`, 300) };
  }
  return { ok: false, result: r.out, note: skipped || `結束代碼 ${r.code}` };
}

// GPT：用 ChatGPT 帳號（和 Codex 共用登入），只回文字、不動任何檔案。不需要 API 金鑰。
async function gpt(prompt, cfg, ctx) {
  const wrapped = '你是 ChatGPT，這是一份文字工作（寫作、企劃、分析、回答問題）。請直接用繁體中文給出完整的成品，不要修改或建立任何檔案。\n\n' + prompt;
  return codex(wrapped, { ...cfg, command: cfg.command || 'codex', sandbox: 'read-only' }, ctx);
}

export const EXECUTORS = { claude, codex, gemini, gpt };

export async function checkInstalled(kind, cfg) {
  const cmd = kind === 'gemini' ? agyCmd(cfg) : cfg.command || (kind === 'gpt' ? 'codex' : kind);
  const r = await run(cmd, ['--version'], { cwd: os.homedir(), env: kind === 'gemini' ? { AGY_CLI_DISABLE_AUTO_UPDATE: 'true' } : {} });
  return r.code === 0;
}
