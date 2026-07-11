<title>项目复盘：宝贝绘本（BabyBook）</title>

<callout emoji="🎯"><p><b>复盘本质：把一次从 0 到 1 的 AI Native 产品实践，沉淀为可复用的方法论。</b></p><p>面向 1～3 岁宝宝家庭，用户上传 1 张照片，AI 生成一本专属启蒙绘本。</p></callout>

<hr/>

<h1>一、项目概览</h1>

<h2>为什么会做这个项目</h2>
<ul>
<li><b>情感价值强</b>：家长对“纪念感”内容极度敏感，宝宝为主角的绘本天然具备收藏与分享价值。</li>
<li><b>AI 能力匹配</b>：图生图多图参考已能完成“把宝宝脸放进固定场景”，无需复杂角色训练。</li>
<li><b>商业模式清晰</b>：数字绘本 + 实体书引导，适合 Apple IAP 消耗型商品。</li>
<li><b>范围可控</b>：3 本绘本、1 个平台、1 条核心流程，可快速跑通端到端。</li>
</ul>

<h2>产品定位</h2>
<table>
<colgroup><col/><col/></colgroup>
<tbody>
<tr><td vertical-align="top"><p><b>目标用户</b></p></td><td vertical-align="top"><p>1～3 岁儿童家庭，尤其是妈妈群体</p></td></tr>
<tr><td vertical-align="top"><p><b>核心体验</b></p></td><td vertical-align="top"><p>上传 1 张宝宝照片 → 选择绘本 → 支付 → AI 后台生成 → 下载 PDF</p></td></tr>
<tr><td vertical-align="top"><p><b>情感主张</b></p></td><td vertical-align="top"><p>不是 AI 工具，而是一本“值得收藏十年的宝宝成长纪念绘本”</p></td></tr>
<tr><td vertical-align="top"><p><b>品牌气质</b></p></td><td vertical-align="top"><p>温暖、治愈、童趣、收藏感</p></td></tr>
</tbody>
</table>

<h2>MVP 范围</h2>
<ul>
<li><b>平台</b>：仅 iOS（SwiftUI）</li>
<li><b>绘本</b>：3 本《这是我》《我长大想做什么》《认识颜色》</li>
<li><b>生成方式</b>：单张九宫格图，一次 API 调用产出 9 页</li>
<li><b>用户体系</b>：无登录，匿名 device_id 存 Keychain</li>
<li><b>支付</b>：Apple IAP Consumable</li>
<li><b>后端</b>：NestJS + PostgreSQL（Supabase Free）</li>
<li><b>AI 模型</b>：豆包 Seedream 5.0 Lite</li>
<li><b>存储</b>：PDF/绘本图不上云端，照片生成后即删</li>
</ul>

<h2>最终成果</h2>
<ul>
<li>完成 iOS App 8 个页面：首页、绘本详情、上传照片、支付、支付成功、生成中、绘本完成、我的绘本。</li>
<li>后端完成订单、支付验证、任务轮询、AI 生成、PDF 导出。</li>
<li>实现 3 本绘本九宫格 AI 生成流水线。</li>
<li>接入 Apple IAP，支持真实支付验证与沙盒测试。</li>
<li>提交 App Store 审核，Build 3 已上传。</li>
<li>定义完整 Design System 与 Vibe Coding 规则。</li>
</ul>

<h2>项目周期</h2>
<table>
<colgroup><col/><col/></colgroup>
<tbody>
<tr><td vertical-align="top"><p><b>2026-06-24</b></p></td><td vertical-align="top"><p>Git 初始化、项目文档</p></td></tr>
<tr><td vertical-align="top"><p><b>2026-06-25 ~ 06-26</b></p></td><td vertical-align="top"><p>AI 生成方案验证</p></td></tr>
<tr><td vertical-align="top"><p><b>2026-06-26 ~ 06-30</b></p></td><td vertical-align="top"><p>IAP 与权限配置</p></td></tr>
<tr><td vertical-align="top"><p><b>2026-07-05</b></p></td><td vertical-align="top"><p>体验与安全加固</p></td></tr>
<tr><td vertical-align="top"><p><b>2026-07-06 ~ 07-08</b></p></td><td vertical-align="top"><p>真机/沙盒/部署验收</p></td></tr>
<tr><td vertical-align="top"><p><b>2026-07-08</b></p></td><td vertical-align="top"><p>提交 App Store 审核</p></td></tr>
</tbody>
</table>

