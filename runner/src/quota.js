import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, execFile } from 'node:child_process';
import { promisify } from 'node:util';

// 額度格式：{ five_hour: { used: 0~100, resets_at: 秒 }, seven_day: {...}, at: ISO 時間 }
const sec = (v) => (v == null ? null : v > 1e12 ? Math.round(v / 1000) : Math.round(v));
const pctv = (v) => (v == null ? null : v <= 1.0001 && v >= 0 && !Number.isInteger(v) ? v * 100 : v);

// Claude：從 stream-json 的 rate_limit_event 取出（有的版本沒有 utilization，就只記重置時間）
export function claudeFromEvents(events) {
  const q = {};
  for (const e of events) {
    const i = e?.rate_limit_info || e?.rateLimitInfo; if (!i) continue;
    const type = i.rateLimitType || i.rate_limit_type; if (type !== 'five_hour' && type !== 'seven_day') continue;
    const used = pctv(i.utilization ?? null);
    q[type] = { used: used ?? (i.status === 'rejected' ? 100 : null), resets_at: sec(i.resetsAt ?? i.resets_at) };
  }
  return Object.keys(q).length ? q : null;
}

// Claude：從狀態列（statusline）收到的 rate_limits
export function claudeFromStatus(rl) {
  if (!rl) return null;
  const q = {};
  for (const k of ['five_hour', 'seven_day']) if (rl[k]) q[k] = { used: rl[k].used_percentage ?? null, resets_at: sec(rl[k].resets_at) };
  return Object.keys(q).length ? q : null;
}

// Codex：讀這個帳號最近的 Codex 紀錄檔（本機檔案，不連網）。
// ChatGPT App 會接著寫舊日期的檔案，所以依「修改時間」排序，找最近一個有額度資料的。
function rollouts(root) {
  const out = [];
  const walk = (d, depth) => {
    let names; try { names = fs.readdirSync(d); } catch { return; }
    for (const n of names) {
      if (out.length > 3000) return;
      const p = path.join(d, n);
      if (n.endsWith('.jsonl')) { try { out.push([fs.statSync(p).mtimeMs, p]); } catch {} }
      else if (depth < 3) walk(p, depth + 1);
    }
  };
  walk(root, 0);
  return out.sort((x, y) => y[0] - x[0]).slice(0, 15).map((x) => x[1]);
}
export function codexQuota(codexHome) {
  for (const f of rollouts(path.join(codexHome || path.join(os.homedir(), '.codex'), 'sessions'))) {
    const q = quotaFromFile(f);
    if (q) return q;
  }
  return null;
}

function quotaFromFile(f) {
  let txt; try {
    const st = fs.statSync(f), fd = fs.openSync(f, 'r'), n = Math.min(st.size, 400_000), buf = Buffer.alloc(n);
    fs.readSync(fd, buf, 0, n, st.size - n); fs.closeSync(fd); txt = buf.toString('utf8');
  } catch { return null; }
  const lines = txt.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('rate_limits')) continue;
    let j; try { j = JSON.parse(lines[i]); } catch { continue; }
    const rl = j?.payload?.rate_limits || j?.msg?.rate_limits || j?.rate_limits; if (!rl) continue;
    const ts = Date.parse(j.timestamp || '') / 1000 || Date.now() / 1000;
    const q = {};
    for (const [name, w] of [['primary', rl.primary], ['secondary', rl.secondary]]) {
      if (!w) continue;
      const mins = w.window_minutes ?? w.window_duration_mins ?? (w.limit_window_seconds ? w.limit_window_seconds / 60 : null);
      const key = mins ? (mins <= 600 ? 'five_hour' : 'seven_day') : name === 'primary' ? 'five_hour' : 'seven_day';
      const reset = w.resets_at ?? w.reset_at ?? (w.resets_in_seconds != null ? ts + w.resets_in_seconds : null);
      q[key] = { used: w.used_percent ?? null, resets_at: sec(reset) };
    }
    if (Object.keys(q).length) return q;
  }
  return null;
}

