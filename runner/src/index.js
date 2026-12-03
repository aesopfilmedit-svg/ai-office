import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, makeClient, KINDS, KIND_NAME, startOfToday, log } from './common.js';
import { EXECUTORS, checkInstalled } from './executors.js';

const cfg = loadConfig();
const sb = makeClient(cfg);

const { data: { user } } = await sb.auth.getUser();
if (!user) {
  console.error('還沒登入。請先執行 npm run login。');
  process.exit(1);
}
log(`已登入：${user.email}`);

// ---------- 準備我的 AI ----------
const { data: agents, error: agErr } = await sb.from('agents').select('*').eq('owner', user.id);
if (agErr) { console.error('讀取 AI 帳號失敗：', agErr.message); process.exit(1); }
if (!agents.length) { console.error('你還沒有在網頁上建立 AI 帳號。請先打開網頁登入一次。'); process.exit(1); }

const ready = new Map(); // agent_id -> { agent, kind, cfg, dir }
for (const a of agents) {
  const acfg = cfg.agents[a.kind] || {};
  let ok = acfg.enabled !== false && (await checkInstalled(a.kind, acfg));
  const dir = path.join(cfg.workspaceRoot, a.kind);
  if (ok) { fs.mkdirSync(dir, { recursive: true }); ready.set(a.id, { agent: a, kind: a.kind, cfg: acfg, dir }); }
  await sb.from('agents').update({ runner_ready: ok, last_seen: new Date().toISOString() }).eq('id', a.id);
  log(`${KIND_NAME[a.kind].padEnd(7)} ${ok ? '可以使用，工作資料夾：' + dir : '未啟用或找不到指令，略過'}`);
}
if (!ready.size) console.warn('目前沒有任何 AI 可以使用，請檢查 config.json 和各工具是否已安裝登入。');

// 上次異常結束時留下的「執行中」任務標成失敗
await sb.from('tasks').update({ status: 'failed', finished_at: new Date().toISOString(), note: '執行程式重新啟動，任務中斷' })
  .eq('owner', user.id).eq('status', 'running');

// ---------- 心跳 ----------
const beat = async () => {
  const ids = [...ready.keys()];
  if (ids.length) await sb.from('agents').update({ last_seen: new Date().toISOString() }).in('id', ids);
};
const beatTimer = setInterval(beat, 30_000);

// ---------- 執行 ----------
const busy = new Map(); // agent_id -> { taskId, abort }

async function usedToday(agentId) {
  const { count } = await sb.from('tasks').select('id', { count: 'exact', head: true })
    .eq('agent_id', agentId).in('status', ['running', 'done', 'failed']).gte('started_at', startOfToday().toISOString());
  return count || 0;
}

async function runTask(task, slot) {
  const abort = new AbortController();
  busy.set(task.agent_id, { taskId: task.id, abort });
  const timer = setTimeout(() => abort.abort(), cfg.timeoutMinutes * 60_000);
  let status = 'failed', note = null, result = '', cost = null;
  try {
    const { data: det } = await sb.from('task_details').select('prompt').eq('task_id', task.id).maybeSingle();
    const prompt = det?.prompt?.trim() || task.title;
    log(`▶ ${KIND_NAME[slot.kind]} 開始：${task.title}`);
    const r = await EXECUTORS[slot.kind](prompt, slot.cfg, { cwd: slot.dir, signal: abort.signal });
    result = r.result || '';
    cost = r.cost ?? null;
    if (abort.signal.aborted) { status = 'failed'; note = '超過時間上限或已停止'; }
    else { status = r.ok ? 'done' : 'failed'; note = r.note || null; }
  } catch (e) {
    note = String(e?.message || e).slice(0, 300);
  } finally {
    clearTimeout(timer);
    busy.delete(task.agent_id);
  }
  // 若使用者在網頁上按了停止，就保留「已取消」狀態
  const { data: cur } = await sb.from('tasks').select('status').eq('id', task.id).single();
  if (cur?.status !== 'cancelled') {
    await sb.from('tasks').update({ status, note, cost_usd: cost, finished_at: new Date().toISOString() }).eq('id', task.id);
  }
  await sb.from('task_details').update({ result: result.slice(0, 20000) }).eq('task_id', task.id);
  log(`${status === 'done' ? '✔' : '✖'} ${KIND_NAME[slot.kind]} ${status === 'done' ? '完成' : '失敗'}：${task.title}${note ? '（' + note + '）' : ''}`);
  tick();
}

let ticking = false, again = false;
async function tick() {
  if (ticking) { again = true; return; }
  ticking = true;
  try {
    const free = [...ready.keys()].filter((id) => !busy.has(id));
    if (!free.length) return;
    const { data: queued } = await sb.from('tasks').select('*')
      .eq('owner', user.id).eq('status', 'queued').in('agent_id', free).order('created_at').limit(20);
    const seen = new Set();
    for (const t of queued || []) {
      if (seen.has(t.agent_id) || busy.has(t.agent_id)) continue;
      seen.add(t.agent_id);
      const slot = ready.get(t.agent_id);
      if ((await usedToday(t.agent_id)) >= slot.agent.daily_limit) {
        await sb.from('tasks').update({ status: 'failed', finished_at: new Date().toISOString(), note: `已達今日上限 ${slot.agent.daily_limit} 件` }).eq('id', t.id);
        continue;
      }
      // 搶下這個任務（只有還在排隊中才會成功）
      const { data: claimed } = await sb.from('tasks').update({ status: 'running', started_at: new Date().toISOString() })
        .eq('id', t.id).eq('status', 'queued').select().maybeSingle();
      if (claimed) runTask(claimed, slot);
    }
  } catch (e) {
    log('檢查任務時出錯：', e.message);
  } finally {
    ticking = false;
    if (again) { again = false; setTimeout(tick, 200); }
  }
}

// ---------- 即時通知 + 定時檢查 ----------
sb.channel('my-tasks')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: `owner=eq.${user.id}` }, (p) => {
    const row = p.new;
    if (row?.status === 'queued') tick();
    if (row?.status === 'cancelled') {
      const b = busy.get(row.agent_id);
      if (b && b.taskId === row.id) { log('■ 已停止：', row.title); b.abort.abort(); }
    }
  })
  .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'agents', filter: `owner=eq.${user.id}` }, (p) => {
    const s = ready.get(p.new.id);
    if (s) s.agent.daily_limit = p.new.daily_limit;
  })
  .subscribe((st) => { if (st === 'SUBSCRIBED') log('已連上辦公室，等待派工中…（按 Ctrl+C 結束）'); });
const pollTimer = setInterval(tick, 15_000);
tick();

// ---------- 結束 ----------
async function shutdown() {
  log('正在結束…');
  clearInterval(beatTimer); clearInterval(pollTimer);
  for (const b of busy.values()) b.abort.abort();
  await sb.from('agents').update({ runner_ready: false }).in('id', [...ready.keys()]);
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
