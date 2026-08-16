// 竖版九宫格验证：AI 直接生成 2:3 竖版人像格（匹配模板槽位 0.6882）
//
// 背景：模板照片槽位是竖长方形（451×655），方形照片裁入会损失左右 1/3 内容。
// 假设：豆包支持自定义 1602×2328 竖版尺寸，且竖版画布下 3×3 网格依然稳定。
//
// 用法：node scripts/validate-grid-vertical.mjs
// 输出：preview/vv-<baby>/full.png + cells/，末尾打印报告。

import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { removeWatermark } from './lib-watermark.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PROJECT = path.resolve(ROOT, '..');

const API_URL = process.env.DOUBAO_API_URL || 'https://ark.cn-beijing.volces.com/api/v3/images/generations';
const MODEL = process.env.DOUBAO_MODEL || 'doubao-seedream-5-0-260128';

// 0.55 极端竖版画布（1440×2622）实测被 AI 信箱化（上下留白+行高即兴），弃用。
// 定稿：成熟稳定的 1602×2328（0.6882），合成时居中裁到 0.55（损失 19% 宽度，特写可接受）。
const W = 1602, H = 2328;           // 竖版画布（稳定比例 0.6882）
const CELL_W = W / 3, CELL_H = H / 3; // 534×776
const INSET = 18; // 裁格内缩：AI 画布边缘常有渐变/暗角带（dj3 实测顶部灰带 >10px），18px 裁净
const SCAN_RANGE = 40;
const LINE_RGB = { r: 0xFF, g: 0xFF, b: 0xFF };
const TOL = 22, MIN_SCORE = 0.8;

const BABIES = [
  { tag: 'baby1', path: path.join(PROJECT, 'templates/babyimage.png') },
  { tag: 'baby2', path: path.join(PROJECT, 'templates/babyimage2.png') },
  // 真机验收宝宝（无牙，用于口腔保真回归验证）；仅在 --only=baby3 时参与
  { tag: 'baby3', path: path.join(ROOT, 'preview/yuantu-baby3.png') },
];
// --only=baby1 只跑指定宝宝；--tag=v4 自定义输出目录前缀（默认 v3）；
// --book=dream_job 选择绘本内容 prompt（默认 self_intro，可选 color_recognition）
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').split('=')[1] || null;
const RUN_TAG = (process.argv.find(a => a.startsWith('--tag=')) || '').split('=')[1] || 'v3';
const BOOK = (process.argv.find(a => a.startsWith('--book=')) || '').split('=')[1] || 'self_intro';
const babiesToRun = ONLY ? BABIES.filter(b => b.tag === ONLY) : BABIES.filter(b => b.tag !== 'baby3');
const SIZE_CANDIDATES = ['1602x2328'];

