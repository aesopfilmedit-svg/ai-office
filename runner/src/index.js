import { spawn, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, makeClient, KIND_NAME, startOfToday, log } from './common.js';
import { EXECUTORS, checkInstalled, agyLoggedIn, agyCmd } from './executors.js';
import { envFor } from './accounts.js';
import { handleLink } from './link.js';
import { saveOutputs, backfillOutputs } from './outputs.js';
import { startActivity } from './activity.js';
import { codexQuota, claudeFromStatus, claudeUsage, hostClaudeToken, hostClaudeCred, refreshHostClaude, geminiQuota } from './quota.js';

const cfg = loadConfig();
const sb = makeClient(cfg);
// GPT 是透過 Codex 指令、用 ChatGPT 帳號跑
cfg.agents.gpt = { enabled: cfg.agents.codex?.enabled !== false, ...(cfg.agents.gpt || {}) };
if (!cfg.agents.gpt.command && cfg.agents.codex?.command) cfg.agents.gpt.command = cfg.agents.codex.command;

// 被登出時（例如在別處改了密碼）：寫 log，並在這台 Mac 跳出重新登入的視窗（同一次登出只跳一次）
const netErr = (e) => e && /fetch|network|timeout|ENOTFOUND|ECONN|EAI_AGAIN/i.test(e.message || '');
// 自動登入：執行程式自己的登入密碼存在這台 Mac 的鑰匙圈（只有這個使用者讀得到），被登出就自己登回去，不用人輸入。
const KC = 'ai-office-runner', EMAIL_FILE = path.join(os.homedir(), '.ai-office', 'runner-email');
const kcGet = (email) => { try { return execFileSync('/usr/bin/security', ['find-generic-password', '-s', KC, '-a', email, '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null; } catch { return null; } };
// 密碼從 stdin 傳給 security，不放在命令列（ps 看不到）
const kcSet = (email, pw) => execFileSync('/usr/bin/security', ['-i'], { input: `add-generic-password -U -s ${KC} -a "${email.replace(/"/g, '')}" -w "${pw}"\n`, stdio: ['pipe', 'ignore', 'ignore'] });
const kcDel = (email) => { try { execFileSync('/usr/bin/security', ['delete-generic-password', '-s', KC, '-a', email], { stdio: 'ignore' }); } catch {} };
// 回傳 'ok'、'net'（網路問題，等一下再試）或 'no'（沒有存密碼或密碼已失效）
async function autoLogin() {
  if (process.platform !== 'darwin') return 'no';
  let email = null; try { email = fs.readFileSync(EMAIL_FILE, 'utf8').trim(); } catch {}
  const pw = email && kcGet(email); if (!pw) return 'no';
  const { data, error } = await sb.auth.signInWithPassword({ email, password: pw });
  if (data?.user) { log('🔑 已自動重新登入'); return 'ok'; }
  if (netErr(error)) return 'net';
  log('自動登入失敗：', error?.message || '');
  if (/invalid login credentials/i.test(error?.message || '')) kcDel(email); // 密碼在別處被改過：舊的刪掉，改跳視窗
  return 'no';
}
// 第一次：產生一組只有這台 Mac 知道的長密碼，先存進鑰匙圈、再設成這個帳號的執行程式密碼（人不需要記）
async function ensureAutoLogin(u) {
  if (process.platform !== 'darwin' || !u?.email) return;
  try { fs.mkdirSync(path.dirname(EMAIL_FILE), { recursive: true, mode: 0o700 }); fs.writeFileSync(EMAIL_FILE, u.email, { mode: 0o600 }); } catch {}
  if (kcGet(u.email)) return;
  const pw = crypto.randomBytes(24).toString('base64url');
  try { kcSet(u.email, pw); } catch (e) { log('存進鑰匙圈失敗，不設定自動登入：', e.message); return; }
  if (kcGet(u.email) !== pw) { kcDel(u.email); log('鑰匙圈讀回來不對，不設定自動登入'); return; }
  const { error } = await sb.auth.updateUser({ password: pw });
  if (error) { kcDel(u.email); log('設定自動登入失敗：', error.message); return; }
  log('🔑 已設定自動登入，以後被登出會自己登回去');
}
let reloginShown = false, relogging = false;
async function askRelogin(why) {
  if (reloginShown || relogging) return; relogging = true;
  let r = await autoLogin();
  for (let i = 0; r === 'net' && i < 20; i++) { await new Promise((x) => setTimeout(x, 30_000)); r = await autoLogin(); } // 網路問題：等一下再試，不跳視窗
  relogging = false;
  if (r === 'ok' || r === 'net') return;
  reloginShown = true;
  log(`⚠️ 執行程式被登出（${why}），派工和額度會停住，請重新登入。`);
  if (process.platform !== 'darwin') return;
  const home = os.homedir(), mjs = path.join(home, '.ai-office', 'relogin.mjs'), cmd = path.join(home, 'Desktop', 'AI工作室-重新登入.command');
  try {
    if (fs.existsSync(mjs)) spawn(process.execPath, [mjs], { detached: true, stdio: 'ignore' }).unref();
    else if (fs.existsSync(cmd)) spawn('open', [cmd], { detached: true, stdio: 'ignore' }).unref();
  } catch (e) { log('打不開重新登入視窗：', e.message); }
}
let { data: { user }, error: uErr } = await sb.auth.getUser();
while (!user && netErr(uErr)) { // 開機時網路還沒好：等網路，不要跳視窗
  console.error('連不上網路，30 秒後再試…'); await new Promise((r) => setTimeout(r, 30_000));
  ({ data: { user }, error: uErr } = await sb.auth.getUser());
}
if (!user) { // 開機時就是登出狀態：跳出登入視窗，然後等，不要結束（開機自動啟動時才不會一直重開）
  console.error('還沒登入。請輸入執行程式密碼（或執行 npm run login）。');
  if ((await autoLogin()) === 'ok') ({ data: { user } } = await sb.auth.getUser());
  if (!user) askRelogin('啟動時沒有登入');
  while (!user) { await new Promise((r) => setTimeout(r, 30_000)); ({ data: { user } } = await sb.auth.getUser()); }
  reloginShown = false;
}
log(`已登入：${user.email}`);
await ensureAutoLogin(user);

sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') askRelogin('SIGNED_OUT'); });
setInterval(async () => { const { data, error } = await sb.auth.getUser(); if (!data?.user && error && !netErr(error)) askRelogin(error.message); }, 5 * 60_000);

// 代跑主機（管理員）會替所有成員跑 AI；一般成員只跑自己的。
const { data: isAdmin } = await sb.rpc('is_admin');
const HOST = isAdmin === true;
log(HOST ? '👑 代跑主機模式：這台電腦會替所有成員跑他們連結好的 AI。' : '一般模式：只跑你自己的 AI。');

// ---------- 準備 AI ----------
const installed = {};
for (const k of ['claude', 'codex', 'gemini', 'gpt']) {
  const acfg = cfg.agents[k] || {};
  installed[k] = acfg.enabled !== false && (await checkInstalled(k, acfg));
  log(`${KIND_NAME[k].padEnd(7)} ${installed[k] ? '已安裝' : '未安裝或未啟用'}`);
}

const ready = new Map(); // agent_id -> { agent, kind, cfg, dir, env }
const names = new Map(); // owner -> 顯示名稱

let first = true;
async function refreshAgents() {
  let q = sb.from('agents').select('*');
  if (!HOST) q = q.eq('owner', user.id);
  const { data: agents, error } = await q;
  if (error) { log('讀取 AI 帳號失敗：', error.message); return; }
  const { data: profs } = await sb.from('profiles').select('id,display_name');
  for (const p of profs || []) names.set(p.id, p.display_name || p.id.slice(0, 8));
  const now = new Date().toISOString();
  for (const a of agents) {
    const acfg = cfg.agents[a.kind] || {};
    const mine = a.owner === user.id;
    // Gemini（Antigravity）的登入在這台電腦的鑰匙圈：只有代跑主機本人、而且已登入時能用
    const env = !installed[a.kind] ? null : a.kind === 'gemini' ? (mine && (await agyLoggedIn(acfg)) ? {} : null) : envFor(a.owner, a.kind, mine);
    const ok = env !== null;
    const was = ready.get(a.id);
    if (ok) {
      const dir = mine ? path.join(cfg.workspaceRoot, a.kind) : path.join(cfg.workspaceRoot, 'members', a.owner.slice(0, 8), a.kind);
      fs.mkdirSync(dir, { recursive: true });
      ready.set(a.id, { agent: a, kind: a.kind, cfg: acfg, dir, env });
    } else ready.delete(a.id);
    const changed = first || Boolean(was) !== ok;
    if (a.runner_ready !== ok || changed) await sb.from('agents').update({ runner_ready: ok, last_seen: now }).eq('id', a.id);
    if (changed) log(`${ok ? '✅' : '⏸'} ${names.get(a.owner) || ''} 的 ${KIND_NAME[a.kind]}${ok ? ' 可以使用' : ' 尚未連結'}`);
  }
  first = false;
}
await refreshAgents();
if (!ready.size) console.warn('目前沒有任何 AI 可以使用。請確認 AI 工具已安裝、已登入。');

// 上次異常結束時留下的「執行中」任務標成失敗
{
  const ids = [...ready.keys()];
  if (ids.length) {
    await sb.from('tasks').update({ status: 'done', finished_at: new Date().toISOString() }).in('agent_id', ids).eq('status', 'running').eq('note', '直接使用');
    await sb.from('tasks').update({ status: 'failed', finished_at: new Date().toISOString(), note: '執行程式重新啟動，任務中斷' })
      .in('agent_id', ids).eq('status', 'running');
  }
}

// ---------- 心跳 ----------
const beat = async () => {
  const ids = [...ready.keys()];
  if (ids.length) await sb.from('agents').update({ last_seen: new Date().toISOString() }).in('id', ids);
};
const beatTimer = setInterval(beat, 30_000);

// ---------- 剩餘額度（5 小時、每週）----------
let quotaColWarned = false;
async function saveQuota(agentId, q) {
  if (!q) return;
  const slot = ready.get(agentId); const old = slot?.agent.quota || {};
  const merged = { ...old, ...q, at: new Date().toISOString() };
  if (JSON.stringify({ ...old, at: 0 }) === JSON.stringify({ ...merged, at: 0 }) && Date.now() - Date.parse(old.at || 0) < 30 * 60_000) return; // 沒變也每 30 分鐘記一次時間，網頁才知道資料是新的
  const { error } = await sb.from('agents').update({ quota: merged }).eq('id', agentId);
  if (error) { if (!quotaColWarned) { quotaColWarned = true; log('記錄額度失敗（資料庫可能還沒加 quota 欄位）：', error.message); } return; }
  if (slot) slot.agent.quota = merged;
}
async function checkGeminiQuota() {
  for (const [id, slot] of ready) if (slot.kind === 'gemini') saveQuota(id, await geminiQuota(agyCmd(slot.cfg)));
}
function checkCodexQuota() {
  for (const [id, slot] of ready) if (slot.kind === 'codex') saveQuota(id, codexQuota(slot.env?.CODEX_HOME));
}
// Anthropic 的額度查詢有頻率限制：每個帳號最多 10 分鐘查一次，被擋（429）就照它說的時間再等
const claudeNext = new Map(); // agent_id -> 下次可以查的時間
async function checkClaudeQuota() {
  for (const [id, slot] of ready) {
    if (slot.kind !== 'claude' || Date.now() < (claudeNext.get(id) || 0)) continue;
    claudeNext.set(id, Date.now() + 10 * 60_000);
    let token = slot.env?.CLAUDE_CODE_OAUTH_TOKEN || null;
    if (!token && slot.agent.owner === user.id) {
      let c = hostClaudeCred();
      if (c && c.expiresAt && c.expiresAt < Date.now() + 60_000) { // 過期了就不要打 API（只會被擋），先讓 CLI 換新
        if (await refreshHostClaude(cfg.agents?.claude?.command)) c = hostClaudeCred();
        if (!c || c.expiresAt < Date.now()) continue;
      }
      token = c?.token || null;
    }
    const q = await claudeUsage(token);
    if (q?.retryAfter) { claudeNext.set(id, Date.now() + Math.max(10 * 60, q.retryAfter) * 1000); continue; }
    saveQuota(id, q);
  }
}

// ---------- 執行 ----------
const busy = new Map(); // agent_id -> { taskId, abort }

async function usedToday(agentId) {
  const { count } = await sb.from('tasks').select('id', { count: 'exact', head: true })
    .eq('agent_id', agentId).in('status', ['running', 'done', 'failed']).gte('started_at', startOfToday().toISOString())
    .or('note.is.null,note.neq.直接使用');
  return count || 0;
}

async function conversationPrompt(task, prompt) {
  try {
    const [{ data: conv }, { data: prev }] = await Promise.all([
      sb.from('conversations').select('title,project_id').eq('id', task.conversation_id).maybeSingle(),
      sb.from('tasks').select('id,agent_id,owner,created_by,status,spec').eq('conversation_id', task.conversation_id).lt('id', task.id).in('status', ['done', 'failed']).order('id', { ascending: false }).limit(12),
    ]);
    const { data: proj } = conv?.project_id ? await sb.from('projects').select('name').eq('id', conv.project_id).maybeSingle() : { data: null };
    const me_ = names.get(task.created_by || task.owner) || '同事';
    if (!prev?.length) return `（這是專案「${proj?.name || ''}」裡的對話「${conv?.title || ''}」，下指令的是 ${me_}）\n\n${prompt}`;
    const { data: dets } = await sb.from('task_details').select('task_id,prompt,result').in('task_id', prev.map((t) => t.id));
    const dm = new Map((dets || []).map((d) => [d.task_id, d]));
    let budget = 14000; const lines = [];
    for (const t of prev) { // 新到舊，超過長度就停
      const d = dm.get(t.id); if (!d) continue;
      const ai = `${names.get(t.owner) || ''}的 ${KIND_NAME[ready.get(t.agent_id)?.kind] || 'AI'}`;
      const one = `【${names.get(t.created_by || t.owner) || '同事'} → ${ai}】${t.spec?.media ? '（產圖／產影片）' : ''}\n${(d.prompt || '').slice(0, 2000)}\n【${ai} 回覆】${t.status === 'failed' ? '（失敗）' : ''}\n${(d.result || '').slice(0, 3000)}`;
      if (budget - one.length < 0) break; budget -= one.length; lines.unshift(one);
    }
    return `這是專案「${proj?.name || ''}」裡的對話「${conv?.title || ''}」。大家輪流在這個對話裡下指令，前面的內容如下（舊到新）：\n=====\n${lines.join('\n-----\n')}\n=====\n\n現在 ${me_} 說：\n${prompt}`;
  } catch (e) { log('讀對話紀錄失敗：' + e.message); return prompt; }
}

async function runTask(task, slot) {
  const abort = new AbortController();
  busy.set(task.agent_id, { taskId: task.id, abort });
  const timer = setTimeout(() => abort.abort(), cfg.timeoutMinutes * 60_000);
  let status = 'failed', note = null, result = '', cost = null;
  const who = names.get(task.owner) || '';
  try {
    const { data: det } = await sb.from('task_details').select('prompt,result').eq('task_id', task.id).maybeSingle();
    let prompt = det?.prompt?.trim() || task.title;
    // 接力：把前一步的結果交給這一步
    if (task.chain) {
      const { data: prev } = await sb.from('tasks').select('id,agent_id,step').eq('chain', task.chain).eq('status', 'done').lt('step', task.step).order('step', { ascending: false }).limit(1).maybeSingle();
      if (prev) {
        const { data: pd } = await sb.from('task_details').select('result').eq('task_id', prev.id).maybeSingle();
        const pk = ready.get(prev.agent_id)?.kind;
        if (pd?.result) prompt = `這是一件接力工作。前一棒（${KIND_NAME[pk] || 'AI'}）已經完成，它的結果如下：\n-----\n${pd.result.slice(0, 12000)}\n-----\n\n現在輪到你，你這一棒要做的是：\n${prompt}`;
      }
    }
    // 專案對話：把同一個對話前面的內容交給 AI，讓它接得上
    if (task.conversation_id && !task.spec?.media) prompt = await conversationPrompt(task, prompt);
    // 產圖／產影片：先估點數，等主人確認後才真的產
    const media = task.spec?.media;
    if (media) prompt = await mediaPrompt(task, prompt);
    // 告訴 AI 有哪些產圖、產影片的工具可以用
    else if (slot.kind === 'claude' || slot.kind === 'codex') prompt += `\n\n（工具提示：如果這件工作需要產生圖片或影片，你可以用已連結的 MCP 工具：openart（OpenArt）、higgsfield1（Higgsfield）。做完請在回覆裡附上成品的網址。不需要就忽略這段。）`;
    // 額度不足交接：把上一位做到一半的進度交給接手的 AI
    if (task.handoffs > 0 && det?.result) prompt = `${prompt}\n\n（上一位 AI 做到一半額度用完了，以下是它的進度，請接著完成）\n-----\n${det.result.slice(0, 12000)}`;
    log(`▶ ${who} 的 ${KIND_NAME[slot.kind]} 開始：${task.title}`);
    const r = await EXECUTORS[slot.kind](prompt, slot.cfg, { cwd: slot.dir, signal: abort.signal, env: slot.env });
    result = r.result || '';
    cost = r.cost ?? null;
    if (r.quota) saveQuota(task.agent_id, r.quota);
    if (slot.kind === 'codex') saveQuota(task.agent_id, codexQuota(slot.env?.CODEX_HOME));
    if (abort.signal.aborted) { status = 'failed'; note = '超過時間上限或已停止'; }
    else { status = r.ok ? 'done' : 'failed'; note = r.note || null; }
  } catch (e) {
    note = String(e?.message || e).slice(0, 300);
  } finally {
    clearTimeout(timer);
    busy.delete(task.agent_id);
  }
  const { data: cur } = await sb.from('tasks').select('status').eq('id', task.id).single();
  // 估價階段結束：停在「等你確認」，不算完成
  if (task.spec?.media && !task.spec.approved && status === 'done' && cur?.status !== 'cancelled') {
    const m = result.match(/ESTIMATE\s*(\{[^}]*\})/); let est = {};
    try { est = JSON.parse(m?.[1] || '{}'); } catch {}
    const clean = result.replace(/ESTIMATE\s*\{[^}]*\}/, '').trim();
    await sb.from('task_details').update({ result: clean.slice(0, 20000) }).eq('task_id', task.id);
    const cost = est.cost ?? null, bal = est.balance ?? null, cap = task.spec.cap ?? null;
    await sb.from('tasks').update({ status: 'review', spec: { ...task.spec, estimate: { cost, balance: bal, at: Date.now() } },
      note: `預估 ${cost ?? '?'} 點${bal != null ? `・剩 ${bal} 點` : ''}${cap != null && cost != null && cost > cap ? `・超過上限 ${cap} 點` : ''}・等你確認` }).eq('id', task.id);
    log(`💰 ${who} 的產圖工作估價完成，等確認：${task.title}`);
    tick(); return;
  }
  await sb.from('task_details').update({ result: result.slice(0, 20000) }).eq('task_id', task.id);
  // 做到一半額度用完：交給同一個人的另一個 AI 接手
  if (status === 'failed' && cur?.status !== 'cancelled' && !abort.signal.aborted && QUOTA_RE.test(`${note || ''} ${result.slice(-500)}`) && (task.handoffs || 0) < 2) {
    const alt = await altAgent(task.agent_id);
    if (alt) {
      const { error } = await sb.from('tasks').update({ status: 'queued', agent_id: alt, started_at: null, handoffs: (task.handoffs || 0) + 1, note: `${KIND_NAME[slot.kind]} 額度用完，交接給 ${KIND_NAME[ready.get(alt).kind]}` }).eq('id', task.id);
      if (!error) { log(`🔁 ${who} 的 ${KIND_NAME[slot.kind]} 額度用完，交接給 ${KIND_NAME[ready.get(alt).kind]}：${task.title}`);
      tick(); return; }
    }
  }
  if (cur?.status !== 'cancelled') {
    await sb.from('tasks').update({ status, note, cost_usd: cost, finished_at: new Date().toISOString() }).eq('id', task.id);
    if (status === 'done') saveOutputs(sb, { ...task, finished_at: new Date().toISOString() }, result);
    if (slot.kind === 'gemini') checkGeminiQuota();
  }
  if (task.chain) await advanceChain(task, cur?.status === 'cancelled' ? 'cancelled' : status);
  log(`${status === 'done' ? '✔' : '✖'} ${who} 的 ${KIND_NAME[slot.kind]} ${status === 'done' ? '完成' : '失敗'}：${task.title}${note ? '（' + note + '）' : ''}`);
  tick();
}

// ---------- 產圖／產影片 ----------
const SERVICE = {
  openart: { tool: 'openart', name: 'OpenArt',
    balance: 'openart_account_get', cost: 'openart_model_cost（帶 model、mode、params）',
    upload: '先用 openart_upload_sign 取得上傳網址，用 curl 下載上面的檔案再 PUT 上去，接著 openart_upload_metadata_get 等它被接受，拿到 {type:"image", id, label}；起始畫面放 params.startFrame、結尾畫面放 params.endFrame、其他參考放 params.visualReferences 陣列',
    gen: (k) => `openart_generate_${k}（model、mode、params）送出，接著用 openart_creation_wait(historyId) 等到完成（影片可能要叫好幾次）` },
  higgsfield: { tool: 'higgsfield1', name: 'Higgsfield',
    balance: 'balance', cost: (k) => `estimate_${k}_cost（params 跟產生時完全一樣）`,
    upload: '先用 media_import_url 把上面的檔案網址匯入（或 media_upload → curl PUT → media_confirm），拿到 media_id，放進 params.medias：[{value: media_id, role: 角色}]；不能直接放網址',
    gen: (k) => `generate_${k}（params 裡放 model 與下面的參數）送出，再用 jobs_wait 等到完成` },
};
const ROLE = { ref: '參考', start: '起始畫面', end: '結尾畫面', start_image: '起始畫面', end_image: '結尾畫面', image_references: '參考圖', video_references: '參考影片', audio_references: '參考聲音', mask: '遮罩' };
async function mediaPrompt(task, base) {
  const m = task.spec.media, sv = SERVICE[m.service] || SERVICE.openart, k = m.kind === 'video' ? 'video' : 'image';
  const params = { ...(m.params || m.options || {}) };
  const refs = [];
  for (const r of task.spec.refs || []) {
    const { data } = await sb.storage.from('attachments').createSignedUrl(r.path, 7200);
    if (data?.signedUrl) refs.push(`- 角色 ${r.role}（${ROLE[r.role] || r.role}），檔名 ${r.name}：${data.signedUrl}`);
  }
  let desc = base;
  if (m.style) desc += `\n風格：${m.style}`;
  if (m.negative) desc += `\n不要出現：${m.negative}`;
  const cost = typeof sv.cost === 'function' ? sv.cost(k) : sv.cost;
  const what = `平台：${sv.name}（MCP 工具伺服器 ${sv.tool}）
要產生：${k === 'video' ? '影片' : '圖片'}
模型 id：${m.model || '（主人沒指定，請依描述挑一個最適合、價格合理的）'}${m.mode ? `\nmode：${m.mode}` : ''}
主人選定的參數（照抄進 params，沒列出的用平台預設，不要自己改）：${JSON.stringify(params)}
${refs.length ? `參考檔（網址兩小時內有效）：\n${refs.join('\n')}\n上傳方式：${sv.upload}\n` : ''}描述（prompt，可以潤飾成更具體的英文描述，但不要改變意思）：
${desc}`;
  if (!task.spec.approved) return `這是一件產圖／產影片工作的「估價」階段。絕對不要產生任何圖片或影片，也不要上傳檔案或做任何會扣點數的事。
請用 ${sv.tool} 的工具：1) 用 ${sv.balance} 查帳號剩多少點；2) 用 ${cost} 估這次要花多少點；3) 檢查參數是否有這個模型不支援的地方，有的話說明要怎麼改。
用繁體中文簡短回報，最後一行一定要輸出：ESTIMATE {"cost": 數字或 null, "balance": 數字或 null}

${what}`;
  const cap = task.spec.cap;
  return `這是一件產圖／產影片工作，主人已經確認點數，請開始產生。
步驟：${refs.length ? '先上傳參考檔；' : ''}再用 ${cost} 確認價格${cap != null ? `，總共超過 ${cap} 點就停下來說明，不要產生` : ''}；然後用 ${sv.gen(k)}。
做好後用繁體中文簡短回報花了多少點，並把每個成品的直接下載網址各放一行（只貼網址）。

${what}`;
}

// ---------- 接力 & 交接 ----------
const QUOTA_RE = /usage limit|rate.?limit|quota|limit reached|額度|429|too many requests/i;
async function quotaLow(agentId) {
  const { data } = await sb.from('agents').select('quota').eq('id', agentId).maybeSingle();
  const q = data?.quota, now = Date.now() / 1000;
  return ['five_hour', 'seven_day'].some((k) => q?.[k] && q[k].used >= 95 && (!q[k].resets_at || q[k].resets_at > now));
}
// 同一個人、另一個已連結而且還有額度的 AI（依主人設定的交接順序）
async function altAgent(agentId) {
  const me = ready.get(agentId); if (!me) return null;
  const { data: prof } = await sb.from('profiles').select('handoff_order').eq('id', me.agent.owner).maybeSingle();
  const order = Array.isArray(prof?.handoff_order) && prof.handoff_order.length ? prof.handoff_order : ['claude', 'codex'];
  const cands = [...ready.values()].filter((s) => s.agent.owner === me.agent.owner && s.agent.id !== agentId && order.includes(s.kind))
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  for (const c of cands) if (!(await quotaLow(c.agent.id))) return c.agent.id;
  return null;
}
// 一步結束：成功就叫下一棒開工，失敗或停止就把後面的步驟取消
async function advanceChain(task, status) {
  const { data: next } = await sb.from('tasks').select('id,step').eq('chain', task.chain).eq('status', 'waiting').order('step').limit(1).maybeSingle();
  if (!next) return;
  if (status === 'done') {
    await sb.from('tasks').update({ status: 'queued', created_at: new Date().toISOString() }).eq('id', next.id).eq('status', 'waiting');
    log(`🏃 接力：交棒給第 ${next.step} 步`);
  } else {
    await sb.from('tasks').update({ status: 'cancelled', finished_at: new Date().toISOString(), note: '前一步沒有完成，接力停止' }).eq('chain', task.chain).eq('status', 'waiting');
  }
}

let ticking = false, again = false;
async function tick() {
  if (ticking) { again = true; return; }
  ticking = true;
  try {
    const free = [...ready.keys()].filter((id) => !busy.has(id));
    if (!free.length) return;
    const { data: queued } = await sb.from('tasks').select('*')
      .eq('status', 'queued').in('agent_id', free).order('created_at').limit(50);
    const seen = new Set();
    for (const t of queued || []) {
      if (seen.has(t.agent_id) || busy.has(t.agent_id)) continue;
      const slot = ready.get(t.agent_id);
      if (!slot || slot.agent.owner !== t.owner) continue; // 任務一定要給座位主人的帳號跑
      seen.add(t.agent_id);
      if ((await usedToday(t.agent_id)) >= slot.agent.daily_limit) {
        await sb.from('tasks').update({ status: 'failed', finished_at: new Date().toISOString(), note: `已達今日上限 ${slot.agent.daily_limit} 件` }).eq('id', t.id);
        continue;
      }
      if ((t.handoffs || 0) < 2 && (await quotaLow(t.agent_id))) {
        const alt = await altAgent(t.agent_id);
        if (alt) {
          const { error } = await sb.from('tasks').update({ agent_id: alt, handoffs: (t.handoffs || 0) + 1, note: `${KIND_NAME[slot.kind]} 額度不足，交接給 ${KIND_NAME[ready.get(alt).kind]}` }).eq('id', t.id).eq('status', 'queued');
          if (!error) { again = true; continue; }
        }
      }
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

// ---------- 連結 AI 帳號（只有代跑主機處理）----------
async function checkLinks() {
  if (!HOST) return;
  const { data } = await sb.from('link_requests').select('*').eq('status', 'pending').order('created_at').limit(10);
  for (const r of data || []) {
    if (!installed[r.kind] && r.action === 'link') {
      await sb.from('link_requests').update({ status: 'failed', message: `代跑電腦還沒安裝 ${KIND_NAME[r.kind]}。`, updated_at: new Date().toISOString() }).eq('id', r.id);
      continue;
    }
    handleLink(sb, r, cfg, () => refreshAgents().then(tick));
  }
}

// ---------- 即時通知 + 定時檢查 ----------
const ownerFilter = HOST ? {} : { filter: `owner=eq.${user.id}` };
let ch = sb.channel('runner')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', ...ownerFilter }, (p) => {
    const row = p.new;
    if (row?.status === 'queued') tick();
    if (row?.status === 'cancelled') {
      const b = busy.get(row.agent_id);
      if (b && b.taskId === row.id) { log('■ 已停止：', row.title); b.abort.abort(); }
    }
  })
  .on('postgres_changes', { event: '*', schema: 'public', table: 'agents', ...ownerFilter }, (p) => {
    const s = p.new && ready.get(p.new.id);
    if (s) s.agent.daily_limit = p.new.daily_limit;
    if (p.eventType === 'INSERT') refreshAgents().then(tick);
  });
if (HOST) ch = ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'link_requests' }, () => checkLinks());
ch.subscribe((st) => { if (st === 'SUBSCRIBED') log('已連上辦公室，等待派工中…（按 Ctrl+C 結束）'); });

setTimeout(() => backfillOutputs(sb), 20_000);
const pollTimer = setInterval(() => { tick(); checkLinks(); }, 15_000);
const refreshTimer = setInterval(() => refreshAgents(), 5 * 60_000);
tick();
checkLinks();

// ---------- 平常直接使用 Claude / Codex 也顯示 ----------
const activity = startActivity({
  sb, user,
  agentFor: (kind) => [...ready.values()].find((x) => x.agent.owner === user.id && x.kind === kind)?.agent
    || null,
  isBusy: (id) => busy.has(id),
  onQuota: (kind, rl) => {
    const a = [...ready.values()].find((x) => x.agent.owner === user.id && x.kind === kind)?.agent;
    if (a) saveQuota(a.id, kind === 'claude' ? claudeFromStatus(rl) : rl);
  },
  onStop: (kind) => { if (kind === 'codex') checkCodexQuota(); if (kind === 'claude') checkClaudeQuota(); if (kind === 'gemini') checkGeminiQuota(); },
});
const quotaTimer = setInterval(() => { checkCodexQuota(); checkClaudeQuota(); checkGeminiQuota(); }, 5 * 60_000);
checkCodexQuota(); checkClaudeQuota(); checkGeminiQuota();

// ---------- 結束 ----------
async function shutdown() {
  log('正在結束…');
  clearInterval(beatTimer); clearInterval(pollTimer); clearInterval(refreshTimer); clearInterval(quotaTimer);
  for (const b of busy.values()) b.abort.abort();
  await activity.stop().catch(() => {});
  const ids = [...ready.keys()];
  if (ids.length) await sb.from('agents').update({ runner_ready: false }).in('id', ids);
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
