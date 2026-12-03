import http from 'node:http';
import { execFile } from 'node:child_process';
import { log, KIND_NAME } from './common.js';

// 接收 Claude Code / Codex 的「通報」，把你平常直接使用的時間也記成一件工作，
// 這樣辦公室的小人會走去座位上班，紀錄裡也看得到。
const PORT = 47321;
const NOTE = '直接使用';
const QUIET_MS = 20_000;       // 停下來 20 秒後才算下班，避免一問一答之間小人來回跑
const STALE_MS = 15 * 60_000;  // 15 分鐘沒消息就當作已經結束（例如視窗直接被關掉）

export function startActivity({ sb, user, agentFor, isBusy, onQuota, onStop }) {
  const st = {}; // kind -> { sessions: Map(sid -> lastSeen), taskId, endTimer }

  async function begin(kind) {
    const s = st[kind];
    if (s.taskId || s.starting) return;
    const a = agentFor(kind);
    if (!a || isBusy(a.id)) return;
    s.starting = true;
    const now = new Date().toISOString();
    const { data, error } = await sb.from('tasks').insert({
      agent_id: a.id, owner: user.id, created_by: user.id, title: `直接使用 ${KIND_NAME[kind]}`,
      status: 'running', started_at: now, note: NOTE,
    }).select('id').single();
    s.starting = false;
    if (error) { log('通報記錄失敗：', error.message); return; }
    s.taskId = data.id;
    log(`👀 你正在直接使用 ${KIND_NAME[kind]}，小人上班中`);
  }

  async function end(kind) {
    const s = st[kind];
    if (!s.taskId) return;
    const id = s.taskId; s.taskId = null;
    await sb.from('tasks').update({ status: 'done', finished_at: new Date().toISOString() }).eq('id', id).eq('status', 'running');
    log(`💤 ${KIND_NAME[kind]} 直接使用結束`);
  }

  function onEvent(kind, ev, sid) {
    const s = (st[kind] ||= { sessions: new Map(), taskId: null, endTimer: null });
    const key = sid || 'default';
    clearTimeout(s.endTimer); s.endTimer = null;
    if (ev === 'start') { s.sessions.set(key, Date.now()); begin(kind); }
    else { s.sessions.delete(key); onStop?.(kind); }
    if (!s.sessions.size) s.endTimer = setTimeout(() => end(kind), QUIET_MS);
  }

  setInterval(() => {
    for (const [kind, s] of Object.entries(st)) {
      for (const [k, t] of s.sessions) if (Date.now() - t > STALE_MS) s.sessions.delete(k);
      if (!s.sessions.size && s.taskId && !s.endTimer) end(kind);
    }
  }, 60_000);

  const server = http.createServer((req, res) => {
    if (req.method !== 'POST' || (req.url !== '/activity' && req.url !== '/quota')) { res.writeHead(404).end(); return; }
    let body = '';
    req.on('data', (d) => { body += d; if (body.length > 8192) req.destroy(); });
    req.on('end', () => {
      res.writeHead(204).end();
      try {
        if (req.url === '/quota') { const { kind, rate_limits } = JSON.parse(body); if (kind === 'claude' && rate_limits) onQuota?.(kind, rate_limits); return; }
        const { kind, ev, sid } = JSON.parse(body);
        if (['claude', 'codex', 'gemini'].includes(kind) && ['start', 'stop'].includes(ev)) onEvent(kind, ev, String(sid || '').slice(0, 80));
      } catch {}
    });
  });
  server.on('error', (e) => log('通報接收器沒有啟動：', e.code === 'EADDRINUSE' ? '已經有另一個執行程式在跑' : e.message));
  server.listen(PORT, '127.0.0.1');

  // 備用偵測：ChatGPT App 裡的 Codex 不一定會通報，所以每 10 秒看一下電腦上 codex 程式有沒有在忙。
  // （執行程式自己叫出來的不算；雲端執行的 Codex 不在這台電腦上，偵測不到。）
  let cpuBusy = false;
  setInterval(() => {
    if (process.platform === 'win32') return;
    execFile('ps', ['-axo', 'pid=,ppid=,pcpu=,comm='], { maxBuffer: 4_000_000 }, (err, out) => {
      if (err) return;
      const rows = out.trim().split('\n').map((l) => l.trim().split(/\s+/)).map(([pid, ppid, cpu, ...c]) => ({ pid: +pid, ppid: +ppid, cpu: +cpu, comm: c.join(' ') }));
      const parent = new Map(rows.map((r) => [r.pid, r.ppid]));
      const mine = (pid) => { for (let i = 0; i < 50 && pid > 1; i++) { if (pid === process.pid) return true; pid = parent.get(pid); } return false; };
      const busyNow = rows.some((r) => /(^|\/)codex$/.test(r.comm) && r.cpu >= 2 && !mine(r.pid));
      if (busyNow) onEvent('codex', 'start', 'cpu');
      else if (cpuBusy) onEvent('codex', 'stop', 'cpu');
      cpuBusy = busyNow;
    });
  }, 10_000);

  return { async stop() { for (const k of Object.keys(st)) await end(k); server.close(); } };
}
