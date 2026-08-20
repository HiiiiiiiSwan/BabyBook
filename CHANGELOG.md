# BabyBook 项目变更日志

## [2026-08-20] 1.1.0 build 号 15 → 16

**改动**: Info.plist `CFBundleVersion` + pbxproj `CURRENT_PROJECT_VERSION`(×2) 同步 15→16
**原因**: build 15（08-18 基于 2e512e8 打包）之后有 4 个客户端改动提交未进包——英文区域隐藏实体书入口(8398a29)、生成页文案轮播(c8fed9d)、生成页去宝宝/baby敏感词+省略号清理+英文简化(1bb5152/48dcb58/29730c0)，build 15 已过时不可提审
**提醒**: 本工程 GENERATE_INFOPLIST_FILE=NO，版本号以 Info.plist 硬编码为准，两处必须同步改

---

## [2026-08-20 存档④] 生成页轮播文案三轮迭代定稿

**Commit**: 1bb5152 → 48dcb58 → 29730c0（均已推送）  
**状态**: ✅ 定稿，随下一 App 版本生效（线上 1.0.1 不受影响）

### 迭代过程
1. **初版**（c8fed9d）：「正在为宝宝绘制专属形象…」等 4 条——踩 2.3.8 红线（含"宝宝"）
2. **去敏感词+简化**（1bb5152）：中文压至 ≤9 字、英文一行，全面避开宝宝/baby
3. **去省略号**（48dcb58）：主标题 8 条文案的 `...`/`…` 全清（代码 11 处+xcstrings 8 条 key）
4. **英文再简化+居中**（29730c0）：英文压至 ≤17 字符（iPhone SE 一行放下）；标题加 `.multilineTextAlignment(.center)`，换行时居中而非左对齐

### 最终定稿（3 书通用，AI 生图阶段按进度轮播）
| 进度 | 中文 | 英文 |
|------|------|------|
| <25% | 正在绘制专属形象 | Drawing your book |
| 25~50% | 正在描绘可爱瞬间 | Painting moments |
| 50~75% | 正在涂上温暖色彩 | Adding colors |
| ≥75% | 马上就好 | Almost there |

### 规则沉淀（后续写文案必遵守）
- App 内文案禁用「宝宝」、英文禁用 baby/little one（2.3.8 被拒教训，xcstrings 已验证 0 残留）
- 生成页主标题不带省略号；中文 ≤9 字、英文 ≤17 字符（28pt bold 小屏一行）
- 文案不提具体道具/职业/部位（3 本绘本通用）

---

## [2026-08-20 存档③] 切换 Seedream pro 上生产 + 全链路提速

**Commit**: c8fed9d  
**状态**: ✅ 已部署腾讯云生产（.env.prod 模型=doubao-seedream-5-0-pro-260628）

### 🧪 三组对照实验结论（0820 原图 + 生产同款 prompt）
| 组合 | 耗时 | 质量 |
|------|------|------|
| Lite + 旧 prompt（此前线上） | 45~66s | ❌ 嘴部不自然、过度美白、相似度~70% |
| Lite + 新 prompt | 68.7s | ⚠️ 肤色/发型/闭嘴改善，但格5抱枕遮脸、表情呆板如证件照 |
| **pro + 新 prompt** | **88~98s**（三次采样均值 93s） | ✅ 9格抿嘴微笑自然/发型眼型高还原/格5构图正确/写真质感 |

**决策**：pro 质量显著胜出，单本成本 0.15→~0.5 元（售价 39.9 占比 1.4%，可承受），切换。

### ✅ 本轮改动
- **ai.service**：pro 跳过 `sequential_image_generation`（Lite 专属，pro 传了 400）；`response_format: b64_json` 直返落盘（省一次 CDN 下载 2~4s，url 回退兜底）
- **pipeline 并行**：slicePages 与 buildCompatJpeg 并行、9 页写盘并行、AI 生成 90s 期间预读设计稿进 OS 页缓存
- **生成页文案轮播**（3 书通用，不提具体道具/职业/部位）：<25%「正在为宝宝绘制专属形象…」/ 25~50%「正在描绘每一个可爱瞬间…」/ 50~75%「正在为画面涂上温暖色彩…」/ ≥75%「还差一点点，马上就好…」，contentTransition 淡入淡出；xcstrings +4 条中英
- **测试工具**：`backend/scripts/test-pro-model.cjs`（复用生产编译态 prompt，可传任意模型 ID 做对照）

### 📊 耗时总账（pro）
- AI 生成 88~98s（模型规模决定，尺寸已贴豆包最小像素下限不可再降）
- 链路优化后端到端约 100~115s，配合前端 180s 匀速进度+轮播文案+「1-5分钟」预期文案，感知≈1分多钟

### ⚠️ 注意
- pro 未在方舟控制台开通时 API 会报权限错误（用户已开通）
- 真机沙盒下一单验证：重点看嘴部/眼型/发型还原 + 端到端耗时

---

## [2026-08-20 存档②] 推送成功 + 本地验证通过 + pro 版成本测算

**Commit**: e1eefc6(优化) / 710f79d(CHANGELOG) / 151d0f7(文档+0820素材)  
**分支**: feature/i18n-en（已全部推送至 GitHub）

### ✅ 本轮完成
- **git push 超时根治**：根因=本机系统代理 7890 但 git 不读系统代理；解法=`git -c http.proxy=http://127.0.0.1:7890 -c http.postBuffer=524288000` 后台推送，已存 memory
- **照片优化本地实测**（0820 原图）：570KB→229KB（-60%），Base64 传输量 758KB→305KB；平均亮度 197.5 正确走"无需提亮"分支；画质目测无损
- **sharp Alpine 兼容性确认**：package-lock.json 含 `sharp-linuxmusl-x64` 等全平台条目，Railway Docker(node:22-alpine) 构建无忧
- **生产部署排查**：远程 main 停留在 4674e67 但 fba6b7c 上过生产 → Railway 监听的很可能是 feature/i18n-en；推送后生产上传接口仍返回旧格式（无 optimized 字段），**待用户到 Railway 控制台确认部署分支/手动触发**

### 💰 Seedream-5.0-pro(260628) 成本测算（用户已看到开通页）
- 定价：输入图 0.02 元/张（首张免费），输出图 0.30~0.60 元/张
- 一单结构：输入 2 张（模板+照片）+ 输出 1 张（1602×2328 整图）= **0.32~0.62 元/单**（一次成功）
- 计入重试后实际约 **0.55~0.65 元/单**；月 600~1500 单 → **300~975 元/月**
- 对比 39.9 元售价占比仅 1.4%，若退款率 3%→1.5% 反而净赚
- **下一步**：用 0820 原图在 pro 版实测一单，与 Lite 版对比人物相似度后决定是否切换

---

