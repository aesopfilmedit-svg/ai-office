// 做完的工作：把結果裡的圖片、影片、聲音網址下載下來存進 Supabase（outputs），
// 再寫一筆 task_outputs，網站的「成果」頁就能看到，而且網址不會過期。
import { log } from './common.js';

const EXT = { image: /\.(png|jpe?g|webp|gif|avif|svg)(\?|$)/i, video: /\.(mp4|webm|mov|m4v)(\?|$)/i, audio: /\.(mp3|wav|m4a|aac|ogg|flac)(\?|$)/i };
const HOSTS = /openart|higgsfield|cloudfront|r2\.dev|googleusercontent|fal\.media|replicate|cdn/i;
const MAX = 200 * 1024 * 1024;

function guess(u) { for (const [k, re] of Object.entries(EXT)) if (re.test(u)) return k; return HOSTS.test(u) ? 'unknown' : null; }
const typeOf = (ct) => ct?.startsWith('image/') ? 'image' : ct?.startsWith('video/') ? 'video' : ct?.startsWith('audio/') ? 'audio' : null;
const extOf = (ct, u) => (ct?.split('/')[1]?.split(/[;+]/)[0] || u.match(/\.([a-z0-9]{2,5})(\?|$)/i)?.[1] || 'bin').replace('jpeg', 'jpg').replace('quicktime', 'mov');

export async function saveOutputs(sb, task, result) {
  try {
    const urls = [...new Set((result || '').match(/https?:\/\/[^\s)<>"'\]`]+/g) || [])].map((u) => u.replace(/[.,;:]+$/, ''));
    const items = [];
    for (const url of urls.slice(0, 24)) {
      if (/supabase\.co\/storage\/v1\/object\/sign\/attachments/.test(url)) continue; // 參考檔，不是成品
      const g = guess(url);
      if (!g) continue;
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(120_000) });
        const ct = r.headers.get('content-type') || '';
        const type = typeOf(ct) || (g !== 'unknown' ? g : null);
        const len = +r.headers.get('content-length') || 0;
        if (!r.ok || !type || len > MAX) { items.push({ type: g === 'unknown' ? 'link' : g, url }); continue; }
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length > MAX) { items.push({ type, url }); continue; }
        const path = `${task.owner}/${task.id}/${items.length + 1}.${extOf(ct, url)}`;
        const up = await sb.storage.from('outputs').upload(path, buf, { contentType: ct || undefined, upsert: true });
        items.push(up.error ? { type, url } : { type, path, url });
      } catch { items.push({ type: g === 'unknown' ? 'link' : g, url }); }
    }
    const text = (result || '').replace(/https?:\/\/\S+/g, '').replace(/ESTIMATE\s*\{[^}]*\}/, '').replace(/\n{3,}/g, '\n\n').trim();
    const { error } = await sb.from('task_outputs').upsert({ task_id: task.id, owner: task.owner, project_id: task.project_id ?? null, title: task.title, items, summary: text.slice(0, 1500), created_at: task.finished_at || new Date().toISOString() });
    if (error && !/relation|does not exist|schema cache/i.test(error.message)) log('⚠ 成果存檔失敗：' + error.message);
    else if (!error && items.length) log(`🖼 存好 ${items.length} 個成果：${task.title}`);
  } catch (e) { log('⚠ 成果存檔失敗：' + (e?.message || e)); }
}

// 開機時補存最近 30 天做完、還沒有成果紀錄的工作
export async function backfillOutputs(sb) {
  try {
    const since = new Date(Date.now() - 30 * 86400e3).toISOString();
    const { data: done, error } = await sb.from('tasks').select('id,owner,title,project_id,finished_at').eq('status', 'done').gte('finished_at', since).order('finished_at', { ascending: false }).limit(300);
    if (error || !done?.length) return;
    const { data: have, error: e2 } = await sb.from('task_outputs').select('task_id').in('task_id', done.map((t) => t.id));
    if (e2) return;
    const got = new Set((have || []).map((x) => x.task_id));
    const todo = done.filter((t) => !got.has(t.id));
    for (const t of todo) {
      const { data: d } = await sb.from('task_details').select('result').eq('task_id', t.id).maybeSingle();
      await saveOutputs(sb, t, d?.result || '');
    }
    if (todo.length) log(`🖼 補存了 ${todo.length} 件舊工作的成果`);
  } catch {}
}
