import fs from 'node:fs';
import path from 'node:path';
import spawn from 'cross-spawn';
import { paths, unlink } from './accounts.js';
import { log, KIND_NAME } from './common.js';

// 讓成員在「自己的瀏覽器」登入自己的 AI 帳號：
// 這台電腦啟動登入流程 → 把登入網址（和代碼）放到網頁上 → 成員在自己的裝置完成 →
// 需要貼代碼的話，成員貼在網頁上，這裡再轉交給登入流程。
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*(\x07|\x1b\\)|\x1b[()][A-Z0-9]|\r/g;
const clean = (s) => s.replace(ANSI, '');

function startPty(cmd, args, env) {
  // macOS 的 script 指令提供一個虛擬終端機，讓需要終端機的登入畫面也能運作。
  const full = { ...process.env, ...env, COLUMNS: '2000', LINES: '50', BROWSER: 'echo' };
  if (process.platform === 'darwin') {
    // Node 給子程式的 stdin 在 macOS 是 socket，script 會因為 tcgetattr 失敗而退出（Operation not supported on socket）。
    // 先經過 cat 轉成一般 pipe，script 就能正常開虛擬終端機。detached 讓我們能一次結束整組程式。
    return spawn('/bin/sh', ['-c', 'cat | { script -q /dev/null /bin/sh -c \'stty cols 2000 rows 50 2>/dev/null; exec "$@"\' sh "$@"; kill 0; }', 'sh', cmd, ...args], { env: full, stdio: ['pipe', 'pipe', 'pipe'], detached: true });
  }
  if (process.platform === 'linux') {
    const q = (a) => `'${String(a).replace(/'/g, `'\\''`)}'`;
    return spawn('script', ['-qfec', [cmd, ...args].map(q).join(' '), '/dev/null'], { env: full, stdio: ['pipe', 'pipe', 'pipe'] });
  }
  return spawn(cmd, args, { env: full, stdio: ['pipe', 'pipe', 'pipe'] });
}

function plan(kind, uid, cfg) {
  const p = paths(uid);
  if (kind === 'claude') {
    fs.mkdirSync(p.claudeDir, { recursive: true, mode: 0o700 });
    return { cmd: cfg.agents.claude?.command || 'claude', args: ['setup-token'], env: { CLAUDE_CONFIG_DIR: p.claudeDir }, needsCode: true };
  }
  if (kind === 'codex') {
    fs.mkdirSync(p.codexHome, { recursive: true, mode: 0o700 });
    return { cmd: cfg.agents.codex?.command || 'codex', args: ['login', '--device-auth'], env: { CODEX_HOME: p.codexHome }, needsCode: false };
  }
  if (kind === 'gemini') {
    const g = path.join(p.geminiHome, '.gemini');
    fs.mkdirSync(g, { recursive: true, mode: 0o700 });
    const sf = path.join(g, 'settings.json');
    let s = {}; try { s = JSON.parse(fs.readFileSync(sf, 'utf8')); } catch {}
    s.security = { ...(s.security || {}), auth: { ...(s.security?.auth || {}), selectedType: 'oauth-personal' } };
    s.selectedAuthType = 'oauth-personal';
    fs.writeFileSync(sf, JSON.stringify(s, null, 2), { mode: 0o600 });
    return { cmd: cfg.agents.gemini?.command || 'gemini', args: ['-p', 'Reply with OK'], env: { GEMINI_CLI_HOME: p.geminiHome, NO_BROWSER: 'true' }, needsCode: true };
  }
  throw new Error('不支援的 AI：' + kind);
}

const active = new Set();
function killAll(child) { try { process.kill(-child.pid, 'SIGKILL'); } catch { try { child.kill('SIGKILL'); } catch {} } }

export async function handleLink(sb, req, cfg, onDone) {
  const key = req.owner + ':' + req.kind;
  if (active.has(key)) return;
  active.add(key);
  const set = (patch) => sb.from('link_requests').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', req.id);
  try {
    if (req.action === 'unlink') {
      unlink(req.owner, req.kind);
      await set({ status: 'done', message: '已解除連結' });
      log(`⛓ 已解除 ${KIND_NAME[req.kind]} 連結（成員 ${req.owner.slice(0, 8)}）`);
      onDone?.();
      return;
    }
    const { data: claimed } = await sb.from('link_requests').update({ status: 'working', updated_at: new Date().toISOString() })
      .eq('id', req.id).eq('status', 'pending').select().maybeSingle();
    if (!claimed) return;
    log(`🔑 開始 ${KIND_NAME[req.kind]} 登入流程（成員 ${req.owner.slice(0, 8)}）`);
    const pl = plan(req.kind, req.owner, cfg);
    const child = startPty(pl.cmd, pl.args, pl.env);
    let out = '', posted = false, sentCode = false, finished = false;
    const onData = async (d) => {
      out += d.toString();
      if (out.length > 400_000) out = out.slice(-200_000);
      if (posted) return;
      const txt = clean(out);
      const url = txt.match(/https:\/\/[^\s"'<>]+/)?.[0];
      const code = req.kind === 'codex' ? txt.match(/\b[A-Z0-9]{4,5}-[A-Z0-9]{4,6}\b/)?.[0] : null;
      if (url && (req.kind !== 'codex' || code)) {
        posted = true;
        await set({ status: pl.needsCode ? 'need_code' : 'working', url, user_code: code || null,
          message: pl.needsCode ? '在你的瀏覽器打開網址並同意，再把網頁顯示的代碼貼回來。' : '在你的瀏覽器打開網址，輸入代碼並同意。' });
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (e) => { out += '\n' + e.message; });
    const exited = new Promise((r) => child.on('close', (c) => { finished = true; r(c); }));

    const deadline = Date.now() + 10 * 60_000;
    while (!finished && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 2000));
      const { data: cur } = await sb.from('link_requests').select('status,code_input').eq('id', req.id).maybeSingle();
      if (!cur || cur.status === 'cancelled') { killAll(child); break; }
      if (pl.needsCode && cur.code_input && !sentCode) {
        sentCode = true;
        child.stdin.write(cur.code_input.trim() + '\r');
        await set({ status: 'working', code_input: null, message: '已收到代碼，確認中…' });
      }
    }
    if (!finished) { killAll(child); }
    const code = await Promise.race([exited, new Promise((r) => setTimeout(() => r(null), 5000))]);
    const txt = clean(out);
    const p = paths(req.owner);
    let ok = false;
    if (req.kind === 'claude') {
      const tok = txt.replace(/\s+/g, ' ').match(/sk-ant-oat[0-9A-Za-z_\-]+/)?.[0];
      if (tok) { fs.writeFileSync(p.claudeToken, tok, { mode: 0o600 }); ok = true; }
    } else if (req.kind === 'codex') {
      ok = fs.existsSync(path.join(p.codexHome, 'auth.json'));
    } else if (req.kind === 'gemini') {
      ok = fs.existsSync(path.join(p.geminiHome, '.gemini', 'oauth_creds.json'));
    }
    const { data: last } = await sb.from('link_requests').select('status').eq('id', req.id).maybeSingle();
    if (last?.status === 'cancelled') { log('🔑 已取消登入流程'); return; }
    const tail = txt.trim().split('\n').filter(Boolean).slice(-3).join(' ').slice(-300);
    await set(ok ? { status: 'done', message: '連結完成！' } : { status: 'failed', message: (code === null && !finished ? '超過 10 分鐘沒完成。' : '登入沒有成功：') + tail });
    log(`🔑 ${KIND_NAME[req.kind]} 登入${ok ? '完成' : '失敗'}（成員 ${req.owner.slice(0, 8)}）`);
    if (ok) onDone?.();
  } catch (e) {
    await set({ status: 'failed', message: String(e?.message || e).slice(0, 300) });
  } finally {
    active.delete(key);
  }
}
