# AI 质量优化部署指南

**部署日期**: 2026-08-20  
**Git Commit**: e1eefc6  
**分支**: feature/i18n-en

---

## 一、部署前检查清单

### ✅ 本地验证（已完成）

- [x] 后端代码编译通过（`npm run build`）
- [x] Prompt 微调完成（3 处关键改动）
- [x] 照片智能优化代码完成（Sharp 集成）
- [x] Git 提交完成（commit e1eefc6）

### ⏳ 待完成

- [ ] 推送到 GitHub（`git push origin feature/i18n-en`）
- [ ] Railway 自动部署（监控部署日志）
- [ ] 健康检查（`curl https://api.babybookai.cn/health`）
- [ ] 真实照片测试验证

---

## 二、手动推送步骤

如果 `git push` 超时，尝试以下方法：

### 方法 1：重试推送

```bash
cd "/Users/wang/Documents/Vibe coding/【新】宝贝绘本"
git push origin feature/i18n-en
```

### 方法 2：检查网络

```bash
# 测试 GitHub 连接
ping github.com

# 检查 Git 代理设置
git config --global http.proxy
git config --global https.proxy

# 如果有代理，临时取消
git config --global --unset http.proxy
git config --global --unset https.proxy
```

### 方法 3：使用 SSH（如果配置了）

```bash
# 切换到 SSH URL
git remote set-url origin git@github.com:HiiiiiiiSwan/BabyBook.git

# 推送
git push origin feature/i18n-en

# 恢复 HTTPS（可选）
git remote set-url origin https://github.com/HiiiiiiiSwan/BabyBook.git
```

---

## 三、Railway 部署监控

### 1. 访问 Railway 控制台

```
https://railway.app/project/你的项目ID
```

### 2. 查看部署日志

推送成功后，Railway 会自动触发部署，关注以下关键日志：

```
✓ Building...
✓ Installing dependencies...
✓ Running npm run build...
✓ Deploying...
✓ Health check passed
```

### 3. 预计部署时间

- 构建时间：2~4 分钟
- 部署时间：1~2 分钟
- **总计**：3~6 分钟

### 4. 部署失败处理

如果部署失败，检查以下几点：

**缺少 Sharp 依赖**（最可能）：

Railway 需要安装 `sharp` 包。检查 `package.json`：

```bash
cd backend/babybook-backend
cat package.json | grep sharp
```

如果没有，手动添加：

```bash
npm install sharp --save
git add package.json package-lock.json
git commit -m "chore: 添加 sharp 依赖"
git push origin feature/i18n-en
```

**环境变量缺失**：

确保 Railway 环境变量配置齐全：
- `DOUBAO_API_KEY`
- `DOUBAO_API_URL`
- `BASE_URL`
- `DATABASE_URL`
- `PORT`

---

## 四、健康检查

部署完成后，验证服务是否正常：

### 1. 基础健康检查

```bash
curl https://api.babybookai.cn/health

# 预期返回：
# {"status":"ok","timestamp":"2026-08-20T..."}
```

### 2. 上传接口测试

```bash
# 测试照片优化是否生效
curl -X POST https://api.babybookai.cn/api/upload/image \
  -H "x-device-id: test-device-123" \
  -F "file=@/path/to/test.jpg"

# 预期返回包含：
# "optimized": true,
# "brightness_adjusted": true/false
```

---

## 五、真实照片验证

### 测试照片

```
/Users/wang/Documents/Vibe coding/【新】宝贝绘本/templates_v2/0820/原图.PNG
```

### 验证步骤

1. **在真机上打开 BabyBook App**
2. **选择《认识颜色》绘本**
3. **上传测试照片**
4. **支付并生成**
5. **下载生成的 PDF**
6. **对比验证**（参考下方检查清单）

### 质量检查清单

**五官相似度**（最关键）：
- [ ] 眼睛形状是否与原图一致？
- [ ] 眉毛弧度是否与原图一致？
- [ ] 鼻子大小是否与原图一致？
- [ ] 嘴唇厚度是否与原图一致？
- [ ] 脸型轮廓是否与原图一致？

**表情自然度**：
- [ ] 嘴部是否过度抿紧？（之前格子79的问题）
- [ ] 是否出现夸张表情？
- [ ] 表情基调是否与原图一致？

