import { createClient } from '@supabase/supabase-js';
import { createOffice, TEAMS, KINDS, TC, FAMILIES, FICON } from './office.js';
import { CATALOG, ROLE_NAME } from './media.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const hm = (t) => new Date(t).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });
const span = (ms) => { const s = Math.max(1, Math.round(ms / 1000)); return s < 60 ? `${s} 秒` : s < 3600 ? `${Math.floor(s / 60)} 分` : `${Math.floor(s / 3600)} 小時 ${Math.floor((s % 3600) / 60)} 分`; };
const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const STATUS = { waiting: '等前一棒', review: '等你確認點數', queued: '排隊中', running: '執行中', done: '完成', failed: '失敗', cancelled: '已取消' };

const URL_ = import.meta.env.VITE_SUPABASE_URL, KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const gate = $('gate'), gBody = $('gBody');
function showGate(html) { $('app').hidden = true; gate.hidden = false; gBody.innerHTML = html; }

const sb = URL_ && KEY ? createClient(URL_, KEY) : null;
if (!sb) showGate('<p>還沒設定 Supabase。請在 Cloudflare Pages（或本機的 <code>.env.local</code>）填入 <code>VITE_SUPABASE_URL</code> 和 <code>VITE_SUPABASE_ANON_KEY</code>。</p>');

/* ---------- 登入 ---------- */
function loginScreen(msg = '') {
  showGate(`<p>登入後才能派工和操作。輸入你受邀的 email，我們會寄一封登入信給你。</p>
  <form id="fLogin"><input id="lEmail" type="email" autocomplete="email" required placeholder="you@example.com">
  <button class="pri">寄登入信</button></form><p id="lMsg" class="${msg ? 'err' : ''}">${esc(msg)}</p>
  <p><button id="lBack" type="button">← 先回去看看就好</button></p>`);
  $('lBack').onclick = () => { if (started) { gate.hidden = true; $('app').hidden = false; } else location.reload(); };
  $('fLogin').onsubmit = async (e) => {
    e.preventDefault();
    const email = $('lEmail').value.trim();
    $('lMsg').className = ''; $('lMsg').textContent = '寄送中…';
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: false } });
    if (error) { $('lMsg').className = 'err'; $('lMsg').textContent = '寄送失敗：這個 email 可能還沒被邀請。'; return; }
    gBody.innerHTML = `<p>登入信已寄到 <b>${esc(email)}</b>。打開信，點裡面的「Sign in」連結就會回到這裡並登入。</p><p>沒收到的話，看一下垃圾信件匣；或過一分鐘再試一次。</p>`;
  };
}

/* ---------- 第一次進來：名字和角色族群 ---------- */
const famPicker = (taken, cur) => FAMILIES.map((f, i) => `<label class="${taken.has(i) ? 'taken' : ''}"><input type="radio" name="acc" value="${i}" ${i === cur ? 'checked' : ''}><b class="fi">${FICON[i]}</b>${f.name}<small>${f.desc}${taken.has(i) ? '（有人用了）' : ''}</small></label>`).join('');
async function onboarding(user) {
  const { data: profs } = await sb.from('profiles').select('accessory');
  const taken = new Set((profs || []).map((p) => p.accessory));
  const first = FAMILIES.map((_, i) => i).find((i) => !taken.has(i)) ?? 0;
  showGate(`<p>歡迎！先選你的角色族群。你的 4 個 AI 會是同一種造型、不同顏色，大家一眼就認得出是你的。</p>
  <form id="fProf"><input id="pName" maxlength="20" required placeholder="你的名字（顯示給同事看）">
  <div class="accs">${famPicker(taken, first)}</div>
  <button class="pri">進入辦公室</button></form><p id="pMsg"></p>`);
  $('fProf').onsubmit = async (e) => {
    e.preventDefault();
    const accessory = +document.querySelector('input[name=acc]:checked').value;
    const { error } = await sb.from('profiles').insert({ id: user.id, display_name: $('pName').value.trim(), accessory });
    if (error) { $('pMsg').className = 'err'; $('pMsg').textContent = '儲存失敗：' + error.message; return; }
    await sb.from('agents').upsert(KINDS.map((kind) => ({ owner: user.id, kind })), { onConflict: 'owner,kind', ignoreDuplicates: true });
    start(user);
  };
}

/* ---------- 主畫面 ---------- */
let office = null, me = null, guest = false, started = false, pending = false, admin = false;
const ACTIVE = ['claude', 'gemini', 'codex']; // 辦公室放這三組（GPT 只代跑文字工作，不進辦公室）
const S = { profiles: new Map(), agents: new Map(), tasks: new Map(), projects: new Map() };
let pf = '';
let lf = 'all';

async function load() {
  const since = today0().toISOString();
  const [p, a, t1, t2] = await Promise.all([
    sb.from('profiles').select('*'),
    sb.from('agents').select('*').order('created_at'),
    sb.from('tasks').select('*').gte('created_at', since).order('created_at', { ascending: false }).limit(300),
    sb.from('tasks').select('*').in('status', ['waiting', 'queued', 'review', 'running']),
  ]);
  S.profiles = new Map((p.data || []).map((x) => [x.id, x]));
  S.agents = new Map((a.data || []).map((x) => [x.id, x]));
  S.tasks = new Map([...(t1.data || []), ...(t2.data || [])].map((x) => [x.id, x]));
  if (!guest) { const pr = await sb.from('projects').select('*').order('created_at'); S.projects = new Map((pr.data || []).map((x) => [x.id, x])); }
  drawProjSelects();
}

// 剩餘額度：quota = { five_hour: { used, resets_at }, seven_day: {...} }
const qw = (a, k) => { const w = a.quota?.[k]; if (!w) return null; return !w.resets_at || w.resets_at * 1000 > Date.now() ? w : { used: 0, resets_at: null, reset: true }; };
const quotaLeft = (a) => Math.min(...['five_hour', 'seven_day'].map((k) => { const w = qw(a, k); return w?.used != null ? 100 - w.used : 100; }));
function resetText(sec) {
  if (!sec) return '';
  const d = new Date(sec * 1000), ms = d - Date.now();
  if (ms < 3600e3) return `${Math.max(1, Math.round(ms / 60e3))} 分後重置`;
  if (ms < 24 * 3600e3) return `${Math.floor(ms / 3600e3)} 時 ${Math.round((ms % 3600e3) / 60e3)} 分後重置`;
  return `週${'日一二三四五六'[d.getDay()]} ${hm(d.toISOString())} 重置`;
}
function quotaHtml(a) {
  const rows = [['five_hour', '5 小時'], ['seven_day', '本週']].map(([k, label]) => {
    const w = qw(a, k);
    if (!w) return `<div class="qr"><span>${label}</span><div class="q"><i style="width:100%;opacity:.25"></i></div><small>還沒有資料</small></div>`;
    const left = w.used != null ? Math.max(0, Math.round(100 - w.used)) : null;
    return `<div class="qr"><span>${label}</span><div class="q"><i class="${left != null && left < 20 ? 'low' : ''}" style="width:${left ?? 100}%"></i></div><small><b>${left != null ? '剩 ' + left + '%' : '—'}</b> ${w.reset ? '已重置' : resetText(w.resets_at)}</small></div>`;
  }).join('');
  const at = a.quota?.at ? Date.parse(a.quota.at) : 0, old = at && Date.now() - at > 3 * 3600e3;
  return `<div class="qa${old ? ' stale' : ''}">${rows}${old ? `<small class="qs">⚠ 額度資料停在 ${new Date(at).getMonth() + 1}/${new Date(at).getDate()} ${hm(a.quota.at)}，可能不準</small>` : ''}</div>`;
}
// 心跳每 30 秒一次；給 5 分鐘緩衝，網路短暫斷線時角色才不會消失
const online = (a) => a.runner_ready && a.last_seen && Date.now() - new Date(a.last_seen).getTime() < 5 * 60_000;
function usedToday(agentId) {
  const t0 = today0().getTime();
  return [...S.tasks.values()].filter((t) => t.agent_id === agentId && t.started_at && new Date(t.started_at).getTime() >= t0 && t.status !== 'cancelled').length;
}
function agentView() {
  const byKind = {};
  const list = [...S.agents.values()].sort((x, y) => new Date(x.created_at) - new Date(y.created_at));
  return list.map((a) => {
    const team = KINDS.indexOf(a.kind);
    byKind[a.kind] = (byKind[a.kind] ?? -1) + 1;
    const prof = S.profiles.get(a.owner);
    const ts = [...S.tasks.values()].filter((t) => t.agent_id === a.id);
    const run = ts.find((t) => t.status === 'running'), q = ts.find((t) => t.status === 'queued');
    // 接力：正在做第幾步，或是排在下一棒
    const rv = ts.find((t) => t.status === 'review');
    const cur = run || q, cs = cur?.chain ? chainOf(cur.chain) : null;
    let relay = cs ? { label: `接力 ${cs.indexOf(cur) + 1}/${cs.length}` } : rv ? { label: '💰 等你確認點數' } : null;
    if (!relay) { const w = ts.find((t) => t.status === 'waiting'); const ws = w && chainOf(w.chain); const act = ws?.find((t) => t.status === 'running' || t.status === 'queued');
      if (act && ws.filter((t) => t.status === 'waiting')[0] === w) relay = { label: '下一棒', from: act.agent_id }; }
    const state = run ? 'working' : q ? 'queued' : online(a) ? 'idle' : 'offline';
    // 閒置超過 30 分鐘（今天沒做完過工作也算）：去酒吧坐著喝一杯
    const lastEnd = Math.max(today0().getTime(), ...ts.map((t) => new Date(t.finished_at || t.started_at || t.created_at).getTime()));
    const barfly = state === 'idle' && Date.now() - lastEnd > 30 * 60_000;
    const sleepy = state === 'idle' && Date.now() - lastEnd > 5 * 3600_000; // 待機超過 5 小時：回帳篷睡覺
    return {
      id: a.id, a, team, slot: byKind[a.kind], mine: a.owner === me.id, ownerName: prof?.display_name || '同事', ownerId: a.owner, company: !!prof?.is_company,
      accessory: prof?.accessory ?? 0, state, task: run || q, startedAt: run?.started_at ? new Date(run.started_at).getTime() : null,
      lowQuota: a.owner === me.id && quotaLeft(a) < 20, relay, barfly, sleepy, sleepAt: lastEnd + 5 * 3600_000,
    };
  }).filter((v) => S.profiles.has(v.a.owner) && ACTIVE.includes(v.a.kind));
}

