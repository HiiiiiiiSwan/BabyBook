/**
 * Seedream-5.0-pro 模型对比测试脚本
 *
 * 目的：与生产 Lite 版（doubao-seedream-5-0-260128）同 prompt、同输入，
 *       唯一变量是模型，对比人物相似度/表情自然度是否提升。
 *
 * 用法：node scripts/test-pro-model.cjs [模型ID]
 *   默认模型：doubao-seedream-5-0-pro-260628
 *   也可传 lite 版模型 ID 做对照组：node scripts/test-pro-model.cjs doubao-seedream-5-0-260128
 *
 * 输出：templates_v2/0820/pro-test-<模型短名>.png
 */
require('dotenv').config();
const axios = require('axios');
const fs = require('fs');
const path = require('path');

// 复用生产编译产物中的 prompt（保证与线上一致）
const { buildGridPrompt } = require('../dist/src/ai/prompts.js');

const API_URL = process.env.DOUBAO_API_URL || 'https://ark.cn-beijing.volces.com/api/v3/images/generations';
const API_KEY = process.env.DOUBAO_API_KEY;
const MODEL = process.argv[2] || 'doubao-seedream-5-0-pro-260628';

const PROJECT_ROOT = path.resolve(__dirname, '../../..');
const TEMPLATE_PATH = path.join(PROJECT_ROOT, 'templates_v2/assets/anchor-grid-v-white12.png');
const BABY_PHOTO_PATH = path.join(PROJECT_ROOT, 'templates_v2/0820/原图.PNG');
const modelShort = MODEL.includes('pro') ? 'pro' : 'lite';
const OUTPUT_PATH = path.join(PROJECT_ROOT, `templates_v2/0820/grid-test-${modelShort}.png`);

if (!API_KEY) {
  console.error('❌ 未配置 DOUBAO_API_KEY（检查 backend/babybook-backend/.env）');
  process.exit(1);
}

async function main() {
  console.log('🧪 Seedream 模型对比测试');
  console.log(`   模型: ${MODEL}`);
  console.log(`   模板: ${path.basename(TEMPLATE_PATH)}`);
  console.log(`   照片: ${path.basename(BABY_PHOTO_PATH)}`);
  console.log(`   绘本: color_recognition（认识颜色，生产同款 prompt）`);

  for (const p of [TEMPLATE_PATH, BABY_PHOTO_PATH]) {
    if (!fs.existsSync(p)) {
      console.error(`❌ 文件不存在: ${p}`);
      process.exit(1);
    }
  }

  const templateBase64 = fs.readFileSync(TEMPLATE_PATH).toString('base64');
  const babyBase64 = fs.readFileSync(BABY_PHOTO_PATH).toString('base64');
  const prompt = buildGridPrompt('color_recognition');
  console.log(`   Prompt 长度: ${prompt.length} 字符`);

  const requestBody = {
    model: MODEL,
    prompt,
    response_format: 'b64_json', // 验证 pro 是否支持直返（生产将同步采用，省一次下载）
    size: '1602x2328', // 与生产一致
    stream: false,
    watermark: true,
    image: [
      `data:image/png;base64,${templateBase64}`,
      `data:image/png;base64,${babyBase64}`,
    ],
  };
  // pro 版不支持 sequential_image_generation（Lite 版专属参数），仅 Lite 传
  if (!MODEL.includes('pro')) {
    requestBody.sequential_image_generation = 'disabled';
  }

  console.log('🚀 调用豆包 API（超时 300s）...');
  const startTime = Date.now();
  try {
    const response = await axios.post(API_URL, requestBody, {
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
      timeout: 300000,
    });
    const seconds = ((Date.now() - startTime) / 1000).toFixed(1);

    if (response.data.error) {
      console.error(`❌ API 返回错误: ${response.data.error.message} (code: ${response.data.error.code})`);
      process.exit(1);
    }

    const first = response.data.data?.[0];
    if (first?.b64_json) {
      console.log(`✅ 生成成功，耗时 ${seconds}s（b64_json 直返，省一次 CDN 下载）`);
      fs.writeFileSync(OUTPUT_PATH, Buffer.from(first.b64_json, 'base64'));
    } else {
      const resultUrl = first?.url || first?.image_url || first?.images?.[0];
      if (!resultUrl) {
        console.error('❌ 响应无图片数据:', JSON.stringify(response.data).substring(0, 500));
        process.exit(1);
      }
      console.log(`✅ 生成成功，耗时 ${seconds}s（回退 url 下载模式），下载中...`);
      const imageResponse = await axios.get(resultUrl, { responseType: 'arraybuffer', timeout: 60000 });
      fs.writeFileSync(OUTPUT_PATH, imageResponse.data);
    }
    const sizeMB = (fs.statSync(OUTPUT_PATH).size / 1024 / 1024).toFixed(2);
    console.log(`💾 已保存: ${OUTPUT_PATH} (${sizeMB} MB)`);
    console.log(`📊 对比方式: 与 templates_v2/0820/PNG.JPG（Lite 版产出）逐格目检`);
  } catch (error) {
    const seconds = ((Date.now() - startTime) / 1000).toFixed(1);
    console.error(`❌ 调用失败（${seconds}s）: ${error.message}`);
    if (error.response) {
      console.error(`   HTTP ${error.response.status}:`, JSON.stringify(error.response.data).substring(0, 500));
      if (error.response.status === 404 || /not.?found|未开通|no.permission/i.test(JSON.stringify(error.response.data))) {
        console.error('   💡 大概率是 pro 模型未在火山方舟控制台开通——请先在控制台点「开通」Doubao-Seedream-5.0-pro');
      }
    }
    process.exit(1);
  }
}

main();