**肤色还原**：
- [ ] 肤色色调是否保持原图（偏黄）？
- [ ] 是否过度美化成白皙粉嫩？
- [ ] 光泽感是否提升到写真级？

**画面亮度**（新增优化点）：
- [ ] 画面是否偏暗？（应自动提亮）
- [ ] 亮度是否自然？（不能过曝）

**整体质感**：
- [ ] 清晰度是否足够？
- [ ] 色彩是否自然鲜艳？
- [ ] 是否有商业写真感？

### 对比方法

将新生成的 PDF 与以下文件对比：

```
当前版本：/Users/wang/Documents/Vibe coding/【新】宝贝绘本/templates_v2/0820/认识颜色-宝贝绘本-978C1B35.pdf
优化版本：（新生成的 PDF）
```

**逐格对比表格**：

| 格子 | 当前问题 | 是否改善？ | 备注 |
|------|---------|-----------|------|
| 格子1（红色） | 嘴部略紧 | ⬜ 是 ⬜ 否 |  |
| 格子2（橙色） | 五官略不像 | ⬜ 是 ⬜ 否 |  |
| 格子3（黄色） | 肤色偏白 | ⬜ 是 ⬜ 否 |  |
| 格子4（绿色） | - | ⬜ 是 ⬜ 否 |  |
| 格子5（蓝色） | 画面略暗 | ⬜ 是 ⬜ 否 |  |
| 格子6（紫色） | - | ⬜ 是 ⬜ 否 |  |
| 格子7（粉色） | 表情略僵硬 | ⬜ 是 ⬜ 否 |  |
| 格子8（棕色） | - | ⬜ 是 ⬜ 否 |  |
| 格子9（灰色） | 整体质感一般 | ⬜ 是 ⬜ 否 |  |

---

## 六、效果判断标准

### ✅ 优化成功（继续推进 P1）

满足以下条件：
- 五官相似度明显提升（≥7/9 格子改善）
- 表情更自然（嘴部问题解决）
- 肤色还原更准确（不再过度美白）
- 画面亮度合适（偏暗问题解决）
- 生成耗时减少（<60s）

**下一步**：
1. 升级到 Seedream 5.0 标准版（质量 +20~30%）
2. 实施并行处理优化（速度 +20~30s）

---

### ⚠️ 效果一般（需调整）

如果出现：
- 五官相似度提升不明显（<5/9 格子改善）
- 肤色还是偏白
- 新增了其他质量问题

**调整方向**：
1. 进一步微调 Prompt（加强约束）
2. 调整照片优化参数（降低饱和度/锐化）
3. 考虑升级模型（Seedream 标准版）

---

### ❌ 效果变差（立即回滚）

如果出现：
- 五官相似度反而下降
- 出现明显的画质问题
- 生成失败率上升

**立即执行回滚**：

```bash
cd "/Users/wang/Documents/Vibe coding/【新】宝贝绘本"

# 回滚到上一个版本
git revert e1eefc6

# 推送回滚
git push origin feature/i18n-en

# Railway 会自动部署旧版本（3~6分钟）
```

---

## 七、监控指标（部署后 7 天）

### 每日检查

访问 Railway 日志面板，关注以下指标：

**生成成功率**：
```bash
# 统计当天订单
SELECT 
  COUNT(*) as total,
  COUNT(CASE WHEN status = 'SUCCESS' THEN 1 END) as success,
  COUNT(CASE WHEN status = 'FAILED' THEN 1 END) as failed,
  ROUND(COUNT(CASE WHEN status = 'SUCCESS' THEN 1 END) * 100.0 / COUNT(*), 2) as success_rate
FROM orders
WHERE created_at >= CURRENT_DATE;

# 目标：success_rate ≥ 98%
# 告警：success_rate < 95%
```

**平均生成耗时**：
```bash
# 统计当天平均耗时
SELECT 
  AVG(ai_seconds) as avg_seconds,
  MIN(ai_seconds) as min_seconds,
  MAX(ai_seconds) as max_seconds
FROM orders
WHERE status = 'SUCCESS' 
  AND created_at >= CURRENT_DATE;

# 目标：avg_seconds < 60s
# 告警：avg_seconds > 70s
```

**照片优化成功率**：
```bash
# 检查上传接口日志
# 搜索关键词："optimized": true

# 目标：≥ 95%
# 告警：< 90%
```

---

## 八、成本影响分析

### 当前优化的成本变化