<hr/>

<h1>二、完整项目过程</h1>

<h2>1. 市场调研</h2>
<p><b>核心发现</b>：家长愿意为“长得像宝宝”的 AI 内容付费，但现有产品多为工具感很强的“AI 相机”，缺乏收藏级绘本体验。</p>
<p><b>踩坑</b>：前期偏重 C 端热度，忽略了 IAP 审核和沙盒测试复杂度。</p>
<p><b>优化点</b>：把“支付合规 + 审核风险”作为并行调研项。</p>

<h2>2. 产品定位</h2>
<p>一句话定位：上传 1 张宝宝照片，1 分钟内生成专属绘本。</p>
<p><b>踩坑</b>：生成耗时预期偏乐观，实测常到 2～3 分钟。</p>
<p><b>优化点</b>：用“预计 1～3 分钟”管理预期，避免过度承诺。</p>

<h2>3. 用户分析</h2>
<p>核心画像：25～35 岁妈妈，iPhone 用户，对晒娃有需求，更看重安全与隐私。</p>
<p>对应策略：无登录、照片生成后即删、PDF 仅本地保存。</p>

<h2>4. MVP 定义</h2>
<p>仅保留“选择 → 上传 → 支付 → 生成 → 下载”主链路。</p>
<p>砍掉：云存储、用户账号、分享社区、多语言。</p>

<h2>5. 功能规划</h2>
<p>8 个页面 + 订单状态机：UNPAID → PAID → GENERATING → SUCCESS / FAILED / REFUND。</p>
<p><b>踩坑</b>：共用组件 `UploadPhotoSheet` 在两处触发条件不一致，导致弹窗无法显示。</p>
<p><b>解决</b>：统一 `.overlay` 条件，不加额外解包判断。</p>

<h2>6. 技术方案</h2>
<p>App：SwiftUI + StoreKit2 + PDFKit + PhotosPicker。</p>
<p>后端：Node.js + NestJS + TypeORM + PostgreSQL。</p>
<p>部署：Railway，MVP 不使用对象存储。</p>
<p><b>踩坑</b>：Docker 构建上下文未包含项目根目录的 templates/。</p>
<p><b>解决</b>：调整 railway.json 构建上下文与 Dockerfile。</p>

<h2>7. AI 模型选择</h2>
<p>选择豆包 Seedream 5.0 Lite，原因：亚洲儿童面部还原好、支持多图参考、调用稳定、成本可控。</p>
<p><b>踩坑</b>：原计划压缩到 1024×1024，但豆包有最小像素限制不可用。</p>
<p><b>解决</b>：改 1920×1920，前端超时阈值同步延至 10 分钟。</p>

<h2>8. Prompt 设计</h2>
<p>构建“任务 + 布局 + 人物 + 保留元素 + 背景 + 禁止”六段式 Prompt。</p>
<p><b>踩坑</b>：早期未明确“人物背景透明”，导致生成图有白色/灰色边框。</p>
<p><b>解决</b>：在 Prompt 中单独列出“背景要求”章节。</p>

<h2>9. Template 体系</h2>
<p>每个绘本提供空白九宫格模板 + 参考效果图。</p>
<p>新增绘本只需：加模板文件 + 改 Prompt 配置 + 加 PDF 模板。</p>

<h2>10. UI Design System</h2>
<p>定义品牌关键词、色彩、字体、圆角、阴影、间距、按钮、插画风格。</p>
<p>成功标准：像一本值得收藏十年的宝宝成长纪念绘本。</p>