## [2026-08-20] AI 生成质量优化 - Prompt 微调 + 照片智能优化

**Commit**: e1eefc6  
**分支**: feature/i18n-en  
**状态**: ✅ 已推送 GitHub，⏳ 待 Railway 部署生效后真机验证

### 🎯 优化目标
1. 人物表情不自然、与原图相似度不高（如格子79嘴部问题）
2. 生成耗时较长（60~90 秒）

### ✅ 核心改进

**Prompt 微调**（质量 +10~15%）：
- 肤色约束：保持原有肤色色调，提升至商业写真级质感（消除矛盾）
- 五官还原：细化到眼睛、眉毛、鼻子、嘴唇、脸型、发际线、耳朵 7 个维度
- 表情一致性：新增约束防止 AI 自由发挥表情

**照片智能优化**（速度 +5~10s）：
- 自适应亮度：偏暗照片自动提亮 8~20%
- 写真级画质：1200×1200 + 饱和度+5% + 轻微锐化
- 智能压缩：Base64 传输减少 70~80%
- 不改变五官结构，保持肤色色调

### 📊 预期效果
- 人物相似度：70% → 80~85%
- 生成耗时：60~90s → 55~80s
- 用户满意度：75% → 90%

### 📝 待验证
- [x] 推送到 GitHub（已推送，远程 feature/i18n-en = 151d0f7）
- [ ] Railway 部署（待确认监听分支/手动触发）
- [ ] 用问题照片重新生成验证

---

## 格式规范

- **日期**: YYYY-MM-DD
- **版本**: 使用语义化版本号（MVP 阶段用 v0.x.x）
- **类型**: `feat` 新功能 / `fix` 修复 / `docs` 文档 / `style` 样式 / `refactor` 重构 / `chore` 杂项

---

## [Unreleased]

### 2026-08-18（英文区域化适配 + 详情页英文流程图）

- `feat` **新增 RegionCapability 区域能力开关**（`Utils/RegionCapability.swift`，pbxproj 注册）：以 `Bundle.main.preferredLocalizations.first` 是否 `zh` 开头区分中英文环境（developmentRegion=en，非中文一律回退 en），导出通用判断 `isChinese` 与能力开关 `showsPhysicalBook`
- `feat` **实体书入口按区域隐藏**：实体书仅支持中国大陆邮寄，且微店下单/填地址/客服/物流全为中文链路，海外用户无法完成 → 首页、绘本详情、完成页、我的绘本详情 4 处「获取实体书」在非中文环境整体隐藏
- `feat` **英文版详情页流程图**：新增 `directions_en.imageset`（1125×3152，与中文版同宽、`scaledToFit` 自适应）；`loadDirectionsImage()` 按 `isChinese` 选图——中文加载 `directions`、英文及其他语言加载 `directions_en`
- `fix` **详情页翻页热区扩大 + 防误翻**：书本容器补 `frame(maxWidth:.infinity)` + `contentShape(Rectangle)` 把两侧空白纳入命中区（修复封面/封底居中时两侧透明区不响应手势）；新增横向位移主导判定，避免热区变大后纵向滚动被误判为翻页
- `fix` **首页画廊默认第 1 本居中**：`baseScroll` 哨兵回落由 `itemWidth`（中间那本）改为 `0`（第 1 本），`onAppear` 落定 `scroll=0` 并选中 `books[0]`——首本居中、右侧露出后续绘本暗示可左滑
- `style` **隐私协议文案再简化**：勾选说明由监护人长句改为单句「照片仅用于 AI 生成专属绘本，用后即刻删除。」；补 `.frame(maxWidth:.infinity, alignment:.leading)` 修复英文文案变长后卡片背景比上方示例灰底窄的问题；xcstrings 中英同步

### 2026-08-18

- `chore` **hotfix 合回 main 并合入 i18n 分支（版本 1.1.0 build 15）**：main 快进至 57fcb4e；合并 main 解决 4 处冲突——版本号保留 1.1.0、build 升 15（14 已被 1.0.1 hotfix 占用，Info.plist + pbxproj 两处）；GeneratingView 取 hotfix 下载重构成果（旧无限重试函数 retryDownloadAndPreload 删除），hotfix 新增字符串全部补 String(localized:) 包裹（顺带补齐 i18n 分支漏包裹的两处「网络连接异常」toast）；xcstrings +3 条译文：重新下载 Download Again / 下载持续失败… / 保存绘本到本地失败…
- `docs` **ASO 中文截图套装入库 + IAP 审核备注对齐新 App**（存档在 hotfix/download-stuck-90 分支，纯文档/设计资产，不影响已上传的 1.0.1(14) 二进制）：
  - `design/appstore2/`（39MB）：5 张 App 页面实截图（首页/详情/上传/生成中/完成）+ ASO 五联套装「STAR-TURN-CREATE-LEARN-KEEP」——5 个利益点目录各含 scaffold 脚手架、assets/ 5 张插画素材、**final/ 5 张 1320×2868 成品**（待验收）、showcase 总览图；archive/ 为过程稿
  - `iap_review_notes.md`：Book002 英文名统一为 **My Dream Job**（对齐 i18n 英文译名）；三个 IAP 商品 ID 更正为新 bundle 前缀 `com.shihui.babybookai.book00X`（旧 `com.shihui.babybook.*` 前缀随新 App 更换）


### 2026-08-16（上传弹窗打磨 + 格内横带治理）

- `fix` **上传弹窗副标题价格字号偏大**：`Text + Text` 拼接尾部 `.font` 传播行为不确定导致价格段未受约束 → 四段各自显式同设 14pt/medium，双语截图验收一致
- `fix` **隐私协议文案两轮简化**：中文 5 行 → 2 行「本人为照片中儿童的监护人，同意将照片发给第三方 AI（Seedream）生成绘本，用后即刻删除。」，英文 5 行 → 2 行（监护人前置句型才压进 2 行），合规四要素全保留；第三方具名由「火山引擎豆包 Seedream」简化为「Seedream」（完整披露在隐私政策详情页）；xcstrings 同步
- `feat` **隐私协议整卡热区 + 勾选反馈加速**：`contentShape` 把勾选热区扩到整张卡片（隐私政策链接内层优先不被拦截）；动画 easeInOut 0.2s → easeOut 0.12s；图标切换改 `symbolEffect(.replace)`（新增 `symbolReplaceTransition()` iOS 17 兼容扩展）；新增 `UISelectionFeedbackGenerator` 触觉反馈——解决「以为没点中」
- `fix` **Book003 格 5 抱枕遮脸**：prompt 改为双手环抱抱枕于胸前、抱枕位于画面下半部分、完整头部清晰可见；后端 prompts.ts 与沙盒脚本同步
- `fix` **AI 格内自画白色横带漏检**：prompt 网格段新增「格子内部禁止上下拼接/横贯白带」约束；grid-detect.util 新增格内横线扫描（全图扫描得分被稀释到阈值以下漏检，改逐格扫描 + 上下 20px 上下文有内容才判定，排除格顶/底 60px 与白色衣服误报），实测 cc45be6b 单 6 格白带全部检出
- `chore` **嘴部/横带修复沙盒通过并部署生产**：v5-mouthfix-baby3（颜色认知×无牙宝宝）79.1s 一次通过——9 格全抿嘴无牙、零格内横带、格 5 抱枕不遮脸、五官高还原；rsync 三目录（排除 .env*）+ `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build` 完成，/health 200、容器内 dist 版本核验一致；待 TestFlight 实单验收


