// Claude Code / Codex 的「通報」：開始或結束工作時，告訴本機的執行程式，辦公室的小人就會跟著動。
// 不會輸出任何東西、也不會讓 AI 等待：最多 1 秒就結束。
// 用法：node report.mjs <claude|codex> <start|stop>
const [kind, ev] = process.argv.slice(2);
if (process.env.AI_OFFICE_RUNNER && ev !== 'status') process.exit(0); // 執行程式自己派的工作不用重複通報
let input = '';
process.stdin.on('data', (d) => { input += d; });
let sent = false;
const send = async () => {
  if (sent) return; sent = true;
  let sid = '', j = {};
  try { j = JSON.parse(input); sid = j.session_id || ''; } catch {}
  if (ev === 'status') {
    // 狀態列：把 Claude 的 5 小時／每週額度交給執行程式，並在下方顯示一行
    const rl = j.rate_limits;
    try { if (rl) await fetch('http://127.0.0.1:47321/quota', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, rate_limits: rl }), signal: AbortSignal.timeout(500) }); } catch {}
    const f = (w) => (w?.used_percentage != null ? Math.round(100 - w.used_percentage) + '%' : '—');
    process.stdout.write(rl ? `剩餘額度｜5 小時 ${f(rl.five_hour)}・本週 ${f(rl.seven_day)}` : (j.model?.display_name || ''));
    process.exit(0);
  }
  try {
    await fetch('http://127.0.0.1:47321/activity', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind, ev, sid }), signal: AbortSignal.timeout(800),
    });
  } catch {}
  process.exit(0);
};
process.stdin.on('end', send);
setTimeout(send, 300); // 沒有 stdin 也照樣送
