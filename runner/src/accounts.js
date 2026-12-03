import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// 每個成員的 AI 登入資料各自放在自己的資料夾，彼此不會混用：
// ~/.ai-office/members/<成員ID>/claude.token、codex/、gemini/
export const MEMBERS_DIR = path.join(os.homedir(), '.ai-office', 'members');

export function memberDir(uid) {
  if (!/^[0-9a-f-]{36}$/i.test(uid)) throw new Error('成員 ID 格式不對');
  const d = path.join(MEMBERS_DIR, uid);
  fs.mkdirSync(d, { recursive: true, mode: 0o700 });
  return d;
}

export function paths(uid) {
  const d = memberDir(uid);
  return {
    dir: d,
    claudeDir: path.join(d, 'claude'),
    claudeToken: path.join(d, 'claude.token'),
    codexHome: path.join(d, 'codex'),
    geminiHome: path.join(d, 'gemini'),
  };
}

const exists = (f) => { try { return fs.statSync(f).size > 0; } catch { return false; } };

export function isLinked(uid, kind) {
  const p = paths(uid);
  if (kind === 'gpt') kind = 'codex'; // GPT 和 Codex 共用 ChatGPT 登入
  if (kind === 'claude') return exists(p.claudeToken);
  if (kind === 'codex') return exists(path.join(p.codexHome, 'auth.json'));
  if (kind === 'gemini') return exists(path.join(p.geminiHome, '.gemini', 'oauth_creds.json'));
  return false;
}

// 執行這個成員的 AI 時要用的環境變數。回傳 null 代表這個成員還沒連結這個 AI。
// 代跑主機本人：沒有另外連結的話，就用這台電腦本來登入的帳號。
export function envFor(uid, kind, isHostOwner) {
  const p = paths(uid);
  if (isLinked(uid, kind)) {
    if (kind === 'claude') {
      const token = fs.readFileSync(p.claudeToken, 'utf8').trim();
      fs.mkdirSync(p.claudeDir, { recursive: true, mode: 0o700 });
      return { CLAUDE_CONFIG_DIR: p.claudeDir, CLAUDE_CODE_OAUTH_TOKEN: token };
    }
    if (kind === 'codex' || kind === 'gpt') return { CODEX_HOME: p.codexHome };
    if (kind === 'gemini') return { GEMINI_CLI_HOME: p.geminiHome };
  }
  return isHostOwner ? {} : null;
}

export function unlink(uid, kind) {
  const p = paths(uid);
  const rm = (f) => { try { fs.rmSync(f, { recursive: true, force: true }); } catch {} };
  if (kind === 'claude') { rm(p.claudeToken); rm(p.claudeDir); }
  if (kind === 'codex') rm(p.codexHome);
  if (kind === 'gemini') rm(p.geminiHome);
}
