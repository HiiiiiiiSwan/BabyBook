// 验证脚本第二轮：线保留率强化实验（prompt v2「线压照片」× 两种锚定线型）
//
// 第一轮结论：网格结构稳定，但"照片铺满格子"的 prompt 会让 AI 把分隔线盖掉（1/2 丢线）。
// 第二轮假设：
//   1. prompt 明确要求「分隔线覆盖在照片之上」→ 线保留率提升
//   2. 白色粗线（经典照片墙图案）可能比棕色细线更容易被保留
//
// 用法：node scripts/validate-grid-v2.mjs
// 输出：preview/v2-<variant>-<baby>/ 下的 full.png + cells/，末尾打印汇总报告。

import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PROJECT = path.resolve(ROOT, '..');

const API_URL = process.env.DOUBAO_API_URL || 'https://ark.cn-beijing.volces.com/api/v3/images/generations';
const MODEL = process.env.DOUBAO_MODEL || 'doubao-seedream-5-0-260128';
const SIZE = 1920;
const CELL = SIZE / 3; // 640
const INSET = 10;      // 裁剪内缩：去线 + 吸收漂移
const SCAN_RANGE = 40;

// 本轮 4 次实验：2 种锚定线型 × 2 张宝宝照
const VARIANTS = [
  {
    tag: 'brown6',
    anchor: 'anchor-grid-brown6.png',
    lineRGB: { r: 0xA0, g: 0x8B, b: 0x76 },
    tol: 35,
    minScore: 0.5,   // 棕色线在照片中误检率低，阈值可低
  },
  {
    tag: 'white12',
    anchor: 'anchor-grid-white12.png',
    lineRGB: { r: 0xFF, g: 0xFF, b: 0xFF },
    tol: 22,
    minScore: 0.85,  // 白色易与衣物/背景误检，要求更高连续性
  },
];
const BABIES = [
  { tag: 'baby1', path: path.join(PROJECT, 'templates/babyimage.png') },
  { tag: 'baby2', path: path.join(PROJECT, 'templates/babyimage2.png') },
];