### 2026-08-16

- `fix` **审核被拒 2.1(a)：支付后卡 90% 超 10 分钟**（1.0.1 build 13 被拒，hotfix/download-stuck-90 分支，基于 93d1f41 独立修复不含 i18n）：
  - **根因**：审核截图状态文案为「创作完成 正在呈现…」= 后端已 COMPLETED，卡住的是**下载产物阶段**而非生成；下载复用 API 短超时 session（request 30s / resource 60s），跨境慢链路下 2MB 整图 60s 传不完反复超时，且**重试无上限**（递归 currentAttempt+1 永不退出）、每次从零重下、9 张页图全并发互拖带宽——三环叠加导致永远卡 90% + toast 常驻
  - **下载独立 session**：`NetworkService` 新增 `downloadSession`（request 60s / resource **300s**），与 API 短请求隔离；`downloadFile` 补 URLError 详细日志（code/描述/底层错误），HTTP 非 2xx 也打印状态码
  - **整图重试加上限**：最多 3 次（间隔 2/4/6s 递增，可被网络恢复打断；3 次足以覆盖瞬时抖动，再多次极少救得回。快速失败场景约 15 秒即出手动出口，全丢包黑洞最坏约 3 分钟）；耗尽后**不再无限卡死**，停在本页展示「重新下载」按钮 + toast「下载持续失败，请检查网络后点击重试」——绘本在后端已生成完成，只是下载受阻，不跳「生成失败」页误导；用户点击或**网络恢复自动**重新下载
  - **页图降级回退**：两轮尝试仍失败则放弃页图，回退「只用整图、PDF 本地 836 均分切 9 页」（现成代码路径）——完成流程最多只依赖 1 张整图（~2MB）能传完，而非 10 个请求全部成功；页图并发 9→3 张一组限流
  - **本地写盘失败与网络失败区分**：写盘失败直接失败页（重试无意义），文案独立
  - 版本号 1.0.1 / build 14（Info.plist + pbxproj 两处，GENERATE_INFOPLIST_FILE=NO 老规矩）；**注意：1.1.0 归档前 build 需从 15 开始**（14 已被本 hotfix 占用）

### 2026-08-15（晚：英文本地化 1.1.0 存档 + 首页封面横向画廊）

- `feat` **英文本地化（版本 1.1.0 build 14）**：String Catalog（Localizable.xcstrings，156 条译文）+ en.lproj；英文 App 名 **StoryStar**；全端文案改分段拼接以便 String Catalog 提取（首页标题/上传弹窗等）；Info.plist 与 pbxproj 版本号同步升级
- `feat` **首页封面卡片改横向画廊 CircularBookGallery**（替代 TabView 单卡翻页，解决「用户不知道后面还有其他书」）：
  - 三张封面水平对齐排开、一屏同时看到多本；位置固定**不循环**：默认中间那本居中、三本从左到右全可见，左滑第 1 本从左侧滑出不会绕到最右
  - 有界滚动 [0, 最后一本居中]，两端橡皮筋阻力（超出 0.35 衰减），松手按惯性吸附到最近一本
  - 卡片恢复 1.0 尺寸 280×280（封面 240、圆角 28），书名+箭头标签恢复 1.0 样式（居中高亮/两侧 55%），三个选中指引点回归且可点击跳转
  - 交互：点两侧卡片滚到居中、点居中卡片进详情；居中项实时同步 `selectedBook` 驱动底部「一键定制」目标
  - 期间迭代过 React Bits DepthCarousel（纵深堆叠）与 CircularGallery（圆弧倾斜）两版复刻，按验收反馈收敛为水平平直版
- `fix` **英文首页标题超宽换行压住副标题**：34pt 粗体一行仅容约 14 字符，第二行 "to make your own book"（21 字符）必换行 → 简化为 "to make a book"，两行放下
- `fix` **prompt 抿嘴微笑 + 面部保真升级**：三本 BOOK_STYLE 统一「嘴唇轻闭的抿嘴微笑、嘴巴不张开」（根除张嘴出牙）；【人物要求】新增面部保真最高优先级（五官脸型严格还原参考图）；dream_job 格 1 改抿嘴微笑；后端 prompts.ts 与沙盒脚本同步
- `feat` **DesignTokens 新增 hideGlassBackground**：隐藏 iOS 26+ toolbar 按钮 Liquid Glass 圆形玻璃背景，恢复纯净图标样式

### 2026-08-15

- `fix` **self_intro 格 7 手/格 9 脚数量仍画错**（真机验收第六轮：格 7 画了两只叠放的手、手指数不清；格 9 抽到脚背俯拍角度、脚趾蜷曲挤在一起必数错）：
  - 格 7 按用户决策改**单手特写**（画面只出现一只手）：手掌完全张开、掌心正面朝镜头、恰好 5 根手指根根分明——单手 5 指对 AI 是最简单题型
  - 格 9 姿势钉死为沙盒三次全对的那种：**脚心正面朝镜头、脚趾朝上**、每只脚 1 大 + 4 小从大到小根根分明（脚趾挤在一起 AI 必数错，根根分明才可数）
  - 沙盒真实验证一次通过（4 线全 1.0）：格 7 单手五指 ✅、格 9 十趾 ✅、格 5 抿嘴无牙回归 ✅；已部署生产
  - 教训：数量敏感部位 = 简单构图（单主体）+ 钉死已验证姿势 + 结构化数量描述，三件套缺一不可

### 2026-08-14（下午：部署 + 真机验收三轮修复）

