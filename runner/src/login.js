import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { loadConfig, makeClient } from './common.js';

const cfg = loadConfig();
const sb = makeClient(cfg);
const rl = readline.createInterface({ input, output });

const email = (await rl.question('登入用的 email：')).trim();
const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
if (error) {
  console.error('寄送驗證碼失敗：', error.message);
  console.error('請確認這個 email 已經在網頁上登入過一次。');
  process.exit(1);
}
const token = (await rl.question('信箱收到的 6 位數驗證碼：')).trim();
const { data, error: e2 } = await sb.auth.verifyOtp({ email, token, type: 'email' });
rl.close();
if (e2 || !data.session) {
  console.error('驗證失敗：', e2?.message || '沒有拿到登入資料');
  process.exit(1);
}
console.log(`登入成功：${data.user.email}`);
console.log('接著執行 npm start 啟動執行程式。');
process.exit(0);
