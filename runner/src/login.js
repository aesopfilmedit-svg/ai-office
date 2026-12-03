import readline from 'node:readline';
import { loadConfig, makeClient } from './common.js';

// 用「執行程式密碼」登入：先在網頁右上角「執行程式密碼」設定一組密碼。
const cfg = loadConfig();
const sb = makeClient(cfg);

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
let muted = false;
rl._writeToOutput = (s) => { if (!muted) process.stdout.write(s); else if (s !== '\r\n' && s !== '\n') process.stdout.write('*'); };
const ask = (q, hide = false) => new Promise((resolve) => {
  muted = false;
  rl.question(q, (a) => { muted = false; if (hide) process.stdout.write('\n'); resolve(a.trim()); });
  muted = hide; // 提示字顯示完之後才開始把輸入變成 *
});

const email = await ask('登入用的 email：');
const password = await ask('執行程式密碼（在網頁上設定的那組）：', true);
rl.close();

const { data, error } = await sb.auth.signInWithPassword({ email, password });
if (error || !data.session) {
  console.error('登入失敗：', error?.message || '沒有拿到登入資料');
  console.error('請確認 email 正確，並且已經在網頁上設定過「執行程式密碼」。');
  process.exit(1);
}
console.log(`登入成功：${data.user.email}`);
console.log('接著執行 npm start 啟動執行程式。');
process.exit(0);