function loadApiKey() {
  if (process.env.DOUBAO_API_KEY) return process.env.DOUBAO_API_KEY;
  const envPath = path.join(PROJECT, 'backend/babybook-backend/.env');
  const text = fs.readFileSync(envPath, 'utf8');
  const m = text.match(/^DOUBAO_API_KEY=(.+)$/m);
  if (!m) throw new Error('未找到 DOUBAO_API_KEY');
  return m[1].trim().replace(/^["']|["']$/g, '');
}

// ============ 各绘本 9 格内容描述 ============
// 通用约束：
// - 格子9 必须「主体在上半部 + 底部约 1/3 干净纯色留白」——徽章水印固定压在右下角，
//   构图规避让水印只落在可无痕修复的纯色区域（教训：压到主体会糊，见 MILESTONE2-NOTES）
// - 每格写清主体、道具、构图；不依赖 AI 自由发挥

const GRID_CONTENT = {
  self_intro: `- 格子1（左上）：宝宝头部特写，面向镜头，竖版构图，展示完整的头部、耳朵、脖子、肩膀
- 格子2（中上）：宝宝双眼特写，竖版构图，展示两只完整的眼睛、眉毛、部分脸部
- 格子3（右上）：宝宝耳朵特写，竖版构图，展示完整的耳朵和周围区域
- 格子4（左中）：宝宝鼻子特写，竖版构图，展示完整的鼻子和周围区域
- 格子5（正中）：宝宝嘴巴特写，竖版构图，展示完整的嘴巴和周围区域，嘴唇轻闭的抿嘴微笑——上下嘴唇自然闭合、嘴巴不张开，看不到口腔内部，没有任何牙齿
- 格子6（右中）：宝宝脖子特写，竖版构图，展示完整的脖子和周围区域
- 格子7（左下）：宝宝一只手的特写（画面里只出现一只手，禁止出现两只手），手掌完全张开、掌心正面朝向镜头，恰好5根手指（1根大拇指加4根手指）自然分开、根根分明，禁止出现多指、缺指、并指或粘连畸形，竖版构图
- 格子8（中下）：宝宝肚子特写，竖版构图，穿着露肚装或衣服撩起，展示圆润可爱的肚子和肚脐
- 格子9（右下）：宝宝双脚特写，宝宝躺在干净的纯白色床单上、两只脚的脚心正面朝向镜头、脚趾朝上，每只脚恰好5根脚趾（1根大脚趾加4根小脚趾，从大到小依次排列、根根分明，两只脚共10根脚趾），脚掌位于画面的上半部分，画面下半部分（约三分之一）是大面积平整干净的纯白色床单留白，下半部分不得出现任何物体、脚趾、阴影杂物，竖版构图，禁止出现多趾、缺趾、并趾、粘连或畸形`,

  dream_job: `- 格子1（左上）：宝宝扮演医生，穿着迷你白大褂、脖子上挂着玩具听诊器，抿嘴微笑，竖版构图
- 格子2（中上）：宝宝扮演老师，站在一块小木框黑板前（黑板上只有简单粉笔画、没有任何文字），手拿一支粉笔，竖版构图
- 格子3（右上）：宝宝扮演宇航员，穿着迷你白色宇航服，头盔抱在怀里，竖版构图
- 格子4（左中）：宝宝扮演警察，穿着迷你深蓝色警服、戴小警帽，竖版构图
- 格子5（正中）：宝宝扮演运动员，穿着迷你运动服，脚边放着一个足球，竖版构图
- 格子6（右中）：宝宝扮演科学家，穿着迷你白色实验服，手拿装有彩色液体的小烧瓶，竖版构图
- 格子7（左下）：宝宝扮演厨师，戴白色厨师帽、围小围裙，手拿小木勺，竖版构图
- 格子8（中下）：宝宝扮演作家，坐在小木桌前，手拿一支大铅笔，桌上有一本翻开的空白书，竖版构图
- 格子9（右下）：宝宝扮演音乐家，坐在一个浅奶油色的圆润圆柱形矮凳后面，圆柱凳位于画面下半部分（约占二分之一）、凳面大面积纯色平整、无纹理无图案，宝宝上半身露出在圆柱凳上方、怀里抱着一把迷你木吉他，宝宝的双腿被圆柱凳自然完全遮挡，凳面不得出现任何物体、不得出现宝宝身体的任何部位、无阴影杂物，竖版构图`,

  color_recognition: `- 格子1（左上）：宝宝抱着一个红红的苹果，红色物品是画面视觉焦点，竖版构图
- 格子2（中上）：宝宝拿着一根橙色的胡萝卜，橙色物品是画面视觉焦点，竖版构图
- 格子3（右上）：宝宝拿着一根黄色的香蕉，黄色物品是画面视觉焦点，竖版构图
- 格子4（左中）：宝宝拿着一片大大的绿色树叶，绿色物品是画面视觉焦点，竖版构图
- 格子5（正中）：宝宝双手把一个蓝色云朵形状的抱枕（柔软毛绒质感、上面有白色小云朵图案）环抱在胸前，抱枕位于画面下半部分、不遮挡宝宝脸部，宝宝完整的头部在抱枕上方清晰可见，蓝色物品是画面视觉焦点，竖版构图
- 格子6（右中）：宝宝拿着一串紫色的葡萄，紫色物品是画面视觉焦点，竖版构图
- 格子7（左下）：宝宝拿着一朵粉色的小花，粉色物品是画面视觉焦点，竖版构图
- 格子8（中下）：宝宝抱着一只棕色的小熊玩偶，棕色物品是画面视觉焦点，竖版构图
- 格子9（右下）：宝宝抱着一只灰色的大象玩偶。最高优先级约束：画面里必须先有宝宝——宝宝的脸和上半身必须清晰可见，大象玩偶只是宝宝怀里抱着的道具，绝对禁止只画大象而没有宝宝（宝宝和小象都必须出现，缺一不可）。宝宝坐在一个浅奶油色的圆润圆柱形矮凳后面，圆柱凳位于画面下半部分（约占二分之一）、凳面大面积纯色平整、无纹理无图案，宝宝上半身和完整的小象露出在圆柱凳上方，宝宝的身体和小象的下半身被圆柱凳自然完全遮挡，凳面不得出现宝宝身体和小象的任何部位、无阴影、无反射、无倒影，竖版构图，灰色物品是画面视觉焦点`,
};

// 各书的差异化人物/风格要求（人物一致性部分共用）
const BOOK_STYLE = {
  self_intro: `- 真实摄影风格，柔和自然光，商业儿童摄影质感
- 人物肤色：白皙偏粉，带有婴儿健康红润感（即使参考图偏黄也要调整为白皙粉嫩）
- 高清8k，真实皮肤纹理，表情自然可爱——所有格子统一为嘴唇轻闭的抿嘴微笑：嘴角微微上扬、上下嘴唇自然闭合、嘴巴不张开
- 每个格子内照片背景为柔和的摄影棚背景（浅暖色调），铺满整个格子，不留白边`,
  dream_job: `- 真实摄影风格，柔和自然光，商业儿童摄影质感
- 人物肤色：白皙偏粉，带有婴儿健康红润感（即使参考图偏黄也要调整为白皙粉嫩）
- 高清8k，真实皮肤纹理，表情自然可爱——所有格子统一为嘴唇轻闭的抿嘴微笑：嘴角微微上扬、上下嘴唇自然闭合、嘴巴不张开
- 职业服装为迷你儿童版道具服，尺寸合身、可爱、玩具感，禁止成人化
- 每个格子内照片背景为柔和的摄影棚背景（浅暖色调），铺满整个格子，不留白边`,
  color_recognition: `- 真实摄影风格，柔和自然光，商业儿童摄影质感
- 人物肤色：白皙偏粉，带有婴儿健康红润感（即使参考图偏黄也要调整为白皙粉嫩）
- 高清8k，真实皮肤纹理，表情自然可爱——所有格子统一为嘴唇轻闭的抿嘴微笑：嘴角微微上扬、上下嘴唇自然闭合、嘴巴不张开
- 每个格子里宝宝穿着该格主题颜色的衣服（红色格穿红色、橙色格穿橙色、黄色格穿黄色、绿色格穿绿色、蓝色格穿蓝色、紫色格穿紫色、粉色格穿粉色、棕色格穿棕色、灰色格穿灰色），衣服颜色柔和纯正、与该格主题物品颜色一致呼应
- 每格的主题颜色物品必须色彩饱和纯正、与宝宝衣服同为该格视觉焦点
- 每个格子内只能出现该格主题色的道具物品，严禁其他颜色的道具串入（例如蓝色气球只能出现在蓝色格）
- 每个格子内照片背景为柔和的摄影棚背景（浅暖色调， neutral 不偏向任何主题色），铺满整个格子，不留白边`,
};

function buildPrompt(bookKey) {
  return `【任务】参考图2的宝宝照片，生成一张 3×3 九宫格宝宝写真照片墙（竖版长方形画布）。

图1是九宫格布局模板：3×3 网格，每个格子是竖长方形（高大于宽），奶油色背景，白色分隔线。
图2是宝宝照片。

【布局要求】（最重要，优先级最高）：
- 输出严格保持图1的 3×3 网格结构，9 个竖长方形格子大小完全一致
- 4 条分隔线必须【覆盖在照片之上】，完整、连续、清晰可见
- 整幅画布只允许有这 4 条白色分隔线（2 横 2 竖），格子内部禁止出现任何额外的白色线条、白色横线、白色竖线
- 每个格子内部是一张完整连续的照片：画面从格子顶部连续延伸到底部，禁止把一个格子画成上下两块拼接，禁止在格子中间出现横贯该格左右的白色横带、浅色分割带
- 照片不得遮挡、覆盖、打断任何一段分隔线
- 分隔线的位置、颜色、宽度与图1完全保持一致
- 每个格子是一张独立的竖版宝宝写真照片，照片铺满格子（但分隔线压在最上层）
- 格子内禁止出现任何文字、编号、图标、水印框

【9 个格子的内容】（从上到下、从左到右）：
${GRID_CONTENT[bookKey]}

【人物要求】（9 个格子必须是同一个宝宝）：
- 面部保真（最高优先级）：9 个格子的宝宝必须与图 2 参考照片是同一个人——五官、脸型、眉眼、发型严格还原参考图，不得美化改造成另一个宝宝
- 口腔保真（最高优先级）：参考图2的宝宝是还没长牙的小婴儿——所有格子宝宝的嘴巴始终保持自然闭合的抿嘴微笑，只能看到粉嫩的嘴唇，看不到口腔内部、舌头和牙床，绝对禁止出现白色牙齿、门牙或任何可见牙齿
${BOOK_STYLE[bookKey]}

【禁止】：
- 禁止任何文字、数字、图标出现在画面中
- 禁止照片遮挡分隔线
- 禁止改变分隔线的位置、颜色、宽度
- 禁止格子之间互相溢出、错位
- 禁止每个格子生成不同的宝宝
- 禁止卡通或插画风格
- 禁止画布四周边缘出现渐变带、暗角、阴影边、边框线（边缘 20px 内必须是与格子一致的均匀内容）`;
}

async function generateGrid(apiKey, templatePath, babyPath, outPath, bookKey) {
  const templateB64 = fs.readFileSync(templatePath).toString('base64');
  const babyB64 = fs.readFileSync(babyPath).toString('base64');
  const prompt = buildPrompt(bookKey);
  let lastErr;
  for (const size of SIZE_CANDIDATES) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 300_000);
    const start = Date.now();
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: MODEL,
          prompt,
          size,
          watermark: true,
          sequential_image_generation: 'disabled',
          response_format: 'url',
          stream: false,
          image: [`data:image/png;base64,${templateB64}`, `data:image/png;base64,${babyB64}`],
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const json = await res.json();
      const url = json?.data?.[0]?.url;
      if (!url) throw new Error('响应无图片 URL');
      const imgRes = await fetch(url);
      fs.writeFileSync(outPath, Buffer.from(await imgRes.arrayBuffer()));
      return { seconds: (Date.now() - start) / 1000, size };
    } catch (err) {
      lastErr = err;
      console.log(`   ⚠️ 尺寸 ${size} 失败（${err.message.slice(0, 120)}），尝试下一个...`);
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

function detectLine(data, imgW, imgH, expected, isVertical) {
  const step = 4;
  let best = { pos: expected, score: 0 };
  for (let d = -SCAN_RANGE; d <= SCAN_RANGE; d++) {
    const p = expected + d;
    if (p < 0 || p >= (isVertical ? imgW : imgH)) continue;
    let hits = 0, total = 0;
    for (let q = 0; q < (isVertical ? imgH : imgW); q += step) {
      const i = isVertical ? (q * imgW + p) * 3 : (p * imgW + q) * 3;
      if (Math.abs(data[i] - LINE_RGB.r) <= TOL &&
          Math.abs(data[i + 1] - LINE_RGB.g) <= TOL &&
          Math.abs(data[i + 2] - LINE_RGB.b) <= TOL) hits++;
      total++;
    }
    const score = hits / total;
    if (score > best.score) best = { pos: p, score };
  }
  return best;
}

// 全图扫描「多余白线」：期望横线 {h1,h2}、竖线 {v1,v2} 之外，
// 任何横贯/纵贯全图的白线（得分>0.7、连续≥3 行/列）都是 AI 多画的，
// 检测裁剪无法规避（4 条主线都对，多线留在格内）→ 判结构不合格触发重试。
// 注 1：格内局部白线（凳面交界等）不横贯全图，得分远低于 0.7，不会误报。
// 注 2：画布边缘 20px 内不扫——AI 偶尔沿四边画边框线（v4-baby1 实测 @6/@2320），
//   必然被 INSET=18 裁格内缩裁掉、不进格子内容，不属于结构问题。
const EDGE_EXCLUDE = 20;
function scanExtraLines(data, imgW, imgH, expectedPositions, isVertical) {
  const span = isVertical ? imgW : imgH;   // 线方向上的扫描范围
  const length = isVertical ? imgH : imgW; // 线的长度
  const on = [];
  for (let p = EDGE_EXCLUDE; p < span - EDGE_EXCLUDE; p += 2) {
    let hits = 0, total = 0;
    for (let q = 0; q < length; q += 4) {
      const i = isVertical ? (q * imgW + p) * 3 : (p * imgW + q) * 3;
      if (Math.abs(data[i] - LINE_RGB.r) <= TOL &&
          Math.abs(data[i + 1] - LINE_RGB.g) <= TOL &&
          Math.abs(data[i + 2] - LINE_RGB.b) <= TOL) hits++;
      total++;
    }
    on.push({ p, white: hits / total > 0.7 });
  }
  // 连续白段（步长 2，连续≥3 个采样点 ≈ ≥6px 宽）
  let extra = 0, run = [];
  for (let k = 0; k <= on.length; k++) {
    if (k < on.length && on[k].white) { run.push(on[k].p); continue; }
    if (run.length >= 3) {
      const center = run[Math.floor(run.length / 2)];
      if (expectedPositions.every((e) => Math.abs(center - e) > 60)) {
        extra++;
        console.log(`   ⚠️ 多余${isVertical ? '竖' : '横'}线 @${center}（宽 ${run[run.length - 1] - run[0]}px）`);
      }
    }
    run = [];
  }
  return extra;
}

async function analyze(imagePath, runDir) {
  const base = sharp(imagePath).resize(W, H, { fit: 'fill' }).removeAlpha();
  const { data, info } = await base.clone().raw().toBuffer({ resolveWithObject: true });
  const meta = await sharp(imagePath).metadata();

  const lines = {
    v1: detectLine(data, info.width, info.height, CELL_W, true),
    v2: detectLine(data, info.width, info.height, CELL_W * 2, true),
    h1: detectLine(data, info.width, info.height, CELL_H, false),
    h2: detectLine(data, info.width, info.height, CELL_H * 2, false),
  };
  const extraLines =
    scanExtraLines(data, info.width, info.height, [CELL_H, CELL_H * 2], false) +
    scanExtraLines(data, info.width, info.height, [CELL_W, CELL_W * 2], true);

  const xs = [0, lines.v1.score >= MIN_SCORE ? lines.v1.pos : CELL_W,
              lines.v2.score >= MIN_SCORE ? lines.v2.pos : CELL_W * 2, W];
  const ys = [0, lines.h1.score >= MIN_SCORE ? lines.h1.pos : CELL_H,
              lines.h2.score >= MIN_SCORE ? lines.h2.pos : CELL_H * 2, H];

  fs.mkdirSync(path.join(runDir, 'cells'), { recursive: true });
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      await sharp(imagePath)
        .resize(W, H, { fit: 'fill' })
        .extract({
          left: Math.round(xs[c]) + INSET,
          top: Math.round(ys[r]) + INSET,
          width: Math.round(xs[c + 1] - xs[c]) - INSET * 2,
          height: Math.round(ys[r + 1] - ys[r]) - INSET * 2,
        })
        .png()
        .toFile(path.join(runDir, 'cells', `cell-${r * 3 + c + 1}.png`));
    }
  }
  return { actualSize: `${meta.width}×${meta.height}`, lines, extraLines };
}