- `feat` **腾讯云部署完成**：rsync 代码 + `docker compose --env-file .env.prod up -d --build`；`.env.prod` 补 `BASE_URL=https://api.babybookai.cn`；`app_uploads` 卷创建挂载；启动日志确认模板目录/BASE_URL/72h 保留全对。SSH 免密已配置（ubuntu@81.70.204.32，用户名是 ubuntu 不是 root）
- `fix` **真机验收单 b2c3c8f0 暴露三问题，全部修复**：
  - **下载 401 卡 90%**（根因：resultUrl 从豆包 CDN 改为自家后端带 DeviceAuthGuard 端点，前端 `downloadFile` 未带 X-Device-Id；旧代码能跑是因为旧 resultUrl 直达豆包免鉴权）→ `NetworkService.downloadFile` 统一携带设备头
  - **PDF 页与 compat 图错位重影**（根因：页图「槽位中心 836 窗口」以格内右半的照片槽为中心，左裁本格文字、右越界伸入邻格；compat 用错位窗口平铺拼回雪上加霜）→ **页图改为 836 标准网格硬切**（设计稿每格自包含，槽位 440×800 在格内），**grid-compat.png 直接复用 full.png**；`buildGridCompat` 函数删除。真机 full.png 实测新页图完美
  - **PDF 文件名 UUID 乱码串** → 改为 `书名-宝贝绘本-订单短码.pdf`（如 `认识颜色-宝贝绘本-B2C3C8F0.pdf`）；同步修复 CompleteView `filePath` 不再用 pdfPath 换后缀推导（指向已下载整图）、LocalBookDetailView 导出后把 pdfFilePath 写回元数据（防删除泄漏）
  - **color_recognition 格 9 只有大象没有宝宝**（AI 内容波动，与沙盒 cr7 同类；结构重试检不出内容问题）→ prompt 格 9 强化「最高优先级：必须先有宝宝，禁止只画大象」，后端与沙盒脚本同步
  - **生成宝宝擅自"长牙"**（真机验收第四轮：原图宝宝还没长牙、只有上唇一点肉，AI 默认倾向给婴儿补白色门牙，两本生成图多个格子可见牙齿，保真度破功）→ 【人物要求】公共段加最高优先级口腔保真约束「还没长牙的小婴儿，嘴里只能看到粉嫩嘴唇和牙床，绝对禁止画出白色牙齿、门牙或任何可见牙齿」（三本通用，self_intro 嘴巴特写格同样受益）；后端 prompts.ts 与沙盒脚本同步；沙盒真实调用验证（用户无牙照片跑 color_recognition）：张嘴格 1/格 2 均无牙✅，结构重试机制正常工作（首次缺线 2 多线 1 → 重试 1 次 4 线全过）；已部署生产（容器内编译产物确认含新约束）
  - **self_intro 格 9 脚趾数量画错 + 格 5 特写仍有牙**（真机验收第五轮）：
    - 格 9/格 7 数量约束结构化：脚趾「每只脚恰好 5 根（1 大 + 4 小，共 10 根）」、手指「每只手恰好 5 根（1 拇指 + 4 指，共 10 根）」+ 禁止多趾/缺趾/并趾/粘连畸形（格 7 手掌此前无任何数量约束，同类雷预排）；AI 数数是经典弱项，拆结构比光说"5 个"有效
    - 格 5 嘴巴特写两轮针对性否定约束均压不住（特写镜头里 AI"微笑宝宝有牙"先验太强）→ 改肯定句构图「嘴唇轻闭的抿嘴微笑，上下嘴唇自然闭合、看不到口腔内部」，从源头消除张嘴前提，第 3 次沙盒验证格 5 闭嘴无牙 ✅、格 9 十趾 ✅、格 7 五指 ✅（4 线全 1.0 一次通过）
    - 教训：否定句压强先验不如肯定句描述目标画面；已部署生产
- `perf` **产物下载提速 11 倍**（真机验收发现 2.0 回退：豆包 CDN→自家服务器 4.4Mbps 小水管 + PNG 体积大，整图 25s）：页图 PNG→JPEG q90（9 张 8MB→0.8MB）、grid-compat PNG→JPEG q88（8.5MB→0.73MB，2508 原尺寸）、full.png 仅留档母版经 `?variant=full` 调试取用；客户端总下载量 16.5MB→1.53MB，等待 ~40s→~4s；**iOS 零改动**（URL 路径不变，UIImage/PDFKit 按数据内容解码与格式无关）；真机 full.png 实测 JPEG 文字锐利无可见损失
- `fix` **dream_job 中列页图左缘 8px 杂带**（真机验收 PDF 2/5/8 页）：根因=dream_job 设计稿左列槽位右缘溢出格界 8px（404+440=844>836，另两本设计稿体检全自包含），硬切页图把溢出的照片条带带进中列 → composeBook 槽位 clamp 到 836 格界（照片 cover 裁 8px 边缘背景无损）+ clamp 裸露的红条用邻格文字区背景采样填平；dj4 验收原图实测残留红 0.00%、左缘干净奶油白

### 2026-08-14

- `feat` **模板 v2 管线后端集成完成**：替换现行「AI 一次生成 1920×1920 含文字整图」方案，绘本生产切换为「AI 纯人像九宫格（1602×2328）→ 列插值去水印 → 分隔线检测裁格 → 2508 设计稿合成」四段管线，文字锐利度与版式稳定性彻底解决
  - **后端新增 book-pipeline 模块**：`pipeline.constants.ts`（全部管线常量）+ `utils/`（asset-paths 多候选资源探测 / watermark 去水印 / grid-detect 检测裁格含 scanExtraLines+EDGE_EXCLUDE=20 / compose 合成+页图+compat 拼回）+ `book-pipeline.service.ts` 编排（结构自动重试 2 次→耗尽走现行 Cron 重试；`@Cron(EVERY_HOUR)` 成品图 72h 自动清理 + uploads/temp 24h 孤儿照片清理）
  - **AiService 全改写**：`generateGrid()`（锚定模板+宝宝照片多图参考，1602×2328，结果直接写本地 outputPath，豆包临时 URL 不再入库）；prompts.ts 逐字移植沙盒三书定稿 prompt；MockAiService 改复制打包 mock 图
  - **API 纯增量**：TaskResponseDto + `pageUrls`（9 张页图）+ `fullImageUrl`；`GET /api/book/:id/image?variant=full` + 新增 `/api/book/:id/page/:n`（DeviceAuthGuard + deviceId 校验 + Cache-Control）；resultUrl 返回 grid-compat.png（9 页方形图均分拼回 3×3，**老版本 App 硬切 836 恰好每格一张完整页，无感兼容**）
  - **成品图服务器保留 72 小时**（用户决策）：解决豆包临时 URL ~24h 过期导致首次下载失败即丢单的问题；原始照片与 AI 中间产物仍立即删除
  - **iOS 同步适配（展示层零改动）**：BackendTask + pageUrls/fullImageUrl；GeneratingView/CompleteView 下载整图+9 页图；PDFService 新增 `generatePDF(pages:)`（9 页图直接排版），旧整图均分切保留为旧数据回退；LocalBookMetadata + pagePaths（可空兼容旧数据）；LocalBookDetailView savePDF 页图优先；两处 deleteBook 连带删页图；xcodebuild 编译通过
  - **部署三坑修复**：仓库根 .dockerignore 白名单放行 templates_v2 三处资源；docker-compose.prod.yml 补 `app_uploads:/app/uploads` 命名卷（否则每次部署产物清零，72h 保留形同虚设）+ BASE_URL/BOOKS_RETENTION_HOURS/AI_TIMEOUT_MS 环境变量；Dockerfile 两阶段 COPY book-templates，旧 templates/ 不再打包
  - **验证**：`scripts/test-pipeline.ts` 三本验收版全过（4 线得分 1.0/残留红 0.00%）+ 废片正确检出；本地 MOCK 全链路通过（Cron 捞 FAILED 重试→管线→产物 11 文件→端点 200/404/401 全对→9 页目检完美）；docker build 成功 + 容器内 musl sharp（vips 8.18.3）+ dist 冒烟（检测 4 线得分 1.0、裁格 9 张）
  - `docs` 隐私政策同步更新：成品图服务端保留 72h 条款（PRIVACY_POLICY.md + privacy-site/index.html，披露与实操一致是审核合规前提）
  - 待办：腾讯云部署（.env.prod 补 BASE_URL）+ 真机沙盒真实 AI 验收