<h2>11. AI 工作流</h2>
<p>后端封装豆包调用，输入模板图 + 宝宝照片，输出九宫格 PNG → PDF。</p>
<p>任务状态持久化，支持轮询与杀端恢复。</p>

<h2>12. 前端开发</h2>
<p>8 页面 SwiftUI，人脸检测、拍照、相册选择、生成进度动画。</p>
<p><b>关键修复</b>：模拟器跳过 Vision 人脸检测、isTimeout 单例竞态修复、StoreKit 交易号撞库修复。</p>

<h2>13. 后端开发</h2>
<p>订单、支付验证、任务调度、AI 调用、状态查询。</p>
<p>支付验证成功后服务端自动创建生成任务。</p>

<h2>14. 支付方案</h2>
<p>Apple IAP Consumable，支付成功后服务端闭环交付。</p>
<p><b>关键决策</b>：移除“恢复购买”和“取消生成”按钮，避免审核风险。</p>

<h2>15. App Store 审核准备</h2>
<p>隐私政策、隐私清单、加密声明、权限说明、StoreKit 配置、审核截图。</p>
<p><b>踩坑</b>：TARGETED_DEVICE_FAMILY 含 iPad 导致方向校验失败。</p>
<p><b>解决</b>：改为仅支持 iPhone。</p>

<h2>16. 上线准备</h2>
<p>定义 30 天成功指标：支付转化率 ≥ 5%、生成成功率 ≥ 95%、退款率 ≤ 3%。</p>
<p>加入客服二维码、版本端点、照片压缩。</p>

<hr/>

<h1>三、设计流程总结</h1>

<h2>设计流程图</h2>
<p>需求分析 → 竞品分析 → 用户旅程 → 核心体验设计 → AI 能力设计 → Template 设计 → Prompt Design → Design System → 视觉设计 → 交互细节 → 开发协同 → 测试优化 → 上线</p>

<h2>关键设计原则</h2>
<table>
<colgroup><col/><col/></colgroup>
<thead>
<tr><th vertical-align="top"><p>阶段</p></th><th vertical-align="top"><p>核心思考</p></th></tr>
</thead>
<tbody>
<tr><td vertical-align="top"><p><b>需求分析</b></p></td><td vertical-align="top"><p>提炼纪念感、专属感、安全感三个关键词</p></td></tr>
<tr><td vertical-align="top"><p><b>竞品分析</b></p></td><td vertical-align="top"><p>避开工具型和教育型，做礼物型/收藏型产品</p></td></tr>
<tr><td vertical-align="top"><p><b>用户旅程</b></p></td><td vertical-align="top"><p>把等待生成和成品展示作为情绪高峰重点设计</p></td></tr>
<tr><td vertical-align="top"><p><b>核心体验</b></p></td><td vertical-align="top"><p>一页一操作、无登录、本地保存、失败有人管</p></td></tr>
<tr><td vertical-align="top"><p><b>AI 能力设计</b></p></td><td vertical-align="top"><p>AI 是后台生产线，用户看不到生成按钮</p></td></tr>
<tr><td vertical-align="top"><p><b>Template 设计</b></p></td><td vertical-align="top"><p>把可变部分抽成配置，不变部分做成引擎</p></td></tr>
<tr><td vertical-align="top"><p><b>Prompt Design</b></p></td><td vertical-align="top"><p>任务清晰、约束穷尽、负面明确</p></td></tr>
<tr><td vertical-align="top"><p><b>Design System</b></p></td><td vertical-align="top"><p>Token 化，同时服务设计师和 AI 编码</p></td></tr>
<tr><td vertical-align="top"><p><b>交互细节</b></p></td><td vertical-align="top"><p>点击缩放、匀速进度、网络中断不倒退</p></td></tr>
<tr><td vertical-align="top"><p><b>开发协同</b></p></td><td vertical-align="top"><p>文档即 Prompt，CHANGELOG 驱动</p></td></tr>
<tr><td vertical-align="top"><p><b>测试优化</b></p></td><td vertical-align="top"><p>真机支付、杀端恢复、网络中断恢复</p></td></tr>
<tr><td vertical-align="top"><p><b>上线</b></p></td><td vertical-align="top"><p>预期管理、失败兜底、数据合规、性能基线</p></td></tr>
</tbody>
</table>