const apiKey = !process.argv.includes('--recrop') ? loadApiKey() : null;
const report = [];

// 水印去除：下载/已有 full.png → full-nowm.png（α 模板逆运算），格子从去水印图裁出
async function cleanAndAnalyze(runDir) {
  const fullPath = path.join(runDir, 'full.png');
  const cleanPath = path.join(runDir, 'full-nowm.png');
  if (await removeWatermark(fullPath, cleanPath)) {
    console.log(`🧹 水印已逆运算去除: full-nowm.png`);
  }
  return analyze(cleanPath, runDir);
}

// --recrop 模式：不调用 API，对已有 full.png 去水印 + 重新裁格
// 用法：node scripts/validate-grid-vertical.mjs --recrop v3-baby1 v3-baby2
if (process.argv.includes('--recrop')) {
  const tags = process.argv.slice(process.argv.indexOf('--recrop') + 1);
  for (const tag of tags) {
    const runDir = path.join(ROOT, 'preview', tag);
    console.log(`\n♻️ [${tag}] 去水印 + 重新裁格...`);
    const analysis = await cleanAndAnalyze(runDir);
    console.log(`📐 线得分 ${JSON.stringify(Object.fromEntries(Object.entries(analysis.lines).map(([k, v]) => [k, +v.score.toFixed(2)])))}`);
  }
  console.log('\n♻️ 全部重裁完成');
  process.exit(0);
}