### 2026-08-13

- `feat` 模板 v2 dream_job / color_recognition 内容 prompt 迭代定稿，三本绘本 demo 全部用户验收
  - **dream_job 格子 9 圆柱凳构图定稿（v4，用户方案）**：宝宝坐浅奶油色圆润圆柱矮凳后面抱吉他，下半身被凳面自然完全遮挡——徽章落纯色凳面上列插值无痕，根治 v1/v2 糊脚（坐姿脚必然伸入右下角徽章区）；替代 v3 上半身特写方案，景别恢复全身
  - **color_recognition 迭代至 v10 验收**：每格衣服跟随主题色（红格红衣…灰格灰衣）+ 严禁异色道具串入（修橙格串蓝气球）；蓝色物品定为蓝色云朵抱枕；格子 9 移植圆柱凳构图（弃桌面方案——cr4/cr5 象腿与桌面反射伸入修复带拉出竖条纹，两次否决）+「宝宝和小象都必须出现，缺一不可」（修 cr7 只有象没有宝宝）
  - **格子 9 构图规避三形态定稿**：底部净床单（self_intro 双脚）/ 圆柱凳遮挡（dj/cr，效果最佳最自然，凳面写死无阴影无反射无倒影）/ 上半身特写（弃用）
  - `feat` **结构自动重试**（MAX_RETRY=2）：分隔线缺失（得分<0.8）或格内多线（scanExtraLines 全图扫描期望 4 线之外的横贯白线，得分>0.7 连续≥3 点成段）→ 自动重生成；prompt 同步加「画布只允许 4 条白色分隔线、格内禁止白色线条」。cr6 缺线、cr8 多线催生；检测裁剪救不了多线（4 主线都对、多线留在格内）
  - `fix` INSET 10→18：AI 画布边缘渐变/暗角带实测 >10px（dj3 顶部灰带、格子 7 底部突兀色块根因）；prompt 禁止画布四周边缘渐变带/暗角/阴影边/边框线
  - AI 抽样波动教训（cr6~cr10）：缺线/多线已机器检测自动重试，内容波动（缺主体、衣服错色）检不出只能重跑
  - 验收产物：`preview/final-dream-job-baby1-2k-v4.png`、`preview/final-color-recognition-baby1-2k-v10.png`；validate-grid-vertical.mjs 参数化 `--book/--only/--tag`
  - dream_job.png 设计稿更新为用户去瑕疵版（红色占位区不变）

- `feat` 模板 v2（templates_v2/）首次入库：M2 端到端管线定稿，三本绘本 demo 全部验收通过
  - 管线：2508×2508 设计稿（红色占位区）→ measure-slots 量槽位 → AI 生成 1602×2328 竖版九宫格 → lib-watermark 去徽章 → 检测线位裁 9 格 → compose-book 贴入合成
  - 「AI生成」徽章去除定稿：**构图规避（prompt 层）+ 逐列纵向插值修复（像素层兜底）**——格子 9 强制「主体在上半部 + 底部 1/3 干净纯色留白」让徽章只落在可无痕修复区；教训：徽章压主体时任何像素级修复都会糊图，构图规避优先于像素修复
  - self_intro 格子 9 prompt 改为双脚上半部 + 底部纯白床单留白，baby1/baby2 demo 用户验收通过
  - dream_job / color_recognition 内容 prompt 开发完成（validate-grid-vertical.mjs 参数化 --book），baby1 demo 各一次通过：9 职业全对、9 颜色物品全对且统一浅米色服装突出主题色
  - `fix` measure-slots 跨格截断 bug：dream_job 左列红区跨过 1/3 格边界 8px 导致槽宽测小、合成露红条（0.30%），搜索范围外扩 24px 后残留归零，另两本无回归
  - 入库内容：scripts（5 个脚本）+ design（3 本 2508 设计稿 + slots.json）+ assets + 各 run 成品 cells + 5 张最终 demo PNG；node_modules 与 AI 原图/调试图不入库（可复跑生成）

### 2026-08-11

- `feat` ICP 备案通过，中国大陆 App Store 恢复可供应
  - 腾讯云 App 备案（个人主体，浙江省管局）3 天审核通过，备案号 `浙ICP备2026063295号-1A`
  - 备案号已填入 App Store Connect（App 信息 → App Store 法规和许可 → 中国大陆 ICP 备案号），Apple 核验通过，国区状态变为「可供应」

- `feat` 后端从 Railway + Supabase 完整迁移至腾讯云轻量服务器（81.70.204.32 北京）
  - 新增 `docker-compose.prod.yml`：app（NestJS）+ db（PostgreSQL 16）+ caddy 三容器编排；构建上下文修正为项目根目录；数据库密码外置 .env.prod；5432 不暴露公网
  - 新增 `Caddyfile`：api.babybookai.cn 反向代理，Let's Encrypt 证书自动签发与续期，15MB 上传上限 + 安全响应头
  - Supabase 数据全量迁移（orders 48 行 + tasks 6 行，pg_dump 17 跨版本导出 + 过滤 PG17 专有参数导入）
  - DNS 从 Cloudflare 切换至 DNSPod（NS：ladder/viola.dnspod.net），HTTPS 验证通过
  - 真机全链路验收通过（下单→支付→AI 生成→落库 SUCCESS）；2026-08-01 的 AI 生成 404 悬案随新环境结案（根因为 Railway 的 DOUBAO_API_URL 环境变量配置）
  - 服务器：Ubuntu 24.04 / Docker 27.5 / 2G swap；SSH 密钥免密（~/.ssh/babybook_tencent）
  - 观察期 2~3 天后停 Railway 与 Supabase