<hr/>

<h1>四、项目亮点</h1>

<h2>1. AI Native 产品设计</h2>
<p>不是给产品加 AI，而是让 AI 成为生产方式。用户购买的是绘本，不是 AI 调用次数。</p>
<p><b>可复用方法</b>：做 AI 产品时先回答“如果去掉 AI，产品还成立吗？”</p>

<h2>2. Vibe Coding 工作方式</h2>
<p>用 spec.md 和 style.md 作为系统提示词，AI 在约束内高效执行。</p>
<p><b>可复用方法</b>：人写清楚约束，AI 执行；约束越清晰，输出越稳定。</p>

<h2>3. 九宫格成本控制</h2>
<p>单本绘本只调用一次生图模型，产出 9 页内容，成本降至理论最低。</p>
<p><b>可复用方法</b>：MVP 成本控制核心 = 减少 API 调用次数 + 减少外部依赖。</p>

<h2>4. Template Engine</h2>
<p>新增绘本只需加模板文件 + 改 Prompt 配置 + 加 PDF 模板，无需改代码。</p>
<p><b>可复用方法</b>：把 AI 的可变部分抽成配置，不变部分做成引擎。</p>

<h2>5. 图片一致性方案</h2>
<p>多图参考 + 固定布局 + 强制描述 + 细节约束（肤色、光线、脚趾数量）。</p>
<p><b>可复用方法</b>：一致性靠输入结构 + Prompt 约束 + 模板固定共同保证。</p>

<h2>6. IAP 服务端闭环</h2>
<p>支付成功后服务端自动创建生成任务，用户杀端/崩溃/断网都不影响交付。</p>
<p><b>可复用方法</b>：不要把“支付成功”和“服务交付”放在同一个客户端调用里。</p>

<h2>7. 等待体验情感化</h2>
<p>生成页用温暖插画 + 旋转进度 + 文案“正在为宝宝制作专属绘本”。</p>
<p><b>可复用方法</b>：AI 产品的等待时间要情感化，让用户感知“有人在为 Ta 做事”。</p>

<h2>8. 生成成功率工程化</h2>
<p>自动重试 2 次、API 超时 600 秒、兜底 Cron 15 分钟、诊断日志定位 89% 卡住问题。</p>
<p><b>可复用方法</b>：成功率 = 重试 + 超时 + 兜底 + 日志。</p>

<hr/>

<h1>五、各维度经验总结</h1>