// Claude：用帳號自己的登入向 Anthropic 查訂閱額度（跟 Claude Code 的 /usage 同一個來源）。
// 代跑主機本人：從 macOS 鑰匙圈讀 Claude Code 的登入（第一次可能會跳出「允許存取鑰匙圈」，按「永遠允許」）。
// 這台電腦本身 claude CLI 的登入（鑰匙圈）。token 大約 8 小時過期，CLI 跑過一次才會自己換新的。
export function hostClaudeCred() {
  if (process.platform !== 'darwin') return null;
  try {
    const raw = execFileSync('security', ['find-generic-password', '-s', 'Claude Code-credentials', '-w'], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const o = JSON.parse(raw)?.claudeAiOauth; if (!o?.accessToken) return null;
    return { token: o.accessToken, expiresAt: +o.expiresAt || 0 };
  } catch { return null; }
}
export function hostClaudeToken() { return hostClaudeCred()?.token || null; }
// 過期時讓 CLI 自己跑一次極小的指令，它就會換新 token（不自己拿 refresh token 去換，免得弄壞 CLI 的登入）
let lastRefresh = 0;
export async function refreshHostClaude(command = 'claude') {
  if (Date.now() - lastRefresh < 8 * 3600e3) return false;
  lastRefresh = Date.now();
  try {
    await promisify(execFile)(command, ['-p', '回覆 ok'], { encoding: 'utf8', timeout: 90_000, env: { ...process.env, AI_OFFICE_RUNNER: '1' } });
    console.log('[quota] Claude 登入已自動更新');
    return true;
  } catch (e) { console.log('[quota] Claude 登入自動更新失敗：' + (e.message || e).toString().slice(0, 200)); return false; }
}
export async function claudeUsage(token) {
  if (!token) return null;
  try {
    const res = await fetch('https://api.anthropic.com/api/oauth/usage', {
      headers: { authorization: `Bearer ${token}`, 'anthropic-beta': 'oauth-2025-04-20', 'content-type': 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 429) { const ra = +res.headers.get('retry-after') || 1800; console.log(`[quota] Claude 額度查詢太頻繁，${Math.round(ra / 60)} 分鐘後再查`); return { retryAfter: ra }; }
    if (!res.ok) { console.log(`[quota] Claude 額度查詢失敗 ${res.status}`); return null; }
    const j = await res.json();
    const q = {};
    for (const k of ['five_hour', 'seven_day']) if (j?.[k]) q[k] = { used: j[k].utilization ?? null, resets_at: j[k].resets_at ? Math.round(Date.parse(j[k].resets_at) / 1000) : null };
    return Object.keys(q).length ? q : null;
  } catch { return null; }
}

// Gemini（Antigravity）：agy usage --json → command.data.groups[] 裡 "Gemini Models" 的 5h / weekly 額度。查詢不耗模型額度。
export async function geminiQuota(cmd) {
  try {
    const { stdout } = await promisify(execFile)(cmd, ['usage', '--json'], { encoding: 'utf8', timeout: 30_000, env: { ...process.env, AGY_CLI_DISABLE_AUTO_UPDATE: 'true' } });
    const j = JSON.parse(stdout.slice(stdout.indexOf('{')));
    const groups = j?.command?.data?.groups || j?.data?.groups || j?.groups || [];
    const g = groups.find((x) => /gemini/i.test(x.name || '')); if (!g) return null;
    const q = {};
    for (const b of g.buckets || []) {
      const k = b.window === '5h' ? 'five_hour' : b.window === 'weekly' ? 'seven_day' : null;
      if (!k || b.remaining_fraction == null) continue;
      q[k] = { used: Math.round((1 - b.remaining_fraction) * 1000) / 10, resets_at: b.reset_time ? Math.round(Date.parse(b.reset_time) / 1000) : null };
    }
    return Object.keys(q).length ? q : null;
  } catch (e) { console.log('[quota] Gemini 額度查詢失敗：' + String(e.message || e).slice(0, 150)); return null; }
}
