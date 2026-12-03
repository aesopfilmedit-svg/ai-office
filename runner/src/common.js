import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');
export const KINDS = ['claude', 'gemini', 'gpt', 'codex'];
export const KIND_NAME = { claude: 'Claude', gemini: 'Gemini', gpt: 'GPT', codex: 'Codex' };

export const expandHome = (p) => (p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p);

export function loadConfig() {
  const file = path.join(ROOT, 'config.json');
  if (!fs.existsSync(file)) {
    console.error('找不到 runner/config.json。請先複製 config.example.json 成 config.json，再填入 Supabase 的網址和 anon key。');
    process.exit(1);
  }
  const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!cfg.supabaseUrl?.startsWith('https://') || !cfg.supabaseAnonKey || cfg.supabaseAnonKey.includes('貼上')) {
    console.error('config.json 裡的 supabaseUrl 或 supabaseAnonKey 還沒填好。');
    process.exit(1);
  }
  cfg.workspaceRoot = path.resolve(expandHome(cfg.workspaceRoot || '~/ai-office-workspace'));
  cfg.timeoutMinutes = Number(cfg.timeoutMinutes) || 30;
  cfg.agents = cfg.agents || {};
  return cfg;
}

// 登入資料只存在這台電腦的使用者資料夾裡，權限設成只有自己能讀。
const SESSION_DIR = path.join(os.homedir(), '.ai-office');
const SESSION_FILE = path.join(SESSION_DIR, 'session.json');
const fileStorage = {
  getItem(key) {
    try { return JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'))[key] ?? null; } catch { return null; }
  },
  setItem(key, value) {
    fs.mkdirSync(SESSION_DIR, { recursive: true, mode: 0o700 });
    let all = {};
    try { all = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8')); } catch {}
    all[key] = value;
    fs.writeFileSync(SESSION_FILE, JSON.stringify(all), { mode: 0o600 });
  },
  removeItem(key) {
    try {
      const all = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'));
      delete all[key];
      fs.writeFileSync(SESSION_FILE, JSON.stringify(all), { mode: 0o600 });
    } catch {}
  },
};

export function makeClient(cfg) {
  return createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { storage: fileStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
}

export const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
export const log = (...a) => console.log(new Date().toLocaleTimeString('zh-TW', { hour12: false }), ...a);