// 辦公室裡的角色：有連結 AI 的人用 AI 角色；沒連結 AI 的成員有一隻「人」角色，
// 他用別人的 AI 派工時，會走到那台 AI 的桌子旁邊（公司帳號就坐到大圓桌）。
const hasAI = (uid) => [...S.agents.values()].some((a) => a.owner === uid && ACTIVE.includes(a.kind) && a.runner_ready);
function officeViews(views) {
  const ai = views.filter((v) => hasAI(v.ownerId) || v.company);
  const people = [...S.profiles.values()].filter((p) => !p.is_company && !hasAI(p.id)).map((p) => {
    const ts = [...S.tasks.values()].filter((t) => t.created_by === p.id && t.owner !== p.id);
    const act = ts.find((t) => t.status === 'running') || ts.find((t) => t.status === 'queued');
    const lastEnd = Math.max(today0().getTime(), ...ts.map((t) => new Date(t.finished_at || t.started_at || t.created_at).getTime()));
    return { id: 'p-' + p.id, person: true, team: 0, ownerId: p.id, ownerName: p.display_name || '同事', accessory: p.accessory ?? 0, mine: p.id === me.id,
      state: act ? 'helping' : 'idle', target: act?.agent_id || null, camp: !act, barfly: false, sleepy: false, sleepAt: lastEnd + 5 * 3600_000 }; // 沒連結 AI 的人：坐在營火區
  });
  return [...ai, ...people];
}
function render() {
  const views = agentView();
  office?.sync(officeViews(views));
  renderTimeline(views.filter((v) => hasAI(v.ownerId) || v.company));
  const mine = views.filter((v) => v.mine).sort((x, y) => x.team - y.team);
  const working = views.filter((v) => v.state === 'working').length;
  $('st').textContent = `全辦公室工作中 ${working}・共 ${views.length} 位`;
  $('mine').innerHTML = mine.map((v) => {
    const used = usedToday(v.id), lim = v.a.daily_limit;
    const stt = { working: '工作中', queued: '排隊中', idle: '待命', offline: '離線' }[v.state];
    const line = v.task ? v.task.title : v.state === 'offline' ? (OFF[v.a.kind] || '還沒連結：按「連結我的 AI」') : '在休息區閒晃';
    return `<div class="mc" style="--c:${TC[v.team]}"><div class="mh"><span class="dot"></span><b>${TEAMS[v.team]}</b><span class="stt ${v.state === 'working' || v.state === 'queued' ? 'on' : ''}">${stt}</span></div>
    <div class="mt">${esc(line)}</div>${quotaHtml(v.a)}
    <div class="qm"><span class="lim">今日 ${used} /<input type="number" min="0" max="500" value="${lim}" data-lim="${v.id}" aria-label="${TEAMS[v.team]} 每日上限"> 件</span><button data-new="${v.id}">派工</button></div></div>`;
  }).join('');
  // 所有成員的額度：有連結的列出每個 AI；還沒連結的也列出來，寫「還沒連結」
  const qc = (a, k) => { const w = qw(a, k); const left = w?.used != null ? Math.max(0, Math.round(100 - w.used)) : null;
    return `<span class="oq"><i class="${left != null && left < 20 ? 'low' : ''}" style="width:${left ?? 0}%"></i></span><em>${left != null ? left + '%' : '—'}</em>`; };
  const people = [...S.profiles.values()].sort((x, y) => (y.id === me.id) - (x.id === me.id) || (x.display_name || '').localeCompare(y.display_name || ''));
  $('others').innerHTML = people.map((p) => {
    const nm = esc((p.id === me.id ? '你' : p.display_name || '同事'));
    const vs = views.filter((v) => v.ownerId === p.id && (v.a.runner_ready || v.a.quota)).sort((x, y) => x.team - y.team);
    if (!vs.length) return `<div class="or none"><span class="dot"></span><b>${nm}</b><span class="nl">還沒連結 AI</span></div>`;
    return vs.map((v) => `<div class="or" style="--c:${TC[v.team]}"><span class="dot"></span><b>${nm}・${TEAMS[v.team]}</b>`
      + `<small>5h</small>${qc(v.a, 'five_hour')}<small>週</small>${qc(v.a, 'seven_day')}</div>`).join('');
  }).join('');
  $('othSec').hidden = !people.length;
  if (admin) drawPending();
  $('runnerHint').hidden = !mine.length || mine.some((v) => v.state !== 'offline' && !OFF[v.a.kind]);
  // 今日完成
  const t0 = today0().getTime();
  const done = [...S.tasks.values()].filter((t) => t.status === 'done' && t.finished_at && new Date(t.finished_at).getTime() >= t0);
  const kindOf = (t) => S.agents.get(t.agent_id)?.kind;
  const mx = Math.max(1, ...KINDS.map((k) => done.filter((t) => kindOf(t) === k).length));
  $('chart').innerHTML = KINDS.map((k, i) => {
    if (!ACTIVE.includes(k)) return '';
    const all = done.filter((t) => kindOf(t) === k), my = all.filter((t) => (t.created_by || t.owner) === me.id).length;
    return `<div class="cr"><span>${TEAMS[i]}</span><div class="cb"><i style="width:${(my / mx) * 100}%;background:${TC[i]}"></i><i style="width:${((all.length - my) / mx) * 100}%;background:${TC[i]};opacity:.35"></i></div><b>${all.length}</b></div>`;
  }).join('') + `<p class="cn">深色是你的，淺色是同事的。今天共完成 ${done.length} 件。</p>`;
  office?.setDone?.(done.length);
  // 紀錄
  const rows = [...S.tasks.values()].filter((t) => t.note !== '直接使用' && ACTIVE.includes(S.agents.get(t.agent_id)?.kind) && (lf === 'all' || mineT(t)) && (!pf || String(t.project_id ?? '') === (pf === 'none' ? '' : pf)))
    .sort((x, y) => new Date(y.created_at) - new Date(x.created_at)).slice(0, 60);
  $('log').innerHTML = rows.length ? rows.map((t) => {
    const a = S.agents.get(t.agent_id), team = KINDS.indexOf(a?.kind), prof = S.profiles.get(t.owner);
    const startT = t.started_at || t.created_at;
    const sub = t.status === 'running' ? `執行中・已 ${span(Date.now() - new Date(t.started_at).getTime())}`
      : t.status === 'done' ? `完成・用時 ${span(new Date(t.finished_at) - new Date(t.started_at))}`
      : t.status === 'queued' ? '排隊中' + (t.note ? '・' + t.note : '') : `${STATUS[t.status]}${t.note ? '・' + t.note : ''}`;
    const ch = t.chain ? chainOf(t.chain) : null, chTag = ch && ch.length > 1 ? `<small class="rl">接力 ${ch.indexOf(t) + 1}/${ch.length}</small>` : '';
    return `<li class="${t.status === 'running' ? 'run' : ''} ${t.status === 'review' ? 'rv' : ''} ${mineT(t) ? 'me' : ''}" data-task="${t.id}"><div class="lt">${hm(startT)}<br><small>${t.finished_at ? hm(t.finished_at) : '—'}</small></div>
    <div class="lb"><div>${(() => { const who = t.created_by || t.owner, wp = S.profiles.get(who), other = who !== t.owner;
      return `<span class="chip" style="--c:${TC[team] || '#888'}"><b class="fi">${FICON[wp?.accessory ?? 0]}</b>${esc(who === me.id ? '你' : wp?.display_name || '同事')}${other ? '' : '・' + (TEAMS[team] || '?')}</span>${other ? `<small class="by">用 ${esc(t.owner === me.id ? '你' : prof?.display_name || '同事')} 的 ${TEAMS[team] || 'AI'}</small>` : ''}`; })()}</div>
    <div class="lx">${chTag}${t.project_id && S.projects.get(t.project_id) ? `<small class="pj">${esc(S.projects.get(t.project_id).name)}</small>` : ''}${esc(t.title)}</div><div class="ls st-${t.status}">${esc(sub)}</div></div></li>`;
  }).join('') : '<li class="empty">今天還沒有任何紀錄。</li>';
  $('legend').innerHTML = [...S.profiles.values()].map((p) => `<span><b class="fi">${FICON[p.accessory] || '❔'}</b>${esc(p.id === me.id ? '你' : p.display_name)}：${FAMILIES[p.accessory]?.name || ''}</span>`).join('');
}

/* ---------- 專案 ---------- */
const projList = () => [...S.projects.values()].filter((p) => !p.archived);
function drawProjSelects() {
  const opts = projList().map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  const keep = (id, html) => { const el = $(id); if (!el) return; const v = el.value; el.innerHTML = html; el.value = [...el.options].some((o) => o.value === v) ? v : el.options[0]?.value ?? ''; };
  keep('nProj', `<option value="">（不屬於專案）</option>${opts}<option value="new">＋ 新專案…</option>`);
  keep('pf', `<option value="">全部專案</option>${opts}<option value="none">沒有專案的</option>`);
  keep('wProj', `<option value="">全部專案</option>${opts}<option value="none">沒有專案的</option>`);
  $('pf').hidden = guest || !S.projects.size;
}
$('nProj').onchange = () => { $('nProjNew').hidden = $('nProj').value !== 'new'; if (!$('nProjNew').hidden) $('nProjNew').focus(); };
$('tProj').onchange = async () => { const t = S.tasks.get(openTask); if (!t) return; const v = $('tProj').value ? +$('tProj').value : null;
  const q = t.chain ? sb.from('tasks').update({ project_id: v }).eq('chain', t.chain).eq('owner', me.id) : sb.from('tasks').update({ project_id: v }).eq('id', t.id);
  const { error } = await q; if (!error) { for (const x of t.chain ? chainOf(t.chain) : [t]) if (x.owner === me.id) x.project_id = v; render(); } };
$('pf').onchange = () => { pf = $('pf').value; render(); };

/* ---------- 成果牆 ---------- */
let wall = [];
async function loadWall() {
  $('wMsg').textContent = '讀取中…'; $('wGrid').innerHTML = '';
  let q = sb.from('task_outputs').select('*').order('created_at', { ascending: false }).limit(200);
  const p = $('wProj').value; if (p === 'none') q = q.is('project_id', null); else if (p) q = q.eq('project_id', +p);
  const { data, error } = await q;
  if (error) { $('wMsg').textContent = /relation|does not exist|schema cache/i.test(error.message) ? '資料庫還沒更新：請先在 Supabase 執行 upgrade-7-projects.sql。' : '讀取失敗：' + error.message; return; }
  const paths = [...new Set(data.flatMap((o) => o.items.filter((x) => x.path).map((x) => x.path)))];
  const signed = new Map();
  for (let i = 0; i < paths.length; i += 100) {
    const { data: s } = await sb.storage.from('outputs').createSignedUrls(paths.slice(i, i + 100), 3600);
    (s || []).forEach((x) => x.signedUrl && signed.set(x.path, x.signedUrl));
  }
  wall = data.map((o) => ({ ...o, media: o.items.map((x) => ({ ...x, src: (x.path && signed.get(x.path)) || x.url })).filter((x) => x.src) }));
  drawWall();
}
function drawWall() {
  const ty = $('wType').value;
  const list = wall.filter((o) => !ty || (ty === 'text' ? !o.media.some((x) => x.type === 'image' || x.type === 'video') : o.media.some((x) => x.type === ty)));
  $('wMsg').textContent = list.length ? `共 ${list.length} 件` : '這裡還沒有成果。做完的工作會自動出現在這裡。';
  $('wGrid').innerHTML = list.map((o, i) => {
    const m = o.media.find((x) => x.type === 'image' || x.type === 'video'), prof = S.profiles.get(o.owner), pj = S.projects.get(o.project_id);
    const thumb = m ? (m.type === 'video' ? `<video src="${esc(m.src)}" muted loop playsinline preload="metadata"></video>` : `<img src="${esc(m.src)}" alt="" loading="lazy">`) : `<div class="wtx">${esc((o.summary || '（沒有文字）').slice(0, 220))}</div>`;
    return `<button type="button" class="wcard" data-i="${wall.indexOf(o)}"><div class="wth">${thumb}${o.media.length > 1 ? `<span class="wn">${o.media.length}</span>` : ''}</div>
      <div class="wmeta"><b>${esc(o.title || '')}</b><small>${pj ? esc(pj.name) + '・' : ''}${esc(prof?.display_name || '同事')}・${new Date(o.created_at).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })} ${hm(o.created_at)}</small></div></button>`;
  }).join('');
}
$('wGrid').addEventListener('mouseover', (e) => e.target.closest('.wcard')?.querySelector('video')?.play().catch(() => {}));
$('wGrid').addEventListener('mouseout', (e) => e.target.closest('.wcard')?.querySelector('video')?.pause());
$('wGrid').addEventListener('click', (e) => {
  const c = e.target.closest('.wcard'); if (!c) return; const o = wall[+c.dataset.i];
  $('lBody').innerHTML = `<h3>${esc(o.title || '')}</h3><div class="lmed">${o.media.map((x) => x.type === 'image' ? `<a href="${esc(x.src)}" target="_blank" rel="noopener"><img src="${esc(x.src)}" alt=""></a>`
    : x.type === 'video' ? `<video src="${esc(x.src)}" controls playsinline></video>` : x.type === 'audio' ? `<audio src="${esc(x.src)}" controls></audio>` : `<a href="${esc(x.src)}" target="_blank" rel="noopener">🔗 ${esc(x.src.slice(0, 80))}</a>`).join('')}</div>
    ${o.summary ? `<pre class="lsum">${esc(o.summary)}</pre>` : ''}<p class="hint">${o.media.some((x) => x.path) ? '檔案已存在辦公室的空間裡，點圖可以開原圖下載。' : ''}</p>`;
  $('dLight').showModal();
});
$('lClose').onclick = () => { $('lBody').innerHTML = ''; $('dLight').close(); };
$('wClose').onclick = () => $('dWall').close();
$('wProj').onchange = loadWall; $('wType').onchange = drawWall;
$('bWall').onclick = () => { $('wProj').value = pf && S.projects.has(+pf) ? pf : $('wProj').value; $('dWall').showModal(); loadWall(); };


