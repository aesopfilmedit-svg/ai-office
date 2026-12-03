import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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

// Codex：讀這個帳號最近一次的 Codex 紀錄檔（本機檔案，不連網）
function newestRollout(dir, depth = 0) {
  let names; try { names = fs.readdirSync(dir).sort().reverse(); } catch { return null; }
  for (const n of names) {
    const p = path.join(dir, n);
    if (depth < 3) { const r = newestRollout(p, depth + 1); if (r) return r; }
    else if (n.endsWith('.jsonl')) return p;
  }
  return null;
}
export function codexQuota(codexHome) {
  const f = newestRollout(path.join(codexHome || path.join(os.homedir(), '.codex'), 'sessions'));
  if (!f) return null;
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
    return Object.keys(q).length ? q : null;
  }
  return null;
}