<table>
<colgroup><col/><col/><col/><col/></colgroup>
<thead>
<tr><th vertical-align="top"><p>维度</p></th><th vertical-align="top"><p>做得好的地方</p></th><th vertical-align="top"><p>踩过的坑</p></th><th vertical-align="top"><p>下次怎么做</p></th></tr>
</thead>
<tbody>
<tr>
<td vertical-align="top"><p><b>产品</b></p></td>
<td vertical-align="top"><p>无登录降低流失；服务端自动创建任务；数据最小化</p></td>
<td vertical-align="top"><p>生成时间预期偏乐观；消耗型商品恢复购买/取消按钮带来审核风险</p></td>
<td vertical-align="top"><p>用实测 P95 耗时写预期；第 3 天真机沙盒测试；审核合规作为需求</p></td>
</tr>
<tr>
<td vertical-align="top"><p><b>设计</b></p></td>
<td vertical-align="top"><p>品牌关键词清晰；Design System Token 化；绘本感区隔工具/教育/游戏</p></td>
<td vertical-align="top"><p>早期页面信息密度偏高；生成页进度曾长时间卡住</p></td>
<td vertical-align="top"><p>设计初期做 5 秒情绪板测试；按 P95 设计动画节奏</p></td>
</tr>
<tr>
<td vertical-align="top"><p><b>AI</b></p></td>
<td vertical-align="top"><p>九宫格单调用成本最低；Prompt 结构清晰可复用；多图参考提升一致性</p></td>
<td vertical-align="top"><p>豆包最小尺寸限制；人物背景透明/边缘融合/脚趾数量需反复约束；AI 耗时波动大</p></td>
<td vertical-align="top"><p>方案阶段测模型基线；准备 diverse 宝宝照片测试；Prompt 拆成变量+约束</p></td>
</tr>
<tr>
<td vertical-align="top"><p><b>研发</b></p></td>
<td vertical-align="top"><p>前后端职责清晰；设备 ID 存 Keychain；限流/健康检查/迁移脚本到位</p></td>
<td vertical-align="top"><p>本地 StoreKit 致交易号恒 0；Docker 遗漏模板；模拟器 Vision 崩溃；isTimeout 竞态</p></td>
<td vertical-align="top"><p>第 1 周搭通 CI/CD+真机部署；异常恢复与主流程同步开发；关键页面重置单例状态</p></td>
</tr>
<tr>
<td vertical-align="top"><p><b>项目管理</b></p></td>
<td vertical-align="top"><p>范围极度收敛；每天写 CHANGELOG；用 memory 记录关键 bug</p></td>
<td vertical-align="top"><p>真机测试和部署偏晚；性能/审核问题在 Polish 阶段才暴露</p></td>
<td vertical-align="top"><p>第 1 周跑通端到端；AI 耗时/IAP/审核风险前置；每周可演示里程碑</p></td>
</tr>
<tr>
<td vertical-align="top"><p><b>个人成长</b></p></td>
<td vertical-align="top"><p>首次完整驾驭 AI Native 0→1；Design System + Prompt Engineering 结合；快速定位复杂 bug</p></td>
<td vertical-align="top"><p>iOS 原生 edge case 经验不足；DevOps 细节耗时超预期；用户研究投入不够</p></td>
<td vertical-align="top"><p>补 iOS 原生与 IAP 知识；搭一键部署；找 3～5 位目标用户做可用性测试</p></td>
</tr>
</tbody>
</table>

<hr/>

<h1>六、可复用的设计方法论</h1>

<h2>方法论 1：AI 产品从 0 到 1 的设计流程</h2>
<ol>
<li>问题发现：找有情感价值、AI 能解决的痛点。</li>
<li>可行性验证：用最小脚本验证 AI 能否稳定产出目标结果。</li>
<li>商业模式：确定用户为什么付费、怎么付费。</li>
<li>MVP 范围：砍掉一切非核心，只留价值交付链路。</li>
<li>体验设计：把 AI 输出包装成用户可理解、可拥有的产品。</li>
<li>工程化：模板 / Prompt / 状态机 / 兜底机制。</li>
<li>合规准备：隐私、支付、审核。</li>
<li>上线观测：定义成功指标，快速迭代。</li>
</ol>

<h2>方法论 2：AI 产品体验设计框架</h2>
<table>
<colgroup><col/><col/><col/></colgroup>
<thead>
<tr><th vertical-align="top"><p>杠杆</p></th><th vertical-align="top"><p>问题</p></th><th vertical-align="top"><p>BabyBook 做法</p></th></tr>
</thead>
<tbody>
<tr><td vertical-align="top"><p><b>预期管理</b></p></td><td vertical-align="top"><p>用户不知道要等多久</p></td><td vertical-align="top"><p>生成页文案 + 进度动画</p></td></tr>
<tr><td vertical-align="top"><p><b>透明度</b></p></td><td vertical-align="top"><p>用户不知道发生了什么</p></td><td vertical-align="top"><p>状态轮询 + 网络异常提示</p></td></tr>
<tr><td vertical-align="top"><p><b>掌控感</b></p></td><td vertical-align="top"><p>用户担心数据安全</p></td><td vertical-align="top"><p>照片删除说明、本地 PDF 保存</p></td></tr>
<tr><td vertical-align="top"><p><b>失败兜底</b></p></td><td vertical-align="top"><p>出错了怎么办</p></td><td vertical-align="top"><p>失败页 + 客服二维码</p></td></tr>
<tr><td vertical-align="top"><p><b>情感回报</b></p></td><td vertical-align="top"><p>等待是否值得</p></td><td vertical-align="top"><p>成功动画 + 成品封面展示</p></td></tr>
</tbody>
</table>