/* ---------- 專案對話：專案底下很多對話，大家都能在對話裡下指令 ---------- */
const C = { proj: null, conv: null, convs: [], msgs: [], open: new Set() };
let cLoadT = null;
const aiName = (a) => a ? `${a.owner === me.id ? '我的' : (S.profiles.get(a.owner)?.display_name || '同事') + '的'} ${TEAMS[KINDS.indexOf(a.kind)] || 'AI'}` : 'AI';
const pname = (id) => id === me.id ? '我' : S.profiles.get(id)?.display_name || '同事';
const MEDIA_RE = /\.(png|jpe?g|webp|gif|mp4|webm|mov)(\?|$)/i;
const medHtml = (list) => list.length ? `<div class="cmed ${list.length === 1 ? 'one' : ''}">${list.map((x) => x.type === 'video' ? `<a href="${esc(x.src)}" target="_blank" rel="noopener"><video src="${esc(x.src)}" controls playsinline preload="metadata"></video></a>`
  : x.type === 'audio' ? `<audio src="${esc(x.src)}" controls></audio>` : x.type === 'link' ? `<a href="${esc(x.src)}" target="_blank" rel="noopener">🔗 ${esc(x.src.slice(0, 60))}</a>` : `<a href="${esc(x.src)}" target="_blank" rel="noopener"><img src="${esc(x.src)}" alt="成品" loading="lazy"></a>`).join('')}</div>` : '';