for (const baby of babiesToRun) {
  const tag = `${RUN_TAG}-${baby.tag}`;
  if (!GRID_CONTENT[BOOK]) { console.error(`未知绘本: ${BOOK}（可选: ${Object.keys(GRID_CONTENT).join(', ')}）`); process.exit(1); }
  const runDir = path.join(ROOT, 'preview', tag);
  fs.mkdirSync(runDir, { recursive: true });
  const outPath = path.join(runDir, 'full.png');

  // 网格结构重试：任一分隔线未检出 = AI 结构不合格（线缺失/格内多线），
  // 用默认线位硬裁会把线残段裁进格子（cr6 实测翻车）→ 重生成，最多 2 次
  const MAX_RETRY = 2;
  let result, analysis, d, lost = 99;
  for (let attempt = 0; attempt <= MAX_RETRY; attempt++) {
    console.log(`\n🚀 [${tag}] 竖版九宫格生成中${attempt ? `（结构重试 ${attempt}/${MAX_RETRY}）` : ''}...`);
    try {
      result = await generateGrid(apiKey, path.join(ROOT, 'assets/anchor-grid-v-white12.png'), baby.path, outPath, BOOK);
      console.log(`✅ 成功（尺寸 ${result.size}），${result.seconds.toFixed(1)}s`);
      analysis = await cleanAndAnalyze(runDir);
    } catch (err) {
      console.error(`❌ [${tag}] 失败: ${err.message}`);
      result = null;
      break;
    }
    const driftOf = (l, expected) => (l.score >= MIN_SCORE ? l.pos - expected : null);
    d = {
      v1: driftOf(analysis.lines.v1, CELL_W),
      v2: driftOf(analysis.lines.v2, CELL_W * 2),
      h1: driftOf(analysis.lines.h1, CELL_H),
      h2: driftOf(analysis.lines.h2, CELL_H * 2),
    };
    lost = Object.values(d).filter((v) => v === null).length + (analysis.extraLines || 0);
    if (lost === 0) break;
    console.log(`⚠️ [${tag}] 结构不合格（缺线 ${Object.values(d).filter((v) => v === null).length}，多线 ${analysis.extraLines || 0}）${attempt < MAX_RETRY ? '，重新生成...' : '，重试耗尽，保留本次结果'}`);
  }
  if (!result) { report.push({ run: tag, error: '生成失败' }); continue; }

  const scores = Object.fromEntries(Object.entries(analysis.lines).map(([k, v]) => [k, +v.score.toFixed(2)]));
  console.log(`📐 实际尺寸 ${analysis.actualSize}，线得分 ${JSON.stringify(scores)}，漂移 ${JSON.stringify(d)}`);
  report.push({ run: tag, seconds: +result.seconds.toFixed(1), apiSize: result.size, actual: analysis.actualSize, scores, drift: d, lost });
}

console.log('\n========== 竖版验证报告 ==========');
console.log(JSON.stringify(report, null, 2));