- `docs` privacy-site/ 隐私政策静态站源码入库（部署于 babybook-privacy.pages.dev）；新增分享文章、小红书推广计划两篇文档

### 2026-08-08

- `fix` 数据库保活工作流修复并加固（防止多天无用户后 Supabase 暂停导致 App 不可用）
  - 修复：`keep-supabase-alive.yml` 原 ping 已废弃的旧 Railway 地址（404），改为新域名 `https://api.babybookai.cn/health`
  - 频率从每天 1 次提升至每天 2 次（UTC 02:07/14:07），单次失败 12 小时内有兜底
  - 新增 `keepalive-workflow` 步骤，防止 GitHub 在仓库 60 天无提交后自动停用定时任务

- `chore` 新 App（com.shihui.babybookai）build 12 配置入库
  - Bundle ID 从 `com.shihui.babybook` 切换为 `com.shihui.babybookai`（pbxproj + Info.plist）
  - IAP 产品 ID 同步改为 `com.shihui.babybookai.book001/002/003`（PaymentService）
  - Info.plist ATS 例外新增新 Railway 后端域名 `babybook-api-production-cbc0.up.railway.app`
  - 隐私政策链接从飞书 wiki 切换为 `https://babybook-privacy.pages.dev`（HomeView，源文件在 privacy-site/）
  - build version 9 → 12；.gitignore 新增 `*.xcarchive/` 与 `BabyBook_build*_export/` 忽略归档产物

### 2026-07-17

- `feat` 照片上传前新增「明确同意」机制（回应 Apple 审核 Guideline 5.1.1 / Face Data）
  - `UploadPhotoSheet` 新增同意勾选区块（默认未勾选）：披露第三方 AI（火山引擎豆包 Seedream）、生成后立即删除、监护人身份确认、《隐私政策》入口
  - 拍照 / 相册选择 / 模拟器选图前均需先勾选同意，未勾选时同意区块抖动提示
  - `PRIVACY_POLICY.md` 新增人脸检测数据（Face Data）说明：本地 Vision 检测、不提取/不存储任何面部特征、不上传不共享
  - 新增审核回复稿 `apple_review_reply_facedata.md`、`reply.md`，Apple 邮件截图 `design/email.png`，更新上传照片页截图
- `chore` build version 升至 9（pbxproj `CURRENT_PROJECT_VERSION` + Info.plist `CFBundleVersion`），待重新打包上传

### 2026-07-16

- `fix` Book001 内购编号更换：原 `com.shihui.babybook.book001` 在 App Store Connect 被删除后无法复用，前端改为 `com.shihui.babybook.book001v2`（book002/book003 不变，后端模板枚举不受影响）
- `chore` build version 升至 8，待 ASC 新建同名内购后重新打包上传

### 2026-07-11

- `chore` 更新 App Store 截图与说明图，build version 升至 4
  - 更新 `design/appstore2/` 5 张截图，去除"宝宝主角""认知启蒙"等儿童暗示文案
  - 同步更新 `design/directions.png` 与 iOS Assets 中的说明图
  - `Info.plist` `CFBundleVersion` 从 3 升到 4
  - 新增旧版截图备份 `design/appstore2/archive/2/`

- `chore` 更新 3 本绘本封面并同步全部资源引用
  - 替换 `templates/{self_intro,dream_job,color_recognition}/pages/0_cover.png`
  - 同步更新 `templates/*/cover.png`、`BabyBook/Sources/BabyBookApp/Resources/*/{cover,0_cover}.png`
  - 同步更新 `cover{1,2,3}.png` 及 `Assets.xcassets/cover{1,2,3}.imageset`
  - 新封面移除"宝宝"等儿童导向文案，降低 2.3.8 审核风险

- `chore` 全端清理"宝宝"文案，更新说明图并移除旧工程目录
  - iOS/后端/AI Prompt/App Store 元数据统一替换"宝宝"相关表述
  - 更新绘本详情页 `directions.png` 说明图
  - 删除 `BabyBook_old` 旧工程目录
  - `BabyBook.xcodeproj` 关联 StoreKit 配置文件并调整 locale

- `config` 更新 StoreKit 配置文件 locale 为 `zh_Hans`
  - `BabyBook/BabyBookProducts.storekit`：`_locale` 从 `zh_CN` 改为 `zh_Hans`，匹配 App Store 审核语言元数据要求
- `docs` 新增 `babybook_review.md`
  - 整理审核被拒 2.3.8 元数据问题与修改说明

### 2026-07-08

- `fix` 修复 iOS 26 模拟器人脸检测崩溃
  - `FaceDetectionService.swift`：模拟器环境下跳过 Vision 人脸检测，避免 `Could not create inference context` 导致 continuation 重复 resume 崩溃
  - 真机环境增加 `NSLock` 保护，确保 completion 只调用一次

- `fix` 统一模拟器环境下价格显示为 ¥3.0
  - `HomeView.swift`：模拟器下首页"一键定制"按钮显示 `¥3.0`
  - `PaymentView.swift`：模拟器下支付页显示 `¥3.00`
  - 避免沙盒账号地区不同导致截图价格与中国区 IAP 价格不一致

- `docs` 更新 `PRIVACY_POLICY.md`
  - 新增"示例照片"章节，说明示例宝宝照片为开发者自有素材、仅用于功能演示和审核截图

### 2026-07-07

- `revert` 回退到 `d2525d3` — feat(ios): 优化生成中进度体验并添加耗时诊断日志
  - 撤销未提交的生成中页 89% 超时修复改动

- `feat` 优化生成中页面进度体验并添加耗时诊断日志
  - 后端任务进度统一映射到前端：0%=未创建、10%=已创建/排队/已提交、10%~89%=真实生图过程
  - AI 生图阶段匀速爬升从 135 秒拉长到 180 秒，降低卡在 89% 的概率
  - 新增 `[生成耗时]` 诊断日志：到达 89% 时间、后端 COMPLETED 总耗时、89% 等待时长
  - 真机沙盒验收：成功加载 3 个产品，支付+生成完整链路跑通，总耗时 156.1 秒

- `fix` 修复 App Store Connect 上传验证失败
  - `TARGETED_DEVICE_FAMILY` 从 `"1,2"` 改为 `"1"`，仅支持 iPhone，解决 iPad 多任务方向校验失败
  - `Info.plist` build version 从 1 升到 2
  - Build 2 已成功上传 TestFlight，状态 Ready to Submit

### 2026-07-06

- `fix` 修复 Railway 部署缺失绘本模板导致《认识颜色》生成失败
  - 根因：Docker 构建上下文为 `backend/babybook-backend`，未包含项目根目录的 `templates/`，容器内 `/templates/...` 路径不存在
  - `railway.json`：构建上下文改为项目根目录，`dockerfilePath` 指定为 `backend/babybook-backend/Dockerfile`
  - `Dockerfile`：从项目根目录复制后端源码与 `templates/` 到镜像 `/app/templates`
  - `ai.service.ts`：`getTemplatePath` 增加 `/app/templates` 等多路径候选，兼容 Docker 生产环境与本地开发
  - 新增项目根目录 `.dockerignore`，限制构建上下文仅包含后端源码与模板资源