<h2>方法论 3：AI Native 产品设计 Checklist</h2>
<ul>
<li>去掉 AI 后，产品核心价值是否还存在？（必须不存在）</li>
<li>用户为“结果”付费，还是为“AI 能力”付费？（必须为结果）</li>
<li>AI 输出是否直接成为用户资产？（PDF/图片/文档）</li>
<li>失败路径是否有人管？（重试 + 客服）</li>
<li>数据隐私是否有明确边界？（最小化 + 删除）</li>
<li>等待时间是否有情感化设计？</li>
<li>成本模型是否可持续？（API 调用次数、存储、带宽）</li>
</ul>

<h2>方法论 4：AI Prompt Design Checklist</h2>
<ul>
<li>任务一句话说清。</li>
<li>输入/输出格式定义明确。</li>
<li>布局/结构逐条描述。</li>
<li>人物/主体特征穷尽约束。</li>
<li>必须保留的元素清单。</li>
<li>禁止出现的事项清单。</li>
<li>异常/边界情况说明。</li>
<li>用 10 组以上 diverse 输入测试。</li>
</ul>

<h2>方法论 5：AI 产品上线 Checklist</h2>
<ul>
<li>后端 API Key 不落地客户端。</li>
<li>支付验证后服务端自动交付服务。</li>
<li>订单状态机 + 重试 + 兜底超时。</li>
<li>杀端/崩溃/断网后可恢复。</li>
<li>隐私政策 + 隐私清单 + 权限说明。</li>
<li>IAP 商品审核截图与 StoreKit 配置。</li>
<li>加密合规声明。</li>
<li>性能基线（P95 生成耗时、上传耗时、下载耗时）。</li>
<li>客服/退款/失败处理通道。</li>
<li>数据分析与成功指标定义。</li>
</ul>

<hr/>

<h1>七、30 分钟技术分享大纲</h1>

<h2>标题</h2>
<p>《从 0 到 1，用 AI + Vibe Coding 做一款宝宝绘本 App：BabyBook 实战复盘》</p>

<h2>分享目录</h2>
<table>
<colgroup><col/><col/><col/></colgroup>
<thead>
<tr><th vertical-align="top"><p>章节</p></th><th vertical-align="top"><p>重点</p></th><th vertical-align="top"><p>案例</p></th></tr>
</thead>
<tbody>
<tr><td vertical-align="top"><p><b>1. 开场</b></p></td><td vertical-align="top"><p>一个产品的诞生与 demo</p></td><td vertical-align="top"><p>10 秒生成视频</p></td></tr>
<tr><td vertical-align="top"><p><b>2. 为什么选绘本</b></p></td><td vertical-align="top"><p>情感价值 vs 工具价值</p></td><td vertical-align="top"><p>AI 相机与收藏级绘本的差异</p></td></tr>
<tr><td vertical-align="top"><p><b>3. AI Native 设计</b></p></td><td vertical-align="top"><p>九宫格一次生成 9 页，成本降 9 倍</p></td><td vertical-align="top"><p>Prompt 结构与模板引擎</p></td></tr>
<tr><td vertical-align="top"><p><b>4. 体验与商业平衡</b></p></td><td vertical-align="top"><p>等待预期、IAP 合规、数据最小化</p></td><td vertical-align="top"><p>生成页动画、失败页客服二维码</p></td></tr>
<tr><td vertical-align="top"><p><b>5. Vibe Coding 实战</b></p></td><td vertical-align="top"><p>文档即 Prompt，AI 在约束内迭代</p></td><td vertical-align="top"><p>isTimeout 竞态修复、StoreKit 撞库修复</p></td></tr>
<tr><td vertical-align="top"><p><b>6. 审核与上线</b></p></td><td vertical-align="top"><p>隐私清单、加密声明、审核截图</p></td><td vertical-align="top"><p>iPad 方向校验失败到 Build 2 成功</p></td></tr>
<tr><td vertical-align="top"><p><b>7. 复盘与方法论</b></p></td><td vertical-align="top"><p>5 份 Checklist 与一句话总结</p></td><td vertical-align="top"><p>从项目中提炼的模板</p></td></tr>
</tbody>
</table>