function loadApiKey() {
  if (process.env.DOUBAO_API_KEY) return process.env.DOUBAO_API_KEY;
  const envPath = path.join(PROJECT, 'backend/babybook-backend/.env');
  const text = fs.readFileSync(envPath, 'utf8');
  const m = text.match(/^DOUBAO_API_KEY=(.+)$/m);
  if (!m) throw new Error('未在 backend/babybook-backend/.env 找到 DOUBAO_API_KEY');
  return m[1].trim().replace(/^["']|["']$/g, '');
}

// prompt v2：核心改动 = 分隔线必须覆盖在照片之上、完整连续可见
const PROMPT = `【任务】参考图2的宝宝照片，生成一张 3×3 九宫格宝宝写真照片墙。

图1是九宫格布局模板：3×3 网格，奶油色背景，清晰的分隔线。
图2是宝宝照片。

【布局要求】（最重要，优先级最高）：
- 输出严格保持图1的 3×3 网格结构，9 个格子大小完全一致
- 4 条分隔线必须【覆盖在照片之上】，完整、连续、清晰可见
- 照片不得遮挡、覆盖、打断任何一段分隔线
- 分隔线的位置、颜色、宽度与图1完全保持一致
- 每个格子是一张独立的宝宝写真照片，照片铺满格子（但分隔线压在最上层）
- 格子内禁止出现任何文字、编号、图标、水印框

【9 个格子的内容】（从上到下、从左到右）：
- 格子1（左上）：宝宝头部特写，面向镜头，展示完整的头部、耳朵、脖子、肩膀
- 格子2（中上）：宝宝眼睛特写，展示完整的眼睛、眉毛、部分脸部
- 格子3（右上）：宝宝耳朵特写，展示完整的耳朵和周围区域
- 格子4（左中）：宝宝鼻子特写，展示完整的鼻子和周围区域
- 格子5（正中）：宝宝嘴巴特写，微笑表情，展示完整的嘴巴和周围区域
- 格子6（右中）：宝宝脖子特写，展示完整的脖子和周围区域
- 格子7（左下）：宝宝手部特写，展示完整的手掌、手指
- 格子8（中下）：宝宝肚子特写，穿着露肚装或衣服撩起，展示圆润可爱的肚子和肚脐
- 格子9（右下）：宝宝脚部特写，展示完整的脚掌、脚趾，脚趾数量必须是5个

【人物要求】（9 个格子必须是同一个宝宝）：
- 真实摄影风格，柔和自然光，商业儿童摄影质感
- 人物肤色：白皙偏粉，带有婴儿健康红润感（即使参考图偏黄也要调整为白皙粉嫩）
- 高清8k，真实皮肤纹理，表情自然可爱、天真的微笑
- 每个格子内照片背景为柔和的摄影棚背景（浅暖色调），铺满整个格子，不留白边

【禁止】：
- 禁止任何文字、数字、图标出现在画面中
- 禁止照片遮挡分隔线
- 禁止改变分隔线的位置、颜色、宽度
- 禁止格子之间互相溢出、错位
- 禁止每个格子生成不同的宝宝
- 禁止卡通或插画风格`;

async function generateGrid(apiKey, templatePath, babyPath, outPath) {
  const templateB64 = fs.readFileSync(templatePath).toString('base64');
  const babyB64 = fs.readFileSync(babyPath).toString('base64');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 300_000);
  const start = Date.now();

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: MODEL,
        prompt: PROMPT,
        size: '1920x1920',
        watermark: true,
        sequential_image_generation: 'disabled',
        response_format: 'url',
        stream: false,
        image: [
          `data:image/png;base64,${templateB64}`,
          `data:image/png;base64,${babyB64}`,
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 500)}`);
    const json = await res.json();
    const url = json?.data?.[0]?.url;
    if (!url) throw new Error('响应无图片 URL');
    const imgRes = await fetch(url);
    fs.writeFileSync(outPath, Buffer.from(await imgRes.arrayBuffer()));
    return (Date.now() - start) / 1000;
  } finally {
    clearTimeout(timer);
  }
}

function detectLine(data, W, H, expected, isVertical, lineRGB, tol) {
  const step = 4;
  let best = { pos: expected, score: 0 };
  for (let d = -SCAN_RANGE; d <= SCAN_RANGE; d++) {
    const p = expected + d;
    if (p < 0 || p >= (isVertical ? W : H)) continue;
    let hits = 0, total = 0;
    for (let q = 0; q < (isVertical ? H : W); q += step) {
      const i = isVertical ? (q * W + p) * 3 : (p * W + q) * 3;
      if (Math.abs(data[i] - lineRGB.r) <= tol &&
          Math.abs(data[i + 1] - lineRGB.g) <= tol &&
          Math.abs(data[i + 2] - lineRGB.b) <= tol) hits++;
      total++;
    }
    const score = hits / total;
    if (score > best.score) best = { pos: p, score };
  }
  return best;
}

async function analyze(imagePath, runDir, variant) {
  const { data, info } = await sharp(imagePath)
    .resize(SIZE, SIZE, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const meta = await sharp(imagePath).metadata();

  const { lineRGB, tol, minScore } = variant;
  const lines = {
    v1: detectLine(data, info.width, info.height, CELL, true, lineRGB, tol),
    v2: detectLine(data, info.width, info.height, CELL * 2, true, lineRGB, tol),
    h1: detectLine(data, info.width, info.height, CELL, false, lineRGB, tol),
    h2: detectLine(data, info.width, info.height, CELL * 2, false, lineRGB, tol),
  };

  const xs = [0, lines.v1.score >= minScore ? lines.v1.pos : CELL,
              lines.v2.score >= minScore ? lines.v2.pos : CELL * 2, SIZE];
  const ys = [0, lines.h1.score >= minScore ? lines.h1.pos : CELL,
              lines.h2.score >= minScore ? lines.h2.pos : CELL * 2, SIZE];

  fs.mkdirSync(path.join(runDir, 'cells'), { recursive: true });
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      await sharp(imagePath)
        .resize(SIZE, SIZE, { fit: 'fill' })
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
  return { actualSize: `${meta.width}×${meta.height}`, lines };
}

const apiKey = loadApiKey();
const report = [];

for (const variant of VARIANTS) {
  for (const baby of BABIES) {
    const tag = `v2-${variant.tag}-${baby.tag}`;
    const runDir = path.join(ROOT, 'preview', tag);
    fs.mkdirSync(runDir, { recursive: true });
    const outPath = path.join(runDir, 'full.png');

    console.log(`\n🚀 [${tag}] 生成中...`);
    let seconds, analysis;
    try {
      seconds = await generateGrid(apiKey, path.join(ROOT, 'assets', variant.anchor), baby.path, outPath);
      console.log(`✅ 成功，${seconds.toFixed(1)}s`);
      analysis = await analyze(outPath, runDir, variant);
    } catch (err) {
      console.error(`❌ [${tag}] 失败: ${err.message}`);
      report.push({ run: tag, error: err.message });
      continue;
    }

    const driftOf = (l, expected) => (l.score >= variant.minScore ? l.pos - expected : null);
    const d = {
      v1: driftOf(analysis.lines.v1, CELL),
      v2: driftOf(analysis.lines.v2, CELL * 2),
      h1: driftOf(analysis.lines.h1, CELL),
      h2: driftOf(analysis.lines.h2, CELL * 2),
    };
    const scores = Object.fromEntries(Object.entries(analysis.lines).map(([k, v]) => [k, +v.score.toFixed(2)]));
    const detected = Object.values(d).filter((v) => v !== null);
    const maxDrift = detected.length ? Math.max(...detected.map(Math.abs)) : null;

    console.log(`📐 线得分 ${JSON.stringify(scores)}，漂移 ${JSON.stringify(d)}`);
    report.push({ run: tag, seconds: +seconds.toFixed(1), scores, drift: d, maxDrift, lost: 4 - detected.length });
  }
}

console.log('\n========== 第二轮验证报告 ==========');
console.log(JSON.stringify(report, null, 2));
console.log('\n判定：线保留率 4/4 且 maxDrift ≤8px 的变体胜出；若仍丢线但格子规整 → 固定坐标+内缩裁剪为主策略');
