// 產圖／產影片的選項清單：從主機 Mac 讀到的 OpenArt、Higgsfield 真實模型資料（catalog.json）整理成表單用的格式。
// 每個模型 → 幾種「做法」(mode) → 每種做法的欄位（選項、預設值、上下限）與可放的參考檔角色。
import RAW from './catalog.json';

export const LABEL = {
  aspectRatio: '比例', aspect_ratio: '比例', resolution: '解析度', resolutionTier: '解析度', imageCount: '張數', videoCount: '支數', count: '數量',
  duration: '秒數', quality: '品質', generateAudio: '產生聲音', generate_audio: '產生聲音', audio: '產生聲音', generateSound: '產生聲音', sound: '聲音',
  mode: '模式', seed: '種子', autoEnhancePrompt: 'AI 自動潤飾描述', enhancePrompt: '潤飾描述', enhance_prompt: '潤飾描述', enablePromptExpansion: '擴寫描述', promptExtend: '擴寫描述',
  promptExpansionMode: '擴寫方式', outputFormat: '檔案格式', output_format: '檔案格式', outputCompression: '壓縮程度', background: '背景', negativePrompt: '不要出現',
  dynamicRange: '動態範圍', dynamic_range: '動態範圍', variant: '版本', genre: '類型', thinkingMode: '思考模式', thinking_level: '思考程度', thinking: '思考程度', lockAspectRatio: '鎖定比例',
  customWidth: '自訂寬', customHeight: '自訂高', width: '寬', height: '高', format: '格式', strength: '參考強度', length: '長度', resultType: '結果', seriesAmount: '組圖張數',
  multiShot: '多鏡頭', multi_shots: '多鏡頭', multi_shot_mode: '多鏡頭方式', shotType: '分鏡方式', bitrate_mode: '位元率', extension_mode: '延伸方向', draft: '草稿', magic_prompt: '魔法描述',
  is_inpaint: '局部重繪', remove_bg: '去背', model_type: '類型', style_match: '風格吻合', slow_motion: '慢動作', speedramp: '變速', cfg_scale: '貼近描述程度', enable_thinking: '思考模式',
  enable_web_search: '上網搜尋', enable_image_search: '搜尋圖片', frame_count: 'GIF 格數', frame_duration_ms: '每格毫秒', fps: '每秒格數', preset: '預設', model_version: '模型版本',
  face_enhancement: '臉部強化', face_enhancement_creativity: '臉部創意', face_enhancement_strength: '臉部強度', sharpen: '銳利', denoise: '降噪', creativity: '創意', texture: '質感',
  autoprompt: '自動描述', operation: '操作', colormap: '色彩', side_by_side: '並排', apply_mask: '套用遮罩', sync_mode: '對嘴方式', target_language: '目標語言', camera_style: '攝影風格',
  light_scheme: '燈光', color_grading: '調色', prompt_language: '描述語言', section: '段落', light: '燈光', sheetQuality: '分鏡品質', videoAspectRatio: '比例', videoResolution: '解析度',
  videoQuality: '影片品質', videoDuration: '秒數', expand_top: '往上擴', expand_bottom: '往下擴', expand_left: '往左擴', expand_right: '往右擴', creationMode: '建立方式', voice_type: '聲音類型',
};
export const MODE_NAME = {
  text2image: '文字產圖', image2image: '參考圖產圖', text2video: '文字產影片', image2video: '圖片變影片（起始／結尾畫面）', element2video: '參考素材產影片',
  'preview-shot-plan': '預覽分鏡', 'generate-shot-video': '產生分鏡影片',
};
export const ROLE_NAME = {
  ref: '參考', start: '起始畫面', end: '結尾畫面', start_image: '起始畫面', end_image: '結尾畫面', image_references: '參考圖', video_references: '參考影片', audio_references: '參考聲音',
  image: '圖片', images: '圖片', mask: '遮罩', input_video: '原始影片', input_audio: '原始聲音', input_images: '素材圖', product_image: '商品圖', product_photo: '商品照', character_photo: '人物照',
  character_image: '人物圖', character_images: '人物圖', model_image: '模特兒圖', location_image: '場景圖', location_photo: '場景照', video: '影片', ref_image: '參考圖', avatars: '頭像',
};
export const labelOf = (k) => LABEL[k] || k;