<h2>一句话总结</h2>
<callout emoji="💡"><p><b>AI 产品 = 清晰约束 × 工程兜底 × 情感包装</b></p></callout>

<hr/>

<h1>八、系列文章规划</h1>

<table>
<colgroup><col/><col/><col/><col/></colgroup>
<thead>
<tr><th vertical-align="top"><p>篇</p></th><th vertical-align="top"><p>标题</p></th><th vertical-align="top"><p>主要内容</p></th><th vertical-align="top"><p>适合平台</p></th></tr>
</thead>
<tbody>
<tr>
<td vertical-align="top"><p><b>1</b></p></td>
<td vertical-align="top"><p>《AI Native 产品实战：用一张宝宝照片生成一本绘本》</p></td>
<td vertical-align="top"><p>产品定位、九宫格生成方案、Prompt 设计、模板引擎、成本与一致性</p></td>
<td vertical-align="top"><p>公众号、即刻、掘金</p></td>
</tr>
<tr>
<td vertical-align="top"><p><b>2</b></p></td>
<td vertical-align="top"><p>《Vibe Coding 不是魔法：我用 Claude Code 两周开发上线一款 iOS App》</p></td>
<td vertical-align="top"><p>Vibe Coding 工作流、AI 编码边界、真实踩坑、给独立开发者的建议</p></td>
<td vertical-align="top"><p>掘金、知乎、Medium</p></td>
</tr>
<tr>
<td vertical-align="top"><p><b>3</b></p></td>
<td vertical-align="top"><p>《AI 绘本 App 的审核、支付与成本设计》</p></td>
<td vertical-align="top"><p>Apple IAP 设计、隐私合规、服务端自动交付、成本结构与盈亏平衡</p></td>
<td vertical-align="top"><p>公众号、即刻、小红书</p></td>
</tr>
</tbody>
</table>

<hr/>

<h1>九、写在最后</h1>

<callout emoji="✅"><p><b>BabyBook 让我真正理解了什么叫“AI Native 产品”：</b></p><p>不是给产品加 AI，而是让 AI 成为产品的生产方式；不是优化功能，而是重新设计交付链路；不是只关注生成成功，而是把失败、等待、恢复都当成产品体验的一部分。</p></callout>

<h2>未来补强方向</h2>
<ul>
<li>找 5～10 位妈妈做真实可用性测试。</li>
<li>系统学习 iOS 原生与 IAP 的 edge case。</li>
<li>搭建一键 CI/CD，减少部署验证时间。</li>
<li>上线后追踪转化率、成功率、退款率，用数据驱动迭代。</li>
<li>持续对比豆包、Midjourney、SD 在宝宝绘本场景的成本与效果。</li>
</ul>

<h2>最大收获</h2>
<p>这个项目的最大价值，不是 App 本身，而是沉淀下来的方法论：</p>
<callout emoji="🎯"><p><b>清晰约束 + 工程兜底 + 情感包装 = 可上线的 AI 产品</b></p></callout>