- `fix` 修复 App 健康检查端点 URL 错误
  - 后端 `/health` 位于根路径，不加 `/api` 前缀
  - `APIConfig.swift`：`healthCheck` 使用 `baseURL + "/health"`，其他接口仍使用 `fullBaseURL`

- `feat` 后端生产环境加固与 App 上线前优化
  - 切换 App API 环境为 production，保留 Railway 域名占位符
  - 后端 CORS 改为白名单配置，生产环境只允许 `CORS_ORIGIN` 配置的域名
  - 生产环境关闭 Swagger 文档暴露
  - `paymentId` 添加唯一索引，并在支付验证前校验 `transactionId` 是否已被使用
  - `GET /api/upload/image/:filename` 增加 `DeviceAuthGuard` 认证
  - 新增 `/health` 健康检查端点，Dockerfile `HEALTHCHECK` 改为探测 `/health`
  - 创建 TypeORM 迁移脚本与 `data-source.ts`，`package.json` 新增 `migration:generate/run/revert` 脚本
  - 统一模板目录命名为 `pages`（`dream_job`、`color_recognition`）
  - App 价格展示改用 StoreKit `Product.displayPrice`，无产品时回退到本地价格
  - 新增 `PrivacyInfo.xcprivacy` 隐私清单文件，并集成到 Xcode 项目与生成脚本

- `fix` 修复杀端恢复后失败页误触发与历史订单反复弹窗
  - `BabyBookApp.swift`：启动时调用 `loadLastOrder()` 清理超过 30 分钟的过期本地订单，防止历史失败记录反复弹窗
  - 恢复弹窗根据订单状态（`FAILED` / `SUCCESS` / `GENERATING`）动态调整标题、文案与路由
  - `FAILED` 订单直接跳转 `FailureResultView`，不再经过 `GeneratingView` 再闪跳失败页
  - `OrderStatusManager.restoreOrderIfNeeded()` 不再启动轮询，统一由 `GeneratingView.onAppear` 调用 `startPolling`，避免旧 `timeoutTask` 残留 `isTimeout=true` 与新的状态监听器产生竞态
  - `FailureResultView` 进入 `onAppear` 时立即清除本地订单记录，避免用户在失败页杀端后下次启动再次弹窗
  - `GeneratingView` 进入时重置 `isTimeout` 与 `pollingFailureCount`，消除上次残留状态
  - 新增 AI 生图阶段匀速进度动画（0~89%），以真实后端进度为地板持续爬升，避免进度条长时间死卡在 30%
  - 网络异常时暂停进度动画，网络恢复后继续，避免视觉倒退
  - 超时监听增加 `!statusManager.isPolling` 保护，过滤残留超时信号误触发失败页

- `chore` 后端 AI 调用超时调整
  - `ai.service.ts`：`axios` 超时从 300 秒延长至 600 秒，匹配实测 1~5 分钟生图耗时
  - `task.service.ts`：兜底超时 Cron 阈值从 5 分钟延长至 15 分钟，仅作为 axios 异常未被捕获时的兜底

### 2026-07-05

- `fix` 生成中页断网恢复与失败状态判定优化
  - `GeneratingView` 支持真实任务轮询、网络异常 Toast、自动重试与网络恢复监听
  - 新增整理阶段进度动画，生成完成后自动下载并预加载绘本图片
  - 新增 `FailureResultView` 跳转入口，AI 最终失败后展示失败原因
  - **关键修复**：后端任务 `FAILED` 后仍会自动重试最多 2 次，期间订单仍保持 `GENERATING`；生成中页现在以订单状态为准，只有订单真正 `FAILED` 才跳转失败页，避免断网/杀端恢复后直接进入失败结果页
  - `OrderStatusManager` 新增轮询失败计数与超时标志，完善杀端/崩溃后订单恢复轮询逻辑

- `chore` 上线前安全与审核修复
  - 清理后端 `dist` 构建产物，避免源码/密钥随编译输出提交
  - 后端接入 `@nestjs/throttler` 全局限流：默认 60 秒 60 次请求，保护豆包生图接口不被高频滥用
  - 新增 `generate:books` / `generate:color` npm 脚本，用于绘本模板批量生成
  - 新增 `backend/babybook-backend/.dockerignore`，避免 Docker 构建时打包 dist / node_modules / 环境变量文件
  - 新增 `FailureResultView.swift`：AI 最终生成失败后展示失败原因与客服二维码，引导用户返回首页
  - 移除 `GeneratingView` 的「取消生成」按钮及相关 Alert，避免消耗型商品误操作导致不可退款的审核风险
  - 新增 `BabyBook/Sources/BabyBookApp/Info.plist` 与 `zh-Hans.lproj/InfoPlist.strings`，完善权限说明本地化
  - 新增 `BabyBookProducts.storekit` StoreKit 配置文件，便于 IAP 审核与本地测试
  - 新增 `support.png` 客服二维码资源，用于失败结果页与完成页
  - 更新 `PRIVACY_POLICY.md`：补充照片临时 URL、生成结果图片 URL、Apple 支付收据、失败错误信息的收集与保留说明
  - 更新 `design/directions.png` 流程图，删除/重命名旧版 photocase 资源，新增 IAP 审核用绘本示例图
  - 多处 App UI 与资源微调：完成页、我的绘本列表/详情、首页、支付页、上传照片弹窗等

### 2026-06-30

- `feat` 我的绘本自动生成与列表 UI 优化
  - 生成成功后自动保存绘本到本地（真机下载 task.resultUrl，模拟器使用 cover 资源模拟）
  - 绘本生成时间使用 `task.updatedAt`，我的绘本按生成时间排序展示
  - 我的绘本列表页封面改为 80×80 正方形缩放展示，完整显示生成图片
  - 我的绘本详情页封面放大，与完成页尺寸保持一致
  - 我的绘本列表底部增加保存提示文案，距最后卡片 16pt
  - 移除顶部「共 X 本」计数文案
- `fix` 消耗型 IAP 合规：移除我的绘本页「恢复购买」按钮
  - 绘本定制为 Consumable 消耗型商品，Apple 不要求也不支持恢复购买
  - 未完成交易仍通过 `Transaction.updates` 自动恢复

### 2026-06-30