// OpenArt 這些欄位由描述／參考檔處理，不放進表單
const OA_SKIP = new Set(['prompt', 'visualReferences', 'startFrame', 'endFrame', 'multiPrompt', 'sceneDescription', 'characterReferenceImageUrls', 'environmentReferenceImageUrl', 'creationMode']);
function oaField(f) {
  if (OA_SKIP.has(f.n)) return null;
  const x = { key: f.n, label: labelOf(f.n), def: f.d };
  if (f.e) Object.assign(x, { type: 'enum', values: f.e });
  else if (f.t === 'boolean') x.type = 'bool';
  else if (f.t === 'integer' || f.t === 'number') Object.assign(x, { type: f.t === 'integer' ? 'int' : 'num', min: f.min, max: f.max });
  else if (f.t === 'string') x.type = 'text';
  else return null;
  if (x.type === 'enum' && x.values.length === 1 && f.n !== 'resolution') return null; // 只有一個選項：不用選
  return x;
}
function oaRefs(mode, fields) {
  const vr = fields.find((f) => f.n === 'visualReferences'), sf = fields.find((f) => f.n === 'startFrame'), ef = fields.find((f) => f.n === 'endFrame');
  if (sf) return { roles: ef ? ['start', 'end'] : ['start'], need: !!sf.r, max: ef ? 2 : 1 };
  if (vr) return { roles: ['ref'], need: !!vr.r, max: vr.max || 20 };
  if (fields.some((f) => f.n === 'characterReferenceImageUrls')) return { roles: ['ref'], need: false, max: 4 };
  return null;
}
function openart(kind) {
  const all = { ...RAW.openart.image_models, ...RAW.openart.video_models };
  return Object.entries(all).map(([id, m]) => {
    const modes = Object.entries(m.modes).filter(([, md]) => md.kind === kind)
      .map(([k, md]) => ({ id: k, name: MODE_NAME[k] || k, cr: md.cr, fields: md.f.map(oaField).filter(Boolean), refs: oaRefs(k, md.f) }));
    return modes.length ? { id, name: m.name, modes, cr: Math.min(...modes.map((x) => x.cr)) } : null;
  }).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
}

function hfField(k, p) {
  const x = { key: k, label: labelOf(k), def: p.default };
  if (p.enum) Object.assign(x, { type: 'enum', values: p.enum });
  else if (p.type === 'bool') x.type = 'bool';
  else if (p.type === 'number') Object.assign(x, { type: 'num', min: p.min, max: p.max });
  else return null; // id 類、陣列類的參數不放進表單
  return x;
}
function higgsfield(kind) {
  return (RAW.higgsfield.models[kind] || []).map((m) => {
    const fields = [];
    if (m.aspect_ratios?.length) fields.push({ key: 'aspect_ratio', label: '比例', type: 'enum', values: m.aspect_ratios });
    const d = m.durations;
    if (d?.options) fields.push({ key: 'duration', label: '秒數', type: 'enum', values: d.options, def: d.default });
    else if (d && !Array.isArray(d)) fields.push({ key: 'duration', label: '秒數', type: 'int', min: d.min, max: d.max, def: d.default });
    if (m.resolutions?.length) fields.push({ key: 'resolution', label: '解析度', type: 'enum', values: m.resolutions });
    fields.push({ key: 'count', label: '數量', type: 'int', min: 1, max: Math.min(4, m.max_count || 4), def: 1 });
    for (const [k, p] of Object.entries(m.other_params || {})) { const f = hfField(k, p); if (f) fields.push(f); }
    const roles = m.medias_roles || [];
    return { id: m.id, name: m.name === m.id ? m.id : `${m.name}`, sub: m.id, modes: [{ id: 'default', name: '一般', fields, refs: roles.length ? { roles, need: false, max: 8 } : null }] };
  });
}

export const CATALOG = {
  openart: { name: 'OpenArt', tool: 'openart', balance: RAW.openart.balance, image: openart('image'), video: openart('video') },
  higgsfield: { name: 'Higgsfield', tool: 'higgsfield1', balance: RAW.higgsfield.balance?.credits, image: higgsfield('image'), video: higgsfield('video') },
};