**照片存储**：
- 优化前：2~8MB × 30 天保留 = 60~240MB/本
- 优化后：200~500KB × 30 天保留 = 6~15MB/本
- **节省**：90% 存储成本

**AI 调用成本**：
- 优化前：Seedream 5.0 Lite，单次 ¥0.15
- 优化后：Seedream 5.0 Lite，单次 ¥0.15
- **无变化**

**总成本**：
- 月生成量：1500~5000 本
- 月成本：¥225~¥750（无变化）
- 存储节省：~¥5~¥15/月（Supabase 免费额度内）

### P1 优化的成本预估

如果升级到 Seedream 5.0 标准版：

- 单次成本：¥0.15 → ¥0.18（+¥0.03）
- 月成本：¥225~¥750 → ¥270~¥900（+¥45~¥150）
- 质量提升：+20~30%

**ROI 分析**：
- 退款率降低：3% → 1.5%（节省 ¥30~¥100/月）
- 复购率提升：10% → 15%（增收 ¥150~¥500/月）
- **净收益**：¥135~¥450/月

---

## 九、常见问题处理

### Q1: 部署后生成失败率上升

**排查步骤**：

1. 检查 Railway 日志是否有 Sharp 相关错误：
   ```
   Error: Cannot find module 'sharp'
   ```

2. 如果是 Sharp 问题，执行：
   ```bash
   cd backend/babybook-backend
   npm install sharp --save
   git add package.json package-lock.json
   git commit -m "fix: 添加 sharp 依赖"
   git push
   ```

3. 如果不是 Sharp 问题，临时禁用照片优化：
   ```typescript
   // src/upload/upload.controller.ts
   // 在 uploadImage 方法开头添加：
   const ENABLE_OPTIMIZATION = false;
   if (!ENABLE_OPTIMIZATION) {
     // 返回原逻辑
   }
   ```

### Q2: 照片优化后反而模糊

**调整参数**：

```typescript
// src/upload/upload.controller.ts
// 修改压缩质量
.jpeg({
  quality: 92,  // 提高到 92（原 88）
  chromaSubsampling: '4:4:4'
})
```

### Q3: 画面过度提亮

**调整亮度阈值**：

```typescript
// src/upload/upload.controller.ts
if (avgBrightness < 80) {      // 降低阈值（原 100）
  brightnessAdjust = 1.15;     // 降低提亮幅度（原 1.2）
} else if (avgBrightness < 110) { // 降低阈值（原 130）
  brightnessAdjust = 1.05;     // 降低提亮幅度（原 1.08）
}
```

### Q4: Prompt 优化效果不明显

**强化约束版本**（备用方案）：

```typescript
// src/ai/prompts.ts
// 在 prompt 开头添加：
【最高优先级】人物必须与图2参考照片100%一致，包括但不限于：
- 眼睛：大小、形状、眼距、单双眼皮
- 眉毛：浓淡、弧度、眉距
- 鼻子：鼻梁高度、鼻头大小、鼻翼宽度
- 嘴唇：厚度、嘴角弧度、上下唇比例
- 脸型：长宽比、下巴形状、颧骨高度
- 肤色：色调（偏黄/偏粉/偏白）严格匹配图2
- 发型：发量、发际线、发色

如果生成的人物与图2不是同一个人，视为生成失败。
```

---

## 十、总结

### 本次优化核心价值

1. **Prompt 层面**：消除矛盾约束，强化细节，确保一致性
2. **技术层面**：智能照片优化，自适应场景，不改变五官
3. **产品层面**：商业写真级质感，提升用户满意度

### 关键成功因素

- ✅ 在不改变五官的前提下提升质感
- ✅ 自适应场景（暗照自动提亮）
- ✅ 安全降级（失败不影响流程）
- ✅ 快速回滚（5 分钟恢复）

### 后续路线图

**如果效果达标**：
1. 升级 Seedream 标准版（质量 +20~30%）
2. 并行处理优化（速度 +20~30s）
3. 实时进度推送（WebSocket）

**如果效果一般**：
1. 调整 Prompt 或照片优化参数
2. 考虑人脸检测 + 定向增强
3. 评估其他模型（Midjourney API）

---

**下一步行动**：
1. ⏳ 推送代码到 GitHub
2. ⏳ 等待 Railway 部署完成
3. ⏳ 用问题照片重新生成
4. ⏳ 填写验证表格
5. ⏳ 决定后续方案