function drawCProj() {
  const ps = projList();
  if (!C.proj || !S.projects.has(C.proj)) C.proj = pf && S.projects.has(+pf) ? +pf : ps[0]?.id || null;
  $('cProj').innerHTML = ps.length ? ps.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('') : '<option value="">（還沒有專案）</option>';
  $('cProj').value = C.proj ?? '';
}
async function openConvs(convId) {
  if (guest) return loginScreen();
  drawCProj(); $('dConv').classList.remove('chatting');
  if (!$('dConv').open) $('dConv').showModal();
  await loadConvs();
  if (convId) openConv(convId); else if (!C.conv || !C.convs.some((c) => c.id === C.conv)) { C.conv = null; if (innerWidth > 700 && C.convs[0]) openConv(C.convs[0].id); else drawMsgs(); }
}
async function loadConvs() {
  $('cListMsg').textContent = '';
  if (!C.proj) { C.convs = []; drawConvList(); $('cListMsg').textContent = '先按「＋ 專案」建立一個專案。'; return; }
  const { data, error } = await sb.from('conversations').select('*').eq('project_id', C.proj).eq('archived', false).order('updated_at', { ascending: false });
  if (error) { C.convs = []; drawConvList(); $('cListMsg').textContent = /relation|does not exist|schema cache/i.test(error.message) ? '資料庫還沒更新：請先在 Supabase 執行 upgrade-9-conversations.sql。' : '讀取失敗：' + error.message; return; }
  C.convs = data; drawConvList();
  if (!data.length) $('cListMsg').textContent = '這個專案還沒有對話。按「＋ 新對話」開始。';
}
function drawConvList() {
  $('cList').innerHTML = C.convs.map((c) => `<li data-id="${c.id}" class="${c.id === C.conv ? 'on' : ''}"><b>${esc(c.title)}</b><small>${pname(c.created_by)} 開的・${new Date(c.updated_at).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })} ${hm(c.updated_at)}</small></li>`).join('');
}
function openConv(id) {
  C.conv = id; C.open.clear(); drawConvList();
  const c = C.convs.find((x) => x.id === id);
  $('cHead').textContent = c ? c.title : '專案對話';
  $('dConv').classList.add('chatting');
  nOpts = dispatchable();
  const keep = $('cAg').value; $('cAg').innerHTML = agOpts(keep || 'auto'); if (keep && [...$('cAg').options].some((o) => o.value === keep)) $('cAg').value = keep;
  $('cMsgs').innerHTML = '<p class="cempty">讀取中…</p>'; loadMsgs();
}
async function loadMsgs() {
  const id = C.conv; if (!id) return drawMsgs();
  const { data: ts } = await sb.from('tasks').select('*').eq('conversation_id', id).order('created_at', { ascending: true }).limit(300);
  const ids = (ts || []).map((t) => t.id);
  const [{ data: ds }, { data: os }] = ids.length ? await Promise.all([sb.from('task_details').select('task_id,prompt,result').in('task_id', ids), sb.from('task_outputs').select('*').in('task_id', ids)]) : [{ data: [] }, { data: [] }];
  const paths = [...new Set((os || []).flatMap((o) => (o.items || []).filter((x) => x.path).map((x) => x.path)))], signed = new Map();
  for (let i = 0; i < paths.length; i += 100) { const { data: sg } = await sb.storage.from('outputs').createSignedUrls(paths.slice(i, i + 100), 3600); (sg || []).forEach((x) => x.signedUrl && signed.set(x.path, x.signedUrl)); }
  if (id !== C.conv) return;
  const dm = new Map((ds || []).map((d) => [d.task_id, d])), om = new Map((os || []).map((o) => [o.task_id, o]));
  C.msgs = (ts || []).map((t) => { const o = om.get(t.id), d = dm.get(t.id);
    let media = (o?.items || []).map((x) => ({ ...x, src: (x.path && signed.get(x.path)) || x.url })).filter((x) => x.src);
    if (!media.length && t.status === 'done') media = [...new Set((d?.result || '').match(/https?:\/\/[^\s)<>"'\]]+/g) || [])].filter((u) => MEDIA_RE.test(u)).slice(0, 8).map((u) => ({ type: /\.(mp4|webm|mov)(\?|$)/i.test(u) ? 'video' : 'image', src: u }));
    return { t, d, media }; });
  drawMsgs();
}
function drawMsgs() {
  $('cForm').classList.toggle('off', !C.conv);
  if (!C.conv) { $('cMsgs').innerHTML = `<p class="cempty">${C.convs.length ? '從左邊選一個對話' : '先開一個新對話'}</p>`; return; }
  const box = $('cMsgs'), atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  box.innerHTML = C.msgs.length ? C.msgs.map(({ t, d, media }) => {
    const a = S.agents.get(t.agent_id), by = t.created_by || t.owner, mine = by === me.id, md = t.spec?.media;
    const res = (d?.result || '').trim(), long = res.length > 900 && !C.open.has(t.id);
    const live = ['queued', 'running', 'waiting'].includes(t.status);
    const canOk = t.status === 'review' && mineT(t), e = t.spec?.estimate || {};
    const body = live ? `<div class="ctxt cdots">${t.status === 'running' ? '正在做' : '排隊中'}</div>`
      : t.status === 'review' ? `<div class="ctxt">預估要花 ${e.cost ?? '?'} 點${e.balance != null ? `，帳號還剩 ${e.balance} 點` : ''}。確認後才會開始產。</div>${canOk ? `<div class="crev"><button type="button" class="pri" data-k="ok" data-id="${t.id}">確認，開始產</button><button type="button" data-k="no" data-id="${t.id}">不要了</button></div>` : `<div class="crev">等 ${pname(by)} 確認點數</div>`}`
      : t.status === 'cancelled' ? `<div class="ctxt" style="opacity:.6">已取消${t.note ? '（' + esc(t.note) + '）' : ''}</div>`
      : `${res ? `<div class="ctxt ${long ? 'clip' : ''}">${esc(res)}</div>${long ? `<button type="button" class="cmore" data-k="more" data-id="${t.id}">展開全部</button>` : ''}` : (t.status === 'failed' ? `<div class="ctxt">失敗${t.note ? '：' + esc(t.note) : ''}</div>` : '')}${medHtml(media)}`;
    return `<div class="cq ${mine ? 'me' : ''}"><div class="cwho"><b>${esc(pname(by))}</b><span>→ ${esc(aiName(a))}</span><span>${hm(t.created_at)}</span></div><div class="ctxt">${esc(d?.prompt || t.title)}</div>${md ? `<span class="cspec">${md.kind === 'video' ? '🎬 產影片' : '🖼️ 產圖'}・${esc(md.service === 'higgsfield' ? 'Higgsfield' : 'OpenArt')}${md.model ? '・' + esc(md.model) : ''}</span>` : ''}</div>
      <div class="ca"><div class="cwho"><b>🤖 ${esc(aiName(a))}</b><span class="cst ${t.status}">${STATUS[t.status] || t.status}</span>${t.finished_at ? `<span>${hm(t.finished_at)}</span>` : ''}</div>${body}</div>`;
  }).join('') : '<p class="cempty">還沒有人說話。在下面輸入第一個指令。</p>';
  C.stick = atEnd || box.dataset.c !== String(C.conv); if (C.stick) box.scrollTop = box.scrollHeight; box.dataset.c = C.conv;
}
$('cMsgs').addEventListener('load', () => { if (C.stick) $('cMsgs').scrollTop = $('cMsgs').scrollHeight; }, true);
$('cMsgs').addEventListener('scroll', () => { const b = $('cMsgs'); C.stick = b.scrollHeight - b.scrollTop - b.clientHeight < 80; });
const reloadMsgs = () => { clearTimeout(cLoadT); cLoadT = setTimeout(loadMsgs, 400); };
$('bConv').onclick = () => openConvs();
$('cClose').onclick = () => $('dConv').close();
$('cBack').onclick = () => { $('dConv').classList.remove('chatting'); $('cHead').textContent = '專案對話'; };
$('cProj').onchange = async () => { C.proj = +$('cProj').value || null; C.conv = null; await loadConvs(); if (innerWidth > 700 && C.convs[0]) openConv(C.convs[0].id); else drawMsgs(); };
$('cProjNew').onclick = () => { $('cProjName').hidden = !$('cProjName').hidden; if (!$('cProjName').hidden) $('cProjName').focus(); };
$('cProjName').onkeydown = async (e) => { if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault();
  const name = $('cProjName').value.trim(); if (!name) return;
  const r = await sb.from('projects').insert({ name }).select().single();
  if (r.error) { $('cListMsg').textContent = '新增專案失敗：' + r.error.message; return; }
  S.projects.set(r.data.id, r.data); drawProjSelects(); C.proj = r.data.id; $('cProjName').value = ''; $('cProjName').hidden = true; drawCProj(); C.conv = null; await loadConvs(); drawMsgs(); };
$('cNew').onclick = () => { if (!C.proj) { $('cProjNew').click(); return; } $('cNewName').hidden = !$('cNewName').hidden; if (!$('cNewName').hidden) $('cNewName').focus(); };
$('cNewName').onkeydown = async (e) => { if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault();
  const title = $('cNewName').value.trim(); if (!title || !C.proj) return;
  const r = await sb.from('conversations').insert({ project_id: C.proj, title, created_by: me.id }).select().single();
  if (r.error) { $('cListMsg').textContent = /relation|does not exist|schema cache/i.test(r.error.message) ? '資料庫還沒更新：請先在 Supabase 執行 upgrade-9-conversations.sql。' : '新增失敗：' + r.error.message; return; }
  $('cNewName').value = ''; $('cNewName').hidden = true; C.convs.unshift(r.data); openConv(r.data.id); };
$('cList').onclick = (e) => { const li = e.target.closest('li'); if (li) openConv(+li.dataset.id); };
$('cMsgs').onclick = async (e) => { const b = e.target.closest('button[data-k]'); if (!b) return; const id = +b.dataset.id, k = b.dataset.k;
  if (k === 'more') { C.open.add(id); drawMsgs(); return; }
  const t = C.msgs.find((m) => m.t.id === id)?.t; if (!t) return; b.disabled = true;
  if (k === 'ok') await sb.from('tasks').update({ status: 'queued', spec: { ...t.spec, approved: true }, note: '已確認點數' }).eq('id', id).eq('status', 'review');
  if (k === 'no') await sb.from('tasks').update({ status: 'cancelled', finished_at: new Date().toISOString(), note: '估價後不產' }).eq('id', id).eq('status', 'review');
  loadMsgs(); };
$('cText').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('cForm').requestSubmit(); } };
$('cForm').onsubmit = async (e) => {
  e.preventDefault(); const text = $('cText').value.trim(); if (!text || !C.conv) return;
  nOpts = dispatchable(); const id = $('cAg').value === 'auto' ? autoAgent() : $('cAg').value, a = S.agents.get(id);
  const warn = (m) => { $('cWarn').hidden = !m; $('cWarn').textContent = m || ''; };
  if (!a) return warn('沒有可以派工的 AI。');
  $('cSend').disabled = true; warn('');
  const r = await sb.from('tasks').insert({ agent_id: a.id, owner: a.owner, created_by: me.id, title: text.replace(/\s+/g, ' ').slice(0, 40), status: 'queued', project_id: C.proj, conversation_id: C.conv }).select().single();
  let err = r.error;
  if (!err) { err = (await sb.from('task_details').insert({ task_id: r.data.id, owner: a.owner, dispatcher: me.id, prompt: text })).error; if (err) await sb.from('tasks').update({ status: 'cancelled', note: '送出失敗' }).eq('id', r.data.id); }
  $('cSend').disabled = false;
  if (err) return warn('送出失敗：' + (err.message.includes('row-level') ? '對方沒有開放派工。' : /conversation/.test(err.message) ? '資料庫還沒更新：請先執行 upgrade-9-conversations.sql。' : err.message));
  if (a.owner !== me.id || nOpts.find((v) => v.id === a.id)?.state === 'offline') warn(nOpts.find((v) => v.id === a.id)?.state === 'offline' ? '這個 AI 還沒上線，指令會先排隊。' : '');
  $('cText').value = ''; S.tasks.set(r.data.id, r.data); render(); loadMsgs();
};
$('cMedia').onclick = () => { if (!C.conv) return; const c = C.convs.find((x) => x.id === C.conv);
  openNew($('cAg').value, { conv: C.conv, proj: C.proj, title: c?.title, text: $('cText').value.trim() }); };

/* ---------- 今日時間軸 ---------- */
function renderTimeline(views) {
  const now = Date.now(), t0 = today0().getTime();
  const tasks = [...S.tasks.values()].filter((t) => t.started_at && new Date(t.started_at).getTime() >= t0 && t.status !== 'queued');
  const first = Math.min(now - 4 * 3600e3, ...tasks.map((t) => new Date(t.started_at).getTime()));
  const a = Math.max(t0, Math.floor(first / 3600e3) * 3600e3), b = Math.ceil((now + 1800e3) / 3600e3) * 3600e3, span = b - a;
  const pct = (ms) => ((ms - a) / span) * 100;
  const hrs = []; for (let h = a; h <= b; h += 3600e3) hrs.push(h);
  const rows = views.slice().sort((x, y) => (y.mine - x.mine) || x.ownerName.localeCompare(y.ownerName) || x.team - y.team);
  let mineMs = 0;
  const body = rows.map((v) => {
    const ts = tasks.filter((t) => t.agent_id === v.id);
    const bars = ts.map((t) => {
      const s = new Date(t.started_at).getTime(), e = t.finished_at ? new Date(t.finished_at).getTime() : t.status === 'running' ? now : s + 60e3;
      if (v.mine) mineMs += e - s;
      const direct = t.note === '直接使用';
      return `<i class="${direct ? 'dir' : ''} ${t.status === 'running' ? 'live' : ''}" style="left:${pct(s)}%;width:max(3px,${pct(e) - pct(s)}%)" title="${esc(t.title)}｜${hm(t.started_at)}–${t.finished_at ? hm(t.finished_at) : '進行中'}"></i>`;
    }).join('');
    return `<div class="tr" style="--c:${TC[v.team]}"><span class="tn"><b class="fi">${FICON[v.accessory] || ''}</b>${esc(v.mine ? '你' : v.ownerName)}・${TEAMS[v.team]}</span><div class="tt">${bars}</div></div>`;
  }).join('');
  const axis = `<div class="tr ax"><span class="tn"></span><div class="tt">${hrs.filter((h) => pct(h) > 1 && pct(h) < 98).map((h) => `<s style="left:${pct(h)}%">${new Date(h).getHours()}</s>`).join('')}<em style="left:${pct(now)}%"></em></div></div>`;
  $('tl').innerHTML = body ? axis + body : '<p class="hint">今天還沒有人上班。</p>';
  $('tlSum').textContent = guest ? '' : `你的 AI 今天上班 ${span ? (mineMs < 3600e3 ? Math.round(mineMs / 60e3) + ' 分鐘' : (mineMs / 3600e3).toFixed(1) + ' 小時') : ''}`;
}

/* ---------- 派工 ---------- */
const mineT = (t) => t.owner === me.id || t.created_by === me.id;
// 一串接力的所有步驟（依順序；取消的不算）
function chainOf(chain) { return [...S.tasks.values()].filter((t) => t.chain === chain && t.status !== 'cancelled').sort((x, y) => x.step - y.step || x.id - y.id); }
let nOpts = [], nSteps = [];
const agOpts = (sel, withAuto = true) => (withAuto ? `<option value="auto" ${sel === 'auto' ? 'selected' : ''}>自動（我的 AI 裡額度最多的）</option>` : '') +
  nOpts.map((v) => `<option value="${v.id}" ${v.id === sel ? 'selected' : ''}>${TEAMS[v.team]}・${v.mine ? '我的' : esc(v.ownerName) + ' 的'}${v.state === 'offline' ? '（還沒連結）' : v.state === 'working' ? '（忙碌中）' : ''}</option>`).join('');
function dispatchable() {
  return agentView().filter((v) => (!OFF[v.a.kind] || v.state !== 'offline') && (v.mine || S.profiles.get(v.a.owner)?.open_dispatch))
    .sort((x, y) => (y.mine - x.mine) || x.ownerName.localeCompare(y.ownerName) || x.team - y.team);
}
function autoAgent() { const mine = nOpts.filter((v) => v.mine && v.state !== 'offline'); return (mine.sort((x, y) => quotaLeft(y.a) - quotaLeft(x.a))[0] || nOpts[0])?.id; }
const ASPECT = { '1:1': '1:1 方形', '16:9': '16:9 橫的', '9:16': '9:16 直的', '4:3': '4:3', '3:4': '3:4', '21:9': '21:9 寬螢幕', '2:3': '2:3', '3:2': '3:2', '4:5': '4:5', '5:4': '5:4' };
const sel = (k, vals, cur, label = (v) => v, any = '讓 AI 決定') => `<select data-k="${k}"><option value="">${any}</option>${vals.map((v) => `<option value="${esc(v)}" ${String(v) === String(cur ?? '') ? 'selected' : ''}>${esc(label(v))}</option>`).join('')}</select>`;
function newMedia() { return { service: 'openart', kind: 'image', model: '', mode: '', params: {}, style: '', negative: '', cap: '', files: [] }; }
function mediaModel(md) { return (CATALOG[md.service]?.[md.kind] || []).find((m) => m.id === md.model); }
function mediaMode(md) { const m = mediaModel(md); return m?.modes.find((x) => x.id === md.mode) || m?.modes[0]; }
function pickModel(md, id) {
  md.model = id; md.params = {}; const m = mediaModel(md);
  md.mode = (md.files.length && m?.modes.find((x) => x.refs)?.id) || m?.modes[0]?.id || '';
  fixRoles(md);
}
function fixRoles(md) { const roles = mediaMode(md)?.refs?.roles || ['ref']; md.files.forEach((x, j) => { if (!roles.includes(x.role)) x.role = roles[Math.min(j, roles.length - 1)]; }); }
const show = (v) => v === true ? '開' : v === false ? '關' : String(v);
function fieldHtml(x, v) {
  const f = (html) => `<label class="mf"><span>${esc(x.label)}</span>${html}</label>`, dv = x.def !== undefined && x.def !== null && x.def !== '' ? `預設 ${show(x.def)}` : '平台預設';
  if (x.type === 'enum') return f(sel('p:' + x.key, x.values, v, (y) => ASPECT[y] || show(y), dv));
  if (x.type === 'bool') return f(sel('p:' + x.key, [true, false], v, show, dv));
  const rng = x.min != null || x.max != null ? `${x.min ?? ''}–${x.max ?? ''}` : '';
  return f(`<input data-k="p:${x.key}" type="${x.type === 'text' ? 'text' : 'number'}" ${x.min != null ? `min="${x.min}"` : ''} ${x.max != null ? `max="${x.max}"` : ''} ${x.type === 'num' ? 'step="any"' : ''} value="${esc(v ?? '')}" placeholder="${esc([dv, rng].filter(Boolean).join('・'))}">`);
}
const PRIMARY = new Set(['aspectRatio', 'aspect_ratio', 'duration', 'resolution', 'resolutionTier', 'quality', 'imageCount', 'videoCount', 'count', 'mode', 'variant', 'bitrate_mode', 'dynamicRange', 'dynamic_range', 'genre', 'sound', 'background', 'format']);
const TOGGLE = { generateAudio: '🔊 聲音', generate_audio: '🔊 聲音', audio: '🔊 聲音', generateSound: '🔊 聲音', autoEnhancePrompt: '✨ 自動潤飾', enhancePrompt: '✨ 潤飾', enhance_prompt: '✨ 潤飾', enablePromptExpansion: '✨ 擴寫', promptExtend: '✨ 擴寫' };
const unit = (x, v) => v === '' || v == null ? '' : x.key === 'duration' ? (v === -1 ? '自動' : v + ' 秒') : /Count$|^count$/.test(x.key) ? `${v} ${x.key === 'videoCount' ? '支' : '張'}` : x.type === 'bool' ? (v ? '開' : '關') : String(v);
function tileHtml(x, v) {
  const cur = v ?? x.def, has = x.def !== undefined && x.def !== null && x.def !== '';
  let vals = x.type === 'enum' ? x.values : x.type === 'bool' ? [true, false] : (x.type === 'int' && x.min != null && x.max != null && x.max - x.min <= 60) ? Array.from({ length: x.max - x.min + 1 }, (_, i) => x.min + i) : null;
  const disp = cur === undefined || cur === null || cur === '' ? '自動' : unit(x, cur) || String(cur);
  const ctl = vals ? `<select data-k="p:${x.key}"><option value="">${has ? `預設（${esc(unit(x, x.def))}）` : '平台預設'}</option>${vals.map((y) => `<option value="${esc(y)}" ${v !== undefined && String(y) === String(v) ? 'selected' : ''}>${esc(unit(x, y) || y)}</option>`).join('')}</select>`
    : `<input data-k="p:${x.key}" type="${x.type === 'text' ? 'text' : 'number'}" ${x.min != null ? `min="${x.min}"` : ''} ${x.max != null ? `max="${x.max}"` : ''} ${x.type === 'num' ? 'step="any"' : ''} value="${esc(v ?? '')}" placeholder="${esc(has ? '預設 ' + x.def : x.min != null ? `${x.min}–${x.max ?? ''}` : '可留空')}">`;
  return `<label class="tile ${vals ? 'pick' : 'typ'}"><small>${esc(x.label)}</small>${vals ? `<b>${esc(disp)}</b><i>›</i>` : ''}${ctl}</label>`;
}
function mediaCost(md) {
  const mo = mediaMode(md); if (!mo?.cr) return null;
  const n = +(md.params.imageCount ?? md.params.videoCount ?? mo.fields.find((x) => x.key === 'imageCount' || x.key === 'videoCount')?.def ?? 1) || 1;
  return mo.cr * n;
}
function mediaForm(md, st, i) {
  const sv = CATALOG[md.service], models = sv?.[md.kind] || [], m = mediaModel(md), mo = mediaMode(md);
  const roles = mo?.refs?.roles || [], fields = mo?.fields || [];
  const tg = fields.filter((x) => x.type === 'bool' && TOGGLE[x.key]);
  const prim = fields.filter((x) => PRIMARY.has(x.key) && !tg.includes(x));
  const adv = fields.filter((x) => !prim.includes(x) && !tg.includes(x));
  const hasNeg = fields.some((x) => x.key === 'negativePrompt');
  const icon = md.kind === 'video' ? '🎬' : '🖼️';
  const cost = mediaCost(md);
  return `<div class="mform">
   <div class="mtabs">${[['video', '影片'], ['image', '圖片']].map(([k, n]) => `<button type="button" data-k="mk" data-v="${k}" class="${md.kind === k ? 'on' : ''}">${n}</button>`).join('')}</div>
   <div class="mplat">${Object.entries(CATALOG).map(([k, v]) => `<button type="button" data-k="svc" data-v="${k}" class="${md.service === k ? 'on' : ''}">${v.name}${v.balance != null ? `<small>剩 ${Math.round(v.balance)} 點</small>` : ''}</button>`).join('')}</div>
   <label class="mcard"><span class="ic">${icon}</span><span class="tx"><small>模型</small><b>${m ? esc(m.name) : '讓 AI 依描述挑選'}</b>${m?.sub && m.sub !== m.name ? `<em>${esc(m.sub)}</em>` : `<em>${models.length} 個模型可選</em>`}</span><i>›</i>
    <select data-k="model"><option value="">讓 AI 依描述挑選</option>${models.map((x) => `<option value="${x.id}" ${x.id === md.model ? 'selected' : ''}>${esc(x.name)}${x.sub && x.sub !== x.name ? `（${esc(x.sub)}）` : ''}${x.cr ? `・${x.cr} 點起` : ''}</option>`).join('')}</select></label>
   ${m && m.modes.length > 1 ? `<label class="mcard sm"><span class="tx"><small>做法</small><b>${esc(mo.name)}</b></span>${mo.cr ? `<span class="cr">✦ ${mo.cr}</span>` : ''}<i>›</i>
    <select data-k="mode">${m.modes.map((x) => `<option value="${x.id}" ${x.id === mo.id ? 'selected' : ''}>${esc(x.name)}${x.cr ? `・${x.cr} 點` : ''}</option>`).join('')}</select></label>` : ''}
   <div class="drop ${md.files.length ? 'has' : ''}">
    ${md.files.map((x, j) => `<span class="ref">${x.file.type.startsWith('image/') ? `<img src="${x.url}" alt="">` : `<span class="fi2">${x.file.type.startsWith('video/') ? '🎬' : x.file.type.startsWith('audio/') ? '🔊' : '📎'}</span>`}
      ${roles.length > 1 ? `<select data-k="role" data-j="${j}">${roles.map((r) => `<option value="${r}" ${x.role === r ? 'selected' : ''}>${esc(ROLE_NAME[r] || r)}</option>`).join('')}</select>` : `<small>${esc(roles.length ? ROLE_NAME[roles[0]] || roles[0] : x.file.name)}</small>`}
      <button type="button" data-k="rmf" data-j="${j}" title="拿掉">✕</button></span>`).join('')}
    <label class="addref"><span class="ics"><span>🖼️</span><span>🎬</span><span>🔊</span></span><b>${md.files.length ? '再加參考檔' : '加入參考檔'}</b><small>圖片、影片或聲音・可以直接拖進來${mo?.refs?.max ? `・最多 ${mo.refs.max} 個` : ''}</small>
     <input type="file" data-k="file" multiple accept="image/*,video/*,audio/*" hidden></label></div>
   ${mo && !mo.refs && md.files.length ? `<p class="mwarn">這個${m.modes.length > 1 ? '做法' : '模型'}不吃參考檔${m.modes.some((x) => x.refs) ? '，請把「做法」改成有參考的那種' : '，請換模型或拿掉檔案'}。</p>` : ''}
   ${mo?.refs?.need && !md.files.length ? `<p class="mwarn">這個做法一定要放參考檔（${esc(roles.map((r) => ROLE_NAME[r] || r).join('／'))}）。</p>` : ''}
   ${mo?.refs?.max && md.files.length > mo.refs.max ? `<p class="mwarn">最多放 ${mo.refs.max} 個參考檔。</p>` : ''}
   <div class="pbox"><b>描述畫面</b>
    <textarea data-k="p" rows="4" maxlength="20000" placeholder="${i ? '留空就用前一步的結果當描述' : '用一般的話描述想要的畫面，例如：夕陽下的沙漠，一個女孩往前奔跑，電影感'}">${esc(st.p)}</textarea>
    <div class="chips">${tg.map((x) => { const on = md.params[x.key] ?? x.def ?? false; return `<button type="button" class="chip2 ${on ? 'on' : ''}" data-k="tg" data-key="${x.key}">${TOGGLE[x.key]}・${on ? '開' : '關'}</button>`; }).join('')}</div></div>
   ${prim.length ? `<div class="tiles">${prim.map((x) => tileHtml(x, md.params[x.key])).join('')}</div>` : m ? '' : '<p class="mhint">選了模型之後，這裡會出現它能調的比例、秒數、畫質等選項。</p>'}
   <details class="madv"><summary>進階設定${adv.length ? `（${adv.length + 3} 項）` : ''}</summary><div class="tiles">
    ${adv.map((x) => tileHtml(x, md.params[x.key])).join('')}
    <label class="tile typ"><small>風格</small><input data-k="style" value="${esc(md.style)}" placeholder="水彩、電影感…"></label>
    ${hasNeg ? '' : `<label class="tile typ"><small>不要出現</small><input data-k="negative" value="${esc(md.negative)}" placeholder="文字、浮水印…"></label>`}
    <label class="tile typ"><small>點數上限</small><input data-k="cap" type="number" min="0" value="${esc(md.cap)}" placeholder="最多花幾點"></label></div></details>
   <p class="mhint">${cost != null ? `價目表約 ✦ ${cost} 點（秒數、畫質會影響價格）。` : ''}按下去會先估價，你確認後才會真的扣點開始產。</p></div>`;
}
function addFiles(st, files) {
  for (const file of files) { if (file.size > 50 * 1024 * 1024) { $('nWarn').hidden = false; $('nWarn').textContent = `「${file.name}」超過 50MB，沒有加進來。`; continue; } st.media.files.push({ file, role: 'ref', url: URL.createObjectURL(file) }); }
  const m = mediaModel(st.media); if (m && !mediaMode(st.media)?.refs) { const r = m.modes.find((x) => x.refs); if (r) { st.media.mode = r.id; st.media.params = {}; } } fixRoles(st.media);
}
$('nSteps').addEventListener('dragover', (e) => { const d = e.target.closest('.drop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
$('nSteps').addEventListener('dragleave', (e) => e.target.closest('.drop')?.classList.remove('over'));
$('nSteps').addEventListener('drop', (e) => { const d = e.target.closest('.drop'); if (!d) return; e.preventDefault(); const st = nSteps[+d.closest('.stp').dataset.i]; if (st?.media && e.dataTransfer.files.length) { addFiles(st, e.dataTransfer.files); drawSteps(); } });
function setParam(md, key, raw) {
  const x = mediaMode(md)?.fields.find((y) => y.key === key); if (!x) return;
  if (raw === '') { delete md.params[key]; return; }
  if (x.type === 'enum' || x.type === 'bool') md.params[key] = (x.type === 'bool' ? [true, false] : x.values).find((v) => String(v) === raw);
  else if (x.type === 'text') md.params[key] = raw;
  else { let n = +raw; if (isNaN(n)) return; if (x.type === 'int') n = Math.round(n); md.params[key] = n; }
}
function drawSteps() {
  const many = nSteps.length > 1;
  $('nSteps').innerHTML = nSteps.map((st, i) => `<div class="stp" data-i="${i}">
    <div class="sh">${many ? `<b>第 ${i + 1} 步</b>` : '<b>交給誰</b>'}<select data-k="ag">${agOpts(st.ag)}</select>
    ${many ? `<span class="mv"><button type="button" data-k="up" ${i ? '' : 'disabled'} title="往前">↑</button><button type="button" data-k="dn" ${i < nSteps.length - 1 ? '' : 'disabled'} title="往後">↓</button><button type="button" data-k="rm" title="刪掉這一步">✕</button></span>` : ''}</div>
    <div class="seg2 ty"><button type="button" data-k="ty" data-v="text" class="${st.media ? '' : 'on'}">✍️ 一般工作</button><button type="button" data-k="ty" data-v="media" class="${st.media ? 'on' : ''}">🎨 產圖／產影片</button></div>
    ${st.media ? mediaForm(st.media, st, i) : `<textarea data-k="p" rows="${many ? 3 : 6}" maxlength="20000" placeholder="${i ? '這一步要做什麼（會拿到前一步的結果）' : '寫下要它做什麼、做到什麼程度。它只能在自己的工作資料夾裡動。'}">${esc(st.p)}</textarea>`}</div>`).join('');
  const only = nSteps.length === 1 && nSteps[0].media, c = only ? mediaCost(nSteps[0].media) : null;
  $('nGo').className = only ? 'pri gen' : 'pri'; $('nGo').innerHTML = only ? `產生 <span>✦ ${c != null ? '約 ' + c : '先估價'}</span><small>先估價，你確認後才扣點</small>` : '送出';
  const off = nSteps.some((st) => nOpts.find((v) => v.id === st.ag)?.state === 'offline');
  $('nWarn').hidden = !off; $('nWarn').textContent = '有 AI 還沒上線：輪到它時工作會先排隊，等它連結好才會開始。';
}
$('nSteps').addEventListener('input', (e) => { const i = +e.target.closest('.stp')?.dataset.i, k = e.target.dataset.k, st = nSteps[i]; if (!st || !k) return;
  if (k === 'p') st.p = e.target.value; else if (!st.media) return; else if (k === 'cap' || k === 'style' || k === 'negative') st.media[k] = e.target.value; else if (k.startsWith('p:') && e.target.tagName === 'INPUT') setParam(st.media, k.slice(2), e.target.value); });
$('nSteps').addEventListener('change', (e) => { const i = +e.target.closest('.stp')?.dataset.i, k = e.target.dataset.k, st = nSteps[i]; if (!st || !k) return;
  if (k === 'ag') st.ag = e.target.value;
  else if (k === 'model') pickModel(st.media, e.target.value);
  else if (k === 'mode') { st.media.mode = e.target.value; st.media.params = {}; fixRoles(st.media); }
  else if (k.startsWith('p:') && e.target.tagName === 'SELECT') setParam(st.media, k.slice(2), e.target.value);
  else if (k === 'role') st.media.files[+e.target.dataset.j].role = e.target.value;
  else if (k === 'file') { addFiles(st, e.target.files); }
  else if (k.startsWith('p:') || k === 'cap' || k === 'style' || k === 'negative') return;
  else return;
  drawSteps(); });
$('nSteps').addEventListener('click', (e) => {
  const k = e.target.dataset?.k, i = +e.target.closest('.stp')?.dataset.i; if (!k || isNaN(i)) return;
  const st = nSteps[i], v = e.target.dataset.v;
  if (k === 'ty') { st.media = v === 'media' ? st.media || newMedia() : null; if (st.media && !nOpts.find((x) => x.id === st.ag && KINDS[x.team] === 'claude')) st.ag = nOpts.find((x) => x.mine && KINDS[x.team] === 'claude')?.id || st.ag; drawSteps(); return; }
  if (k === 'svc') { st.media.service = v; pickModel(st.media, ''); drawSteps(); return; }
  if (k === 'mk') { st.media.kind = v; pickModel(st.media, ''); drawSteps(); return; }
  if (k === 'tg') { const key = e.target.dataset.key, x = mediaMode(st.media)?.fields.find((y) => y.key === key); st.media.params[key] = !(st.media.params[key] ?? x?.def ?? false); drawSteps(); return; }
  if (k === 'rmf') { st.media.files.splice(+e.target.dataset.j, 1); fixRoles(st.media); drawSteps(); return; }
  if (k === 'up' && i) [nSteps[i - 1], nSteps[i]] = [nSteps[i], nSteps[i - 1]];
  else if (k === 'dn' && i < nSteps.length - 1) [nSteps[i + 1], nSteps[i]] = [nSteps[i], nSteps[i + 1]];
  else if (k === 'rm') nSteps.splice(i, 1); else return;
  drawSteps();
});
$('nAdd').onclick = () => { const last = nSteps[nSteps.length - 1]?.ag; const other = nOpts.find((v) => v.mine && v.id !== last)?.id || 'auto'; nSteps.push({ ag: other, p: '' }); drawSteps(); };
let nConv = null;
function openNew(agentId, cv = null) {
  if (guest) return loginScreen();
  nOpts = dispatchable(); nConv = cv;
  nSteps = [{ ag: agentId || nOpts[0]?.id || 'auto', p: cv?.text || '' }];
  if (cv) { nSteps[0].media = newMedia(); if (!nOpts.find((x) => x.id === nSteps[0].ag && KINDS[x.team] === 'claude')) nSteps[0].ag = nOpts.find((x) => x.mine && KINDS[x.team] === 'claude')?.id || nSteps[0].ag; }
  $('nTitle').value = cv ? (cv.text || cv.title || '').replace(/\s+/g, ' ').slice(0, 40) : ''; $('nProj').value = cv ? String(cv.proj) : pf && pf !== 'none' ? pf : ''; $('nProjNew').hidden = true; $('nProjNew').value = '';
  $('nHint').dataset.t ??= $('nHint').textContent; $('nHint').textContent = cv ? '會放進對話「' + (cv.title || '') + '」，專案成員都看得到指令和成果。' : $('nHint').dataset.t;
  document.querySelector('#dNew .projrow').hidden = !!cv; $('nAdd').hidden = !!cv; drawSteps();
  $('dNew').showModal(); $('nTitle').focus();
}
$('fNew').onsubmit = async (e) => {
  e.preventDefault();
  const title = $('nTitle').value.trim(); if (!title || !nSteps.length) return;
  const steps = nSteps.map((st) => ({ ...st, id: st.ag === 'auto' ? autoAgent() : st.ag })).map((st) => ({ ...st, a: S.agents.get(st.id) }));
  if (steps.some((st) => !st.a)) return;
  const bad = nSteps.find((st) => st.media && mediaModel(st.media) && mediaMode(st.media)?.refs?.need && !st.media.files.length);
  if (bad) { $('nWarn').hidden = false; $('nWarn').textContent = '有一步選的做法一定要放參考檔，請先加檔案或換做法。'; return; }
  $('nGo').disabled = true;
  let project_id = $('nProj').value && $('nProj').value !== 'new' ? +$('nProj').value : null;
  if ($('nProj').value === 'new') {
    const name = $('nProjNew').value.trim();
    if (!name) { $('nGo').disabled = false; $('nWarn').hidden = false; $('nWarn').textContent = '請輸入新專案的名稱。'; $('nProjNew').focus(); return; }
    const pr = await sb.from('projects').insert({ name }).select().single();
    if (pr.error) { $('nGo').disabled = false; $('nWarn').hidden = false; $('nWarn').textContent = '新增專案失敗：' + pr.error.message; return; }
    S.projects.set(pr.data.id, pr.data); project_id = pr.data.id; drawProjSelects();
  }
  const chain = steps.length > 1 ? Date.now() * 1000 + Math.floor(Math.random() * 1000) : null;
  let error = null; const made = [];
  // 先放好後面的步驟（等前一棒），最後才讓第 1 步開工
  for (let i = steps.length - 1; i >= 0 && !error; i--) {
    const st = steps[i], row = { agent_id: st.id, owner: st.a.owner, created_by: me.id, title, status: i ? 'waiting' : 'queued' };
    if (project_id) row.project_id = project_id;
    if (nConv) Object.assign(row, { conversation_id: nConv.conv, project_id: nConv.proj });
    if (st.media) {
      const refs = [];
      for (const x of st.media.files) {
        const path = `${me.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${x.file.name.replace(/[^\w.\-]+/g, '_').slice(-60)}`;
        const up = await sb.storage.from('attachments').upload(path, x.file, { contentType: x.file.type || undefined });
        if ((error = up.error)) break;
        refs.push({ path, name: x.file.name, type: x.file.type, role: x.role });
      }
      if (error) break;
      const md = st.media;
      row.spec = { media: { service: md.service, kind: md.kind, model: md.model || null, mode: md.model ? mediaMode(md)?.id : null, params: md.params, style: md.style.trim(), negative: md.negative.trim() }, cap: md.cap !== '' ? +md.cap : null, refs, approved: false };
    }
    if (chain) Object.assign(row, { chain, step: i + 1, steps: steps.length });
    const r = await sb.from('tasks').insert(row).select().single();
    if ((error = r.error)) break;
    made.push(r.data);
    const d = await sb.from('task_details').insert({ task_id: r.data.id, owner: st.a.owner, dispatcher: me.id, prompt: st.p.trim() || title });
    error = d.error;
  }
  $('nGo').disabled = false;
  if (error) {
    if (made.length) await sb.from('tasks').update({ status: 'cancelled', note: '送出失敗' }).in('id', made.map((t) => t.id));
    $('nWarn').hidden = false; $('nWarn').textContent = '送出失敗：' + (error.message.includes('row-level') ? '對方沒有開放派工。' : error.message.includes('status') || error.message.includes('chain') || error.message.includes('spec') || /bucket/i.test(error.message) ? '資料庫需要先更新（請執行升級 5 的 SQL）。' : error.message); return;
  }
  made.forEach((t) => S.tasks.set(t.id, t)); render(); $('dNew').close();
  if (nConv) { if ($('cText').value.trim() === (nConv.text || '')) $('cText').value = ''; nConv = null; loadMsgs(); }
};
$('nCancel').onclick = () => $('dNew').close();

/* ---------- 任務詳情 ---------- */
let openTask = null;
async function showTask(id) {
  const t = S.tasks.get(id);
  if (t?.conversation_id && !guest) { C.proj = t.project_id; return openConvs(t.conversation_id); } if (!t || !(mineT(t) || (t.chain && chainOf(t.chain).some(mineT)))) return;
  openTask = id;
  $('tTitle').textContent = t.title;
  $('tProjL').hidden = t.owner !== me.id;
  $('tProj').innerHTML = `<option value="">（不屬於專案）</option>${projList().map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}`; $('tProj').value = t.project_id ?? '';
  $('tMeta').textContent = `${STATUS[t.status]}・建立 ${hm(t.created_at)}${t.started_at ? '・開始 ' + hm(t.started_at) : ''}${t.finished_at ? '・結束 ' + hm(t.finished_at) : ''}${t.cost_usd != null ? '・花費約 US$' + Number(t.cost_usd).toFixed(3) : ''}${t.note ? '・' + t.note : ''}`;
  $('tPrompt').textContent = '讀取中…'; $('tResult').textContent = '';
  $('tStop').hidden = !(t.status === 'queued' || t.status === 'running' || t.status === 'waiting');
  if (t.status === 'review') $('tStop').hidden = true;
  drawChain(); drawReview(t); $('tMedia').innerHTML = '';
  $('dTask').showModal();
  const { data } = await sb.from('task_details').select('prompt,result').eq('task_id', id).maybeSingle();
  $('tPrompt').textContent = data?.prompt || '（沒有）';
  $('tResult').textContent = data?.result || (t.status === 'running' ? '還在執行中…' : '（沒有結果）');
  // 成品預覽：結果裡的圖片、影片網址
  const urls = [...new Set((data?.result || '').match(/https?:\/\/[^\s)<>"'\]]+/g) || [])];
  $('tMedia').innerHTML = urls.filter((u) => /\.(png|jpe?g|webp|gif|mp4|webm|mov)(\?|$)/i.test(u) || /openart|higgsfield|cloudfront|r2\.dev|storage/i.test(u)).slice(0, 12).map((u) =>
    /\.(mp4|webm|mov)(\?|$)/i.test(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener"><video src="${esc(u)}" muted loop playsinline controls></video></a>` : `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="成品" loading="lazy" onerror="this.parentNode.classList.add('bad')"></a>`).join('');
}
function drawReview(t) {
  const on = t.status === 'review'; $('tReview').hidden = !on; if (!on) return;
  const e = t.spec?.estimate || {}, cap = t.spec?.cap;
  $('tEst').textContent = `預估要花 ${e.cost ?? '（查不到）'} 點${e.balance != null ? `，帳號還剩 ${e.balance} 點` : ''}${cap != null ? `，你設的上限是 ${cap} 點` : ''}。確認後才會開始產。`;
}
$('tOk').onclick = async () => { const t = S.tasks.get(openTask); if (!t) return;
  const r = await sb.from('tasks').update({ status: 'queued', spec: { ...t.spec, approved: true }, note: '已確認點數' }).eq('id', t.id).eq('status', 'review').select().single();
  if (!r.error) { S.tasks.set(t.id, r.data); render(); } $('dTask').close(); };
$('tNo').onclick = async () => { const t = S.tasks.get(openTask); if (!t) return;
  await sb.from('tasks').update({ status: 'cancelled', finished_at: new Date().toISOString(), note: '估價後不產' }).eq('id', t.id).eq('status', 'review');
  if (t.chain) await sb.from('tasks').update({ status: 'cancelled', finished_at: new Date().toISOString(), note: '接力已停止' }).eq('chain', t.chain).eq('status', 'waiting');
  $('dTask').close(); };
function drawChain() {
  const t = S.tasks.get(openTask); const ch = t?.chain ? chainOf(t.chain) : [];
  $('tChain').hidden = !t?.chain; if (!t?.chain) return;
  nOpts = dispatchable();
  const wait = ch.filter((x) => x.status === 'waiting');
  $('tSteps').innerHTML = ch.map((x, i) => { const a = S.agents.get(x.agent_id), team = KINDS.indexOf(a?.kind), ed = x.status === 'waiting' && (mineT(x) || a?.owner === me.id), wi = wait.indexOf(x);
    return `<li class="${x.id === openTask ? 'cur' : ''}" data-id="${x.id}"><span class="sn">${i + 1}</span>
    ${ed ? `<select data-k="ag">${agOpts(x.agent_id, false)}</select>` : `<b style="color:${TC[team]}">${TEAMS[team] || '?'}</b><small>${a?.owner === me.id ? '我的' : esc(S.profiles.get(a?.owner)?.display_name || '同事') + ' 的'}</small>`}
    <small>${STATUS[x.status]}</small>
    ${ed ? `<span class="mv"><button type="button" data-k="up" ${wi > 0 ? '' : 'disabled'}>↑</button><button type="button" data-k="dn" ${wi < wait.length - 1 ? '' : 'disabled'}>↓</button><button type="button" data-k="rm">✕</button></span>` : ''}</li>`; }).join('');
  $('tAddAg').innerHTML = agOpts(nOpts.find((v) => v.mine)?.id, false);
  $('tChErr').textContent = '';
}
const chErr = (r) => { if (r?.error) $('tChErr').textContent = '改不了：' + (r.error.message.includes('row-level') ? '你只能調整自己派的工作，或是給你的 AI 的步驟。' : r.error.message); return !r?.error; };
$('tSteps').addEventListener('change', async (e) => {
  if (e.target.dataset.k !== 'ag') return; const id = +e.target.closest('li').dataset.id, a = S.agents.get(e.target.value); if (!a) return;
  const r = await sb.from('tasks').update({ agent_id: a.id, owner: a.owner }).eq('id', id).eq('status', 'waiting').select().single();
  if (chErr(r)) { S.tasks.set(id, r.data); await sb.from('task_details').update({ owner: a.owner }).eq('task_id', id); render(); drawChain(); }
});
$('tSteps').addEventListener('click', async (e) => {
  const k = e.target.dataset?.k; if (!k || e.target.tagName !== 'BUTTON') return;
  const id = +e.target.closest('li').dataset.id, t = S.tasks.get(id), wait = chainOf(t.chain).filter((x) => x.status === 'waiting'), i = wait.indexOf(t);
  if (k === 'rm') { const r = await sb.from('tasks').update({ status: 'cancelled', finished_at: new Date().toISOString(), note: '從接力中移除' }).eq('id', id).eq('status', 'waiting').select().single(); if (chErr(r)) S.tasks.set(id, r.data); }
  else { const o = wait[k === 'up' ? i - 1 : i + 1]; if (!o) return;
    const [sa, sb_] = [t.step, o.step];
    const r1 = await sb.from('tasks').update({ step: sb_ }).eq('id', t.id).eq('status', 'waiting').select().single();
    if (!chErr(r1)) return;
    const r2 = await sb.from('tasks').update({ step: sa }).eq('id', o.id).eq('status', 'waiting').select().single();
    if (!chErr(r2)) { await sb.from('tasks').update({ step: sa }).eq('id', t.id); return; }
    S.tasks.set(t.id, r1.data); S.tasks.set(o.id, r2.data); }
  render(); drawChain();
});
$('tAdd').onclick = async () => {
  const t = S.tasks.get(openTask), a = S.agents.get($('tAddAg').value); if (!t?.chain || !a) return;
  const ch = [...S.tasks.values()].filter((x) => x.chain === t.chain), step = Math.max(...ch.map((x) => x.step || 0)) + 1;
  const live = ch.some((x) => x.status === 'waiting' || x.status === 'queued' || x.status === 'running');
  const r = await sb.from('tasks').insert({ agent_id: a.id, owner: a.owner, created_by: me.id, title: t.title, status: live ? 'waiting' : 'queued', chain: t.chain, step, steps: step }).select().single();
  if (!chErr(r)) return;
  await sb.from('task_details').insert({ task_id: r.data.id, owner: a.owner, dispatcher: me.id, prompt: $('tAddP').value.trim() || t.title });
  $('tAddP').value = ''; S.tasks.set(r.data.id, r.data); render(); drawChain();
};
$('tClose').onclick = () => $('dTask').close();
$('tStop').onclick = async () => {
  await sb.from('tasks').update({ status: 'cancelled', finished_at: new Date().toISOString(), note: '手動停止' }).eq('id', openTask).in('status', ['waiting', 'queued', 'running']);
  const t = S.tasks.get(openTask);
  if (t?.chain) await sb.from('tasks').update({ status: 'cancelled', finished_at: new Date().toISOString(), note: '接力已停止' }).eq('chain', t.chain).eq('status', 'waiting');
  $('dTask').close();
};

/* ---------- 事件 ---------- */
$('mine').addEventListener('click', (e) => { const id = e.target.dataset?.new; if (id) openNew(id); });
$('mine').addEventListener('change', async (e) => {
  const id = e.target.dataset?.lim; if (!id) return;
  const v = Math.max(0, Math.min(500, Math.round(+e.target.value || 0)));
  await sb.from('agents').update({ daily_limit: v }).eq('id', id);
});
$('log').addEventListener('click', (e) => { const li = e.target.closest('li.me'); if (li) showTask(isNaN(+li.dataset.task) ? li.dataset.task : +li.dataset.task); });
document.querySelectorAll('#lf button').forEach((b) => (b.onclick = () => { document.querySelectorAll('#lf button').forEach((x) => x.setAttribute('aria-pressed', x === b)); lf = b.dataset.v; render(); }));
const seg = (id, fn) => document.querySelectorAll(`#${id} button`).forEach((bt) => (bt.onclick = () => {
  document.querySelectorAll(`#${id} button`).forEach((x) => x.setAttribute('aria-pressed', x === bt)); fn(bt.dataset.v);
  try { localStorage.setItem('ai-office-' + id, bt.dataset.v); } catch {}
}));
$('bNew').onclick = () => openNew();
$('bFam').onclick = () => {
  const mine = S.profiles.get(me.id)?.accessory ?? 0;
  const taken = new Set([...S.profiles.values()].filter((p) => p.id !== me.id).map((p) => p.accessory));
  $('famName').value = S.profiles.get(me.id)?.display_name || '';
  $('famList').innerHTML = famPicker(taken, mine); $('famMsg').textContent = ''; $('dFam').showModal();
};
$('famCancel').onclick = () => $('dFam').close();
$('fFam').onsubmit = async (e) => {
  e.preventDefault();
  const accessory = +document.querySelector('#famList input[name=acc]:checked').value;
  const display_name = $('famName').value.trim().slice(0, 20); if (!display_name) return;
  const { error } = await sb.from('profiles').update({ accessory, display_name }).eq('id', me.id);
  if (error) { $('famMsg').textContent = '儲存失敗：' + error.message + (error.message.includes('check') ? '（資料庫需要先更新，請把 README 裡「升級：角色族群」那段 SQL 執行一次）' : ''); return; }
  const p = S.profiles.get(me.id); if (p) Object.assign(p, { accessory, display_name }); $('hello').textContent = `嗨，${display_name}。拖曳旋轉、滾輪縮放；點自己的紀錄可以看結果。`; render(); $('dFam').close();
};
/* ---------- 連結我的 AI ---------- */
const LK = ['claude', 'codex'];
const OFF = { gemini: '目前只有代跑主機本人能用：在代跑電腦桌面雙擊「AI工作室-登入Gemini」' };
const LK_NOTE = { claude: '用 Claude 訂閱帳號登入', codex: '用 ChatGPT 帳號登入', gemini: '用 Google 帳號登入' };
let lkReq = null, lkTimer = null;
function lkRender() {
  $('lkList').innerHTML = LK.map((k) => {
    const a = [...S.agents.values()].find((x) => x.owner === me.id && x.kind === k), i = KINDS.indexOf(k);
    const on = a && online(a);
    return `<div class="lk" style="--c:${TC[i]}"><span class="dot"></span><b>${TEAMS[i]}</b><small>${on ? '✅ 已連結、上班中' : a?.runner_ready ? '已連結（代跑電腦目前沒開：在 Mac 桌面雙擊「AI工作室-重新登入」）' : LK_NOTE[k]}</small>
      <button data-lk="${k}" data-act="link">${a?.runner_ready ? '重新連結' : '連結'}</button>${a?.runner_ready ? `<button data-lk="${k}" data-act="unlink">解除</button>` : ''}</div>`;
  }).join('') + (() => { // Gemini：登入存在代跑電腦的鑰匙圈，只能在那台電腦上登入
    const a = [...S.agents.values()].find((x) => x.owner === me.id && x.kind === 'gemini'), i = KINDS.indexOf('gemini');
    const st = a && online(a) ? '✅ 已連結、上班中' : a?.runner_ready ? '已連結（代跑電腦目前沒開：在 Mac 桌面雙擊「AI工作室-重新登入」）'
      : admin ? '在代跑電腦桌面雙擊「AI工作室-登入Gemini」，用 Google 帳號登入' : '目前只有代跑電腦的主人能連結 Gemini';
    return `<div class="lk" style="--c:${TC[i]}"><span class="dot"></span><b>Gemini</b><small>${st}</small></div>`;
  })();
  $('lkOpen').checked = !!S.profiles.get(me.id)?.open_dispatch; $('lkCo').checked = !!S.profiles.get(me.id)?.is_company;
  drawHo();
}
// 額度用完時的交接順序
function hoOrder() { const o = S.profiles.get(me.id)?.handoff_order; return Array.isArray(o) && o.length ? o.filter((k) => ACTIVE.includes(k)).concat(ACTIVE.filter((k) => !o.includes(k))) : [...ACTIVE]; }
function drawHo() { const o = hoOrder(); $('hoList').innerHTML = o.map((k, i) => `<li style="--c:${TC[KINDS.indexOf(k)]}"><span class="sn">${i + 1}</span><b>${TEAMS[KINDS.indexOf(k)]}</b><span class="mv"><button type="button" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'}>↑</button><button type="button" data-i="${i}" data-d="1" ${i < o.length - 1 ? '' : 'disabled'}>↓</button></span></li>`).join(''); }
$('hoList').addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return; const o = hoOrder(), i = +b.dataset.i, j = i + +b.dataset.d; if (j < 0 || j >= o.length) return;
  [o[i], o[j]] = [o[j], o[i]];
  const { error } = await sb.from('profiles').update({ handoff_order: o }).eq('id', me.id);
  if (error) { $('lkErr').textContent = '存不了：' + (error.message.includes('handoff') ? '資料庫需要先更新（接力功能）。' : error.message); return; }
  const p = S.profiles.get(me.id); if (p) p.handoff_order = o; drawHo();
});
function lkShow(r) {
  const k = r.kind, done = ['done', 'failed', 'cancelled'].includes(r.status);
  $('lkFlow').hidden = false;
  $('lkTitle').textContent = `${TEAMS[KINDS.indexOf(k)]}：${r.action === 'unlink' ? '解除連結' : '登入'}`;
  $('lkMsg').textContent = { pending: '等代跑電腦回應中…（代跑電腦要開著）', working: r.message || '處理中…', need_code: r.message, done: '✅ ' + (r.message || '完成'), failed: '❌ ' + (r.message || '失敗'), cancelled: '已取消' }[r.status] || '';
  $('lkUrlRow').hidden = !r.url || done; if (r.url) $('lkUrl').href = r.url;
  $('lkCodeRow').hidden = !r.user_code || done; $('lkCode').textContent = r.user_code || '';
  $('lkPaste').hidden = r.status !== 'need_code';
  if (done) { clearInterval(lkTimer); lkTimer = null; lkReq = null; setTimeout(async () => { await load(); render(); lkRender(); }, 800); }
}
async function lkPoll() {
  if (!lkReq) return;
  const { data } = await sb.from('link_requests').select('*').eq('id', lkReq).maybeSingle();
  if (data) lkShow(data);
}
$('bLink').onclick = () => { $('lkWho').innerHTML = `目前登入的是 <b>${esc(S.profiles.get(me.id)?.display_name || '你')}</b>，連結的會是這個人的 AI。不是的話請先登出，換帳號再按。`; $('lkErr').textContent = ''; if (!lkReq) $('lkFlow').hidden = true; lkRender(); $('dLink').showModal(); };
$('lkList').addEventListener('click', async (e) => {
  const k = e.target.dataset?.lk, action = e.target.dataset?.act; if (!k) return;
  if (action === 'unlink' && !confirm(`確定要解除 ${TEAMS[KINDS.indexOf(k)]} 的連結？`)) return;
  if (lkReq) await sb.from('link_requests').update({ status: 'cancelled' }).eq('id', lkReq).in('status', ['pending', 'working', 'need_code']);
  $('lkErr').textContent = '';
  const { data, error } = await sb.from('link_requests').insert({ kind: k, action }).select().single();
  if (error) { $('lkErr').textContent = '送出失敗：' + error.message + (error.message.includes('link_requests') ? '（資料庫需要先更新）' : ''); return; }
  lkReq = data.id; lkShow(data); $('lkIn').value = '';
  clearInterval(lkTimer); lkTimer = setInterval(lkPoll, 2000);
});
$('lkPaste').onsubmit = async (e) => {
  e.preventDefault(); if (!lkReq) return;
  const code = $('lkIn').value.trim(); if (!code) return;
  await sb.from('link_requests').update({ code_input: code, updated_at: new Date().toISOString() }).eq('id', lkReq);
  $('lkPaste').hidden = true; $('lkMsg').textContent = '已送出代碼，確認中…';
};
$('lkCo').onchange = async (e) => {
  const v = e.target.checked, patch = v ? { is_company: true, open_dispatch: true } : { is_company: false };
  const { error } = await sb.from('profiles').update(patch).eq('id', me.id);
  if (error) { e.target.checked = !v; $('lkErr').textContent = '儲存失敗：' + error.message + (/is_company|column/i.test(error.message) ? '（請先執行 upgrade-8-company.sql）' : ''); return; }
  const p = S.profiles.get(me.id); if (p) Object.assign(p, patch); $('lkOpen').checked = !!p?.open_dispatch; render();
};
$('lkOpen').onchange = async (e) => {
  const v = e.target.checked;
  const { error } = await sb.from('profiles').update({ open_dispatch: v }).eq('id', me.id);
  if (error) { e.target.checked = !v; $('lkErr').textContent = '儲存失敗：' + error.message; return; }
  const p = S.profiles.get(me.id); if (p) p.open_dispatch = v;
};
$('lkClose').onclick = () => $('dLink').close();
$('bPw').onclick = () => { $('pw1').value = ''; $('pw2').value = ''; $('pwMsg').textContent = ''; $('dPw').showModal(); };
$('pwCancel').onclick = () => $('dPw').close();
$('fPw').onsubmit = async (e) => {
  e.preventDefault();
  if ($('pw1').value !== $('pw2').value) { $('pwMsg').textContent = '兩次輸入的密碼不一樣。'; return; }
  $('pwGo').disabled = true;
  const { error } = await sb.auth.updateUser({ password: $('pw1').value });
  $('pwGo').disabled = false;
  $('pwMsg').textContent = error ? '儲存失敗：' + error.message : '已儲存！代跑電腦要重新登入一次：在 Mac 桌面雙擊「AI工作室-重新登入」。';
  if (!error) setTimeout(() => $('dPw').close(), 1800);
};
$('bIn').onclick = () => loginScreen();
$('bOut').onclick = async () => { await sb.auth.signOut({ scope: 'local' }); location.reload(); };

async function start(user) {
  if (started) return location.reload();
  started = true; guest = !user || pending; me = user || { id: null };
  document.body.classList.toggle('guest', guest); document.body.classList.toggle('pending', pending);
  if (user && !pending) admin = !!(await sb.rpc('is_admin')).data;
  gate.hidden = true; $('app').hidden = false;
  await load();
  $('hello').textContent = pending ? `嗨，${S.profiles.get(me.id)?.display_name || ''}，你已經坐在營火區了。等管理員按「同意」後，就能連結 AI、派工和看專案。` : guest ? '你正在觀看（唯讀）。拖曳旋轉、滾輪縮放；要派工或操作請按右上角「登入」。' : `嗨，${S.profiles.get(me.id)?.display_name || ''}。拖曳旋轉、滾輪縮放；點自己的紀錄可以看結果。`;
  if (!office) {
    office = createOffice($('stage'), $('ov'));
    $('load')?.remove();
    seg('sView', (v) => office.setView(v));
    for (const id of ['sView']) {
      let v = null; try { v = localStorage.getItem('ai-office-' + id); } catch {}
      if (v) document.querySelector(`#${id} button[data-v="${v}"]`)?.click();
    }
  }
  render();
  sb.channel('office')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, (p) => { if (p.eventType === 'DELETE') S.tasks.delete(p.old.id); else S.tasks.set(p.new.id, p.new); render(); if ($('dConv').open && C.conv && p.new?.conversation_id === C.conv) reloadMsgs(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'task_outputs' }, (p) => { if ($('dConv').open && C.msgs.some((m) => m.t.id === p.new?.task_id)) reloadMsgs(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, (p) => { if ($('dConv').open && p.new?.project_id === C.proj) loadConvs(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'agents' }, (p) => { if (p.eventType === 'DELETE') S.agents.delete(p.old.id); else S.agents.set(p.new.id, p.new); render(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, (p) => { if (p.new?.id) { S.projects.set(p.new.id, p.new); drawProjSelects(); render(); } })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (p) => { if (p.new?.id) S.profiles.set(p.new.id, p.new); render(); })
    .subscribe();
  setInterval(render, 15_000); // 更新「已執行幾分鐘」和離線狀態
  setInterval(async () => { await load(); render(); }, 2 * 60_000); // 保險：定期整份重抓（即時連線斷掉時也不會停在舊資料）
  // 分頁切回來、電腦睡醒、網路恢復時，馬上重抓一次
  const resync = async () => { if (document.visibilityState === 'visible') { await load(); render(); } };
  document.addEventListener('visibilitychange', resync); addEventListener('online', resync); addEventListener('focus', resync);
}

/* ---------- 管理員：同意新加入的人 ---------- */
let pendT = 0, pendList = [];
async function drawPending(force) {
  if (force || Date.now() - pendT > 60_000) { pendT = Date.now(); const { data } = await sb.rpc('pending_members'); pendList = data || []; }
  $('pendSec').hidden = !pendList.length;
  $('pendList').innerHTML = pendList.map((p) => `<div class="pr1"><b>${esc(p.display_name)}</b><small>${esc(p.email || '')}</small><button data-ok="${p.id}">同意</button></div>`).join('');
}
$('pendList').onclick = async (e) => {
  const id = e.target.dataset?.ok; if (!id) return;
  e.target.disabled = true; e.target.textContent = '處理中';
  const { error } = await sb.rpc('approve_member', { uid: id });
  if (error) { e.target.disabled = false; e.target.textContent = '失敗，再按一次'; e.target.title = error.message; return; }
  drawPending(true);
};

/* ---------- 開機 ---------- */
async function boot(session) {
  if (!session) return start(null); // 沒登入：唯讀觀看
  const user = session.user;
  const { data: ok } = await sb.rpc('is_member');
  pending = !ok; // 還沒被管理員同意：一樣進辦公室，坐在營火區，但只能看
  const { data: prof } = await sb.from('profiles').select('id').eq('id', user.id).maybeSingle();
  if (!prof) { // 第一次登入：名字用 email @ 前面那段，角色隨機，直接進辦公室（之後可以在「名字／角色」改）
    const display_name = (user.email || '新同事').split('@')[0].slice(0, 20) || '新同事';
    const { error } = await sb.from('profiles').insert({ id: user.id, display_name, accessory: Math.floor(Math.random() * FAMILIES.length) });
    if (error && !/duplicate/i.test(error.message)) {
      if (pending) return start(null); // 資料庫還沒升級：先用唯讀觀看
      showGate(`<p class="err">建立個人資料失敗：${esc(error.message)}</p><button id="gOut">登出</button>`); $('gOut').onclick = async () => { await sb.auth.signOut({ scope: 'local' }); location.reload(); }; return;
    }
  }
  if (pending) return start(user);
  await sb.from('agents').upsert(KINDS.map((kind) => ({ owner: user.id, kind })), { onConflict: 'owner,kind', ignoreDuplicates: true });
  start(user);
}
let booted = false;
sb?.auth.onAuthStateChange((ev, session) => {
  if (ev === 'SIGNED_OUT') return location.reload();
  if ((ev === 'INITIAL_SESSION' || ev === 'SIGNED_IN') && !booted) { booted = !!session; setTimeout(() => boot(session), 0); }
});