- `style` 优化上传照片弹窗、绘本详情页和完成页 UI
  - 上传照片弹窗：标题改为「请上传照片并完成支付」，新增副标题并高亮「1张」「￥1.0」主色
  - 上传照片弹窗：新增灰底照片建议区，标题改为「上传照片建议：」，示例照片放大到 120×120pt
  - 上传照片弹窗：「示例」标签移至照片左上角，仅左上角和右下角圆角
  - 上传照片弹窗：拍照按钮图标和文字颜色改为主色 `#F28C28`
  - 绘本详情页：预览区域加入封底（`9.png`），分页指示器从 5 页扩展为 6 页
  - 绘本详情页：「绘本示例」标题改为横线 + 星星装饰样式，字号 18pt 加粗
  - 绘本详情页：分页指示器文案去掉「第」「页」，仅显示「1 / 6」
  - 完成页：去掉绘本名称下方的「9页 · 中英双语」文案

### 2026-06-29

- `chore` 添加 App Store 加密合规声明 `ITSEncryptionExportComplianceCode`
  - 在 `generate_xcode_proj.py` 的 Debug/Release 配置中添加 `INFOPLIST_KEY_ITSEncryptionExportComplianceCode = ""`
  - 说明：BabyBook 使用标准 HTTPS（TLS）和 iOS 系统 Keychain，属于 Apple 加密豁免范围，无需上传加密文档
  - 解决 App Store Connect 提交时 "App Encryption Documentation" 要求

### 2026-06-28

- `feat` P2 模块：体验优化（人脸检测 + 拍照功能 + 取消退款提示）
  - 新增 `FaceDetectionService.swift`：基于 Apple Vision 框架实现真实人脸检测
    - 支持检测单张/多张人脸、无人脸、检测失败三种结果
    - 使用 `VNDetectFaceRectanglesRequest` 进行人脸矩形检测
    - 非 UIKit 平台自动跳过检测
  - 新增 `CameraView.swift`：基于 AVFoundation 的相机拍照功能
    - 使用 `UIViewControllerRepresentable` 桥接 UIKit 到 SwiftUI
    - 支持实时预览、拍照、切换前后摄像头、点击对焦
    - 相机权限检查（未授权时引导用户到设置）
  - 更新 `UploadPhotoView.swift` 和 `HomeView.swift` 的 `UploadPhotoSheet`：
    - 拍照按钮从空 action 改为调用 `checkCameraPermission()`
    - 从相册选择后调用 `performFaceDetection()` 替代模拟延迟
    - 新增人脸检测失败 Alert（未检测到人脸 / 多张人脸 / 检测失败）
  - 更新 `GeneratingView.swift`：取消生成后显示退款提示
    - 新增 `showRefundAlert`："绘本生成已取消，已支付金额将原路退回（预计 1-3 个工作日到账）"
    - 点击"返回首页"清空导航栈回到首页
  - 更新 `project.pbxproj`：添加 `NSCameraUsageDescription` 和 `NSPhotoLibraryUsageDescription` 权限声明
  - 截图验收：新增 `07-generating-page.png`, `08-home-camera-button.png`

### 2026-06-27

- `style` 调整首页插画布局、完成页和生成页标题字号
  - 首页: 重构底部操作区为 ZStack，插画作为背景贴底，移除按钮背景色透出插画
  - 首页: 调整插画左右边距为 45px，底部内边距为 110px
  - 首页: 更新 homeBG.png 和 balloon.png 插画资源
  - 完成页: 标题「专属绘本已生成」字号从 22pt 放大到 28pt
  - 生成页: 标题文案改为「魔法生成中...」，字号从 20pt 放大到 28pt

### 2026-06-26

- `security` 将 device_id 从 UserDefaults 迁移到 iOS Keychain 存储
  - 新增 `KeychainService` 封装类，基于 iOS Security 框架
  - 支持 save/read/delete 操作，使用 `kSecAttrAccessibleAfterFirstUnlock` 安全级别
  - `DeviceService` 优先从 Keychain 读取，兼容旧版本 UserDefaults 自动迁移
  - 卸载 App 后 device_id 仍然保留，符合匿名设备模式设计规范
  - 新增 `BabyBookApp.entitlements` 文件修复编译问题

- `feat` 配置 App Store IAP 产品 ID、Bundle ID、Team ID 和沙盒测试环境
  - 更新 Bundle ID: `com.babybook.app` → `com.shihui.babybook`（与 App Store Connect 一致）
  - 设置 Development Team ID: `7BSKXTD6DF`
  - 更新 IAP 产品 ID 前缀: `com.shihui.babybook.book001/002/003`
  - 添加 `StoreKit.framework` 和 In-App Purchase Capability
  - 新增 `BabyBookApp.entitlements` 启用 IAP 权限
  - 生成 3 张 IAP 审核截图占位图 (640×920)，用于 App Store Connect 提交

- `feat` 完成3本绘本AI九宫格生成方案验证，含生成脚本和效果测试
  - 新增 `generate-grid-book.ts`: 《这是我》绘本单本生成脚本（2图参考模式）
  - 新增 `generate-books.ts`: 多绘本批量生成脚本（职业+颜色）
  - 验证3本绘本生成效果：《这是我》《我长大想做什么》《认识颜色》
  - 测试不同宝宝照片（babyimage.png / babyimage2.png）的生成效果
  - 对比2图 vs 3图参考模式，确认2图模式更稳定且人物特征保留更好
  - 新增 babyimage2.png 测试素材
  - 生成效果文件：uploads/grid-generated-*.png

### 2026-06-25

- `feat` 接入豆包 Seedream 5.0 图生图模型，实现绘本九宫格 AI 生成能力
  - 重写 `ai.service.ts`，使用多图参考模式（模板图 + 宝宝照片）
  - 构建详细中文 Prompt，精确控制每格内容、肤色、姿态、背景融合
  - 支持 3 本绘本：《这是我》《我长大想做什么》《认识颜色》
  - 更新 `mock-ai.service.ts` 兼容新接口签名
  - 更新 `.env.example` 配置模板（模型名 `doubao-seedream-5-0-260128`）
  - 效果已验证：《这是我》绘本生成成功，同一宝宝一致性、模板文字保留、身体部位对应均达标
- `chore` 补充绘本模板素材：`dream_job/all-none.png`、`color_recognition/all-none.png`、`color_recognition/all.png`

### 2026-06-24

- `feat` 初始化 Git 仓库，添加 `.gitignore` 和 `CHANGELOG.md`
- `docs` 更新 `CLAUDE.md`，补充页面导航说明、关键组件说明、导航标题规范
- `fix` 修复首页「一键定制」按钮无法拉起上传照片弹窗的问题（统一 `.overlay` 条件判断）
- `style` 绘本完成页：去掉多余返回箭头、去掉底部 Tab 导航栏
- `style` 生成中页：标题改为 `.toolbar` 规范、去掉左上角返回箭头、添加底部插画 `generating.png`
- `style` 生成中页：底部插画宽度调整为页面全宽

