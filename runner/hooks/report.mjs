// Claude Code / Codex 的「通報」：開始或結束工作時，告訴本機的執行程式，辦公室的小人就會跟著動。
// 不會輸出任何東西、也不會讓 AI 等待：最多 1 秒就結束。
// 用法：node report.mjs <claude|codex> <start|stop>
const [kind, ev] = process.argv.slice(2);
if (process.env.AI_OFFICE_RUNNER) process.exit(0); // 執行程式自己派的工作不用重複通報
let input = '';
process.stdin.on('data', (d) => { input += d; });
const send = async () => {
  let sid = '';
  try { sid = JSON.parse(input).session_id || ''; } catch {}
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
