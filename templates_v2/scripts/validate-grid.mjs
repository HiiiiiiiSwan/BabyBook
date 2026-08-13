// 验证脚本：AI 纯人像九宫格的对齐精度实测（Milestone 1 风险验证）
//
// 验证假设：喂「极简网格模板 + 宝宝照」，AI 能输出 3×3 纯人像照片墙，
//           且分隔线位置漂移足够小，后端可以按坐标裁剪 9 格贴入 H5 模板。
//
// 流程：调用豆包生成 → 检测 4 条分隔线实际位置（对比理论值 640/1280）
//       → 按检测结果内缩裁剪 9 格存预览 → 输出漂移报告和结论。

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
const INSET = 10;      // 裁剪内缩像素：去掉分隔线 + 吸收漂移
const LINE_RGB = { r: 0xA0, g: 0x8B, b: 0x76 }; // 锚定模板线色
const SCAN_RANGE = 40; // 在理论位置 ±40px 内找线

// 从后端 .env 读 DOUBAO_API_KEY（不复制明文到本沙盒）
function loadApiKey() {
  if (process.env.DOUBAO_API_KEY) return process.env.DOUBAO_API_KEY;
  const envPath = path.join(PROJECT, 'backend/babybook-backend/.env');
  const text = fs.readFileSync(envPath, 'utf8');
  const m = text.match(/^DOUBAO_API_KEY=(.+)$/m);
  if (!m) throw new Error('未在 backend/babybook-backend/.env 找到 DOUBAO_API_KEY');
  return m[1].trim().replace(/^["']|["']$/g, '');
}

// 纯人像九宫格 Prompt：去掉全部"保护模板文字"的负担，只留人物与网格要求
const PROMPT = `【任务】参考图2的宝宝照片，生成一张 3×3 九宫格宝宝写真照片墙。

图1是九宫格布局模板：3×3 网格，奶油色背景，暖棕色分隔线。
图2是宝宝照片。

【布局要求】（最重要）：
- 输出严格保持图1的 3×3 网格结构，9 个格子大小完全一致
- 4 条分隔线的位置、颜色、宽度必须与图1完全保持一致
- 每个格子是一张独立的宝宝写真照片，照片铺满整个格子（边缘紧贴分隔线）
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
    if (!res.ok) {
      throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 500)}`);
    }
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

// 在理论位置 ±SCAN_RANGE 内找与线色最接近且纵向/横向连续性最强的列/行
function detectLine(data, W, H, expected, isVertical) {
  const tol = 35;
  const step = 4; // 每 4px 采样一次，1920 长度采样 480 次
  let best = { pos: expected, score: 0 };
  for (let d = -SCAN_RANGE; d <= SCAN_RANGE; d++) {
    const p = expected + d;
    if (p < 0 || p >= (isVertical ? W : H)) continue;
    let hits = 0, total = 0;
    for (let q = 0; q < (isVertical ? H : W); q += step) {
      const i = isVertical ? (q * W + p) * 3 : (p * W + q) * 3;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (Math.abs(r - LINE_RGB.r) <= tol && Math.abs(g - LINE_RGB.g) <= tol && Math.abs(b - LINE_RGB.b) <= tol) hits++;
      total++;
    }
    const score = hits / total;
    if (score > best.score) best = { pos: p, score };
  }
  return best;
}

async function analyze(imagePath, runDir) {
  // 统一到 1920×1920 再分析（防止 API 返回尺寸偏差）
  const { data, info } = await sharp(imagePath)
    .resize(SIZE, SIZE, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const meta = await sharp(imagePath).metadata();
  const lines = {
    v1: detectLine(data, info.width, info.height, CELL, true),
    v2: detectLine(data, info.width, info.height, CELL * 2, true),
    h1: detectLine(data, info.width, info.height, CELL, false),
    h2: detectLine(data, info.width, info.height, CELL * 2, false),
  };

  // 裁剪 9 格：优先用检测到的线位，检测失败（score<0.5）回退理论值
  const xs = [0, lines.v1.score >= 0.5 ? lines.v1.pos : CELL,
              lines.v2.score >= 0.5 ? lines.v2.pos : CELL * 2, SIZE];
  const ys = [0, lines.h1.score >= 0.5 ? lines.h1.pos : CELL,
              lines.h2.score >= 0.5 ? lines.h2.pos : CELL * 2, SIZE];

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

// ---- 主流程：2 张示例宝宝照各生成 1 次 ----
const apiKey = loadApiKey();
const templatePath = path.join(ROOT, 'assets/anchor-grid-1920.png');
const runs = [
  { name: 'run1-baby1', baby: path.join(PROJECT, 'templates/babyimage.png') },
  { name: 'run2-baby2', baby: path.join(PROJECT, 'templates/babyimage2.png') },
];

const report = [];
for (const run of runs) {
  const runDir = path.join(ROOT, 'preview', run.name);
  fs.mkdirSync(runDir, { recursive: true });
  const outPath = path.join(runDir, 'full.png');

  console.log(`\n🚀 [${run.name}] 调用豆包生成纯人像九宫格...`);
  let seconds, analysis;
  try {
    seconds = await generateGrid(apiKey, templatePath, run.baby, outPath);
    console.log(`✅ 生成成功，耗时 ${seconds.toFixed(1)}s → ${outPath}`);
    analysis = await analyze(outPath, runDir);
  } catch (err) {
    console.error(`❌ [${run.name}] 失败: ${err.message}`);
    report.push({ run: run.name, error: err.message });
    continue;
  }

  const driftOf = (pos, expected) => pos - expected;
  const d = {
    v1: analysis.lines.v1.score >= 0.5 ? driftOf(analysis.lines.v1.pos, CELL) : null,
    v2: analysis.lines.v2.score >= 0.5 ? driftOf(analysis.lines.v2.pos, CELL * 2) : null,
    h1: analysis.lines.h1.score >= 0.5 ? driftOf(analysis.lines.h1.pos, CELL) : null,
    h2: analysis.lines.h2.score >= 0.5 ? driftOf(analysis.lines.h2.pos, CELL * 2) : null,
  };
  const scores = Object.fromEntries(Object.entries(analysis.lines).map(([k, v]) => [k, v.score.toFixed(2)]));
  const maxDrift = Math.max(...Object.values(d).filter((v) => v !== null).map(Math.abs), 0);
  const lostCount = Object.values(d).filter((v) => v === null).length;

  console.log(`📐 实际尺寸 ${analysis.actualSize}，线连续性得分 ${JSON.stringify(scores)}`);
  console.log(`📏 线漂移 v1:${d.v1 ?? '丢失'} v2:${d.v2 ?? '丢失'} h1:${d.h1 ?? '丢失'} h2:${d.h2 ?? '丢失'}（单位 px）`);
  report.push({ run: run.name, seconds: +seconds.toFixed(1), drift: d, scores, maxDrift, lostCount });
}

console.log('\n========== 验证报告 ==========');
console.log(JSON.stringify(report, null, 2));
console.log('\n判定标准：4 条线全部检出且最大漂移 ≤8px → 固定坐标+内缩裁剪可行；否则需"先检测格线再裁"');
