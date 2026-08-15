# BabyBook 英文本地化 · 待翻译清单（供过目）

> 生成时间：2026-08-15 ｜ 分支：feature/i18n-en
> 扫描范围：`BabyBook/Sources/**/*.swift`（已剔除注释）
> 约定：**中文原文一律不动**（作为翻译 key），英文为新增译文；未翻译的 key 在英文设备上自动回退显示中文。

---

## 一、UI 文案（需翻译，共约 120 条）

### 1. 通用按钮 / Alert

| 中文原文（key） | 英文译文 | 备注 |
|---|---|---|
| 取消 | Cancel | |
| 确定 | OK | |
| 提示 | Notice | Alert 标题 |
| 前往设置 | Open Settings | |
| 继续 | Continue | |
| 查看 | View | |
| 删除 | Delete | |
| 我知道了 | Got It | |
| 忽略 | Dismiss | |
| 返回首页 | Back to Home | |
| 取消生成 | Cancel Generation | Alert 标题 |
| 继续生成 | Keep Creating | 取消确认中的"留下"按钮 |
| 确认取消 | Cancel Anyway | 取消确认中的"坚持取消"按钮 |

### 2. 权限 / 人脸检测

| 中文原文（key） | 英文译文 | 备注 |
|---|---|---|
| 相机权限 | Camera Access | |
| 相册权限 | Photo Library Access | |
| 保存权限 | Save to Photos | |
| 需要访问相机才能拍摄照片，请在设置中开启权限 | Camera access is required to take photos. Please enable it in Settings. | |
| 需要访问相册才能选择照片，请在设置中开启权限 | Photo library access is required to choose a photo. Please enable it in Settings. | |
| 需要访问相册权限才能保存绘本图片 | Photo library access is required to save your book images. | |
| 无法访问相册 | Unable to Access Photos | |
| 人脸检测 | Face Detection | |
| 未检测到人脸，请上传正脸清晰照片 | No face detected. Please upload a clear, front-facing photo. | |
| 检测到 \(count) 张人脸，请只上传1张照片 | %lld faces detected. Please upload a photo with only one child. | 插值 |
| 人脸检测失败: \(error.localizedDescription) | Face detection failed: %@ | 插值 |
| 人脸检测功能暂不可用 | Face detection is temporarily unavailable. | |

### 3. 上传照片

| 中文原文（key） | 英文译文 | 备注 |
|---|---|---|
| 从相册选择 | Choose from Library | |
| 拍照 | Take Photo | |
| 选择照片 | Choose Photo | |
| 建议照片 | Photo Tips | |
| 上传照片建议： | Photo tips: | |
| 正脸清晰 | Clear front-facing face | |
| 光线充足 | Good lighting | |
| 无滤镜遮挡 | No filters or obstructions | |
| 背景干净 | Clean background | |
| 示例 | Example | |
| 正脸照 | Front-facing photo | |
| 上传 | Upload | |
| 1张 | 1 photo | |
| 照片 | Photo | |
| 正在上传照片... | Uploading photo... | |
| 图片过大，请上传不超过 10MB 的照片 | Photo is too large. Please upload one under 10 MB. | |
| 无法读取图片 | Unable to read the image | |
| 无法读取图片数据 | Unable to read image data | |
| 图片处理失败 | Image processing failed | |
| 图片压缩失败 | Image compression failed | |
| 图片数据转换失败 | Image conversion failed | |
| 上传失败 | Upload Failed | |
| 上传失败: \(message) | Upload failed: %@ | 插值 |
| 图片上传失败: \(error.localizedDescription) | Image upload failed: %@ | 插值 |
| 我已阅读并同意上传照片用于 AI 绘本生成。照片将上传至服务器并发送给第三方 AI 服务（火山引擎豆包 Seedream）用于生成绘本，生成完成后立即删除，不作其他用途。若照片包含儿童，我确认本人为其家长或监护人并同意此次上传。 | I have read and agree to upload a photo for AI book generation. The photo will be uploaded to our server and sent to a third-party AI service (Volcano Engine Doubao Seedream) solely to generate the book, and will be deleted immediately afterwards. It will not be used for any other purpose. If the photo contains a child, I confirm that I am their parent or guardian and consent to this upload. | 同意勾选长文案 |
| 让照片里的TA  成为 | Turn Your Little One into | 首页营销文案（与下行连读） |
| 绘本主角 | the Star of Their Own Story | 首页营销文案 |

### 4. 首页 / 绘本详情

| 中文原文（key） | 英文译文 | 备注 |
|---|---|---|
| 宝贝绘本 | BabyBook | 导航标题 |
| BabyBook · 宝贝绘本 | BabyBook | 英文环境只显示英文 |
| 专属绘本 | Personalized Book | |
| 专属定制绘本 | Personalized Picture Books | |
| 绘本定制服务 | Custom Picture Book Service | |
| 一键定制 | Create My Book | |
| 去定制绘本 | Create a Book | |
| 绘本示例 | Sample Pages | |
| 这是我 | This Is Me | ⚠️ 书名，见决策点 1 |
| 我长大想做什么 | When I Grow Up | ⚠️ 书名，见决策点 1 |
| 认识颜色 | My First Colors | ⚠️ 书名，见决策点 1 |
| 《这是我》 | This Is Me | ⚠️ 书名带《》，英文环境去掉书名号 |
| 《\(book.name)》 | %@ | 插值书名，英文直接显示书名 |
| \(book.pageCount)页 · 专属定制 | %lld pages · Personalized | 插值 |
| 仅需\(displayPrice) | Only %@ | 插值 |
| 1-5分钟 | 1–5 min | |
| 预计共需要 | Estimated time | |
| 还没有绘本 | No Books Yet | 我的绘本空态 |
| 绘本生成成功后，会自动保存在这里\n您可以随时查看、分享和管理 | Your finished books will be saved here automatically.\nView, share, and manage them anytime. | 空态副文案 |
| 查看《隐私政策》 | View Privacy Policy | |
| 即将离开 App | Leaving BabyBook | |
| 将打开 Safari 访问外部页面，是否继续？ | This will open an external page in Safari. Continue? | |
| 身体认知绘本，帮助认识自己的身体部位。包含头部、眼睛、耳朵、鼻子、嘴巴、脖子、手、肚子、脚9个部位的可爱认知。 | A body-awareness book that helps your child recognize body parts — head, eyes, ears, nose, mouth, neck, hands, tummy, and feet — through adorable illustrations. | Book001 描述 |
| 职业认知绘本，了解各种有趣的职业。医生、消防员、宇航员、老师...激发对未来的想象。 | A career-discovery book featuring fun professions — doctor, firefighter, astronaut, teacher, and more — to inspire your child's dreams about the future. | Book002 描述 |
| 颜色认知绘本，帮助认识红、橙、黄、绿、蓝、紫等基础颜色。通过可爱的插画和场景，让颜色学习变得有趣。 | A color-recognition book covering red, orange, yellow, green, blue, purple, and more — making color learning fun with lovely illustrations and scenes. | Book003 描述 |

### 5. 支付

| 中文原文（key） | 英文译文 | 备注 |
|---|---|---|
| 支付 | Payment | 导航标题 |
| 立即支付 | Pay Now | |
| 支付方式 | Payment Method | |
| App Store 支付 | App Store | |
| 安全快捷，由 Apple 处理 | Fast and secure, processed by Apple | |
| 支付信息由 Apple 加密保护，我们不会保存您的支付信息 | Your payment is encrypted and protected by Apple. We never store your payment information. | |
| 订单信息 | Order Details | |
| 实付金额 | Total | |
| 优惠 | Discount | |
| 正在创建订单... | Creating order... | |
| 正在唤起支付... | Opening payment... | |
| 支付等待中 | Payment Pending | |
| 已完成支付 | Payment Completed | |
| 支付失败 | Payment Failed | |
| 支付验证失败 | Payment Verification Failed | |
| 支付交易异常，请稍后重试或联系客服 | Payment error. Please try again later or contact support. | |
| 支付成功但服务器连接异常，请添加客服微信协助处理 | Payment succeeded, but we can't reach the server. Please contact support for assistance. | ⚠️ 去掉了"微信"，见决策点 2 |
| 绘本生成过程中遇到异常，请添加客服微信协助处理。 | Something went wrong while creating your book. Please contact support for assistance. | ⚠️ 同上 |
| 您的绘本生成失败，点击查看详情并联系客服 | Your book couldn't be created. Tap for details and to contact support. | |
| 商品类型配置错误，请稍后再试 | Product configuration error. Please try again later. | |
| 产品未找到 | Product not found | |
| 加载产品失败: \(error.localizedDescription) | Failed to load products: %@ | 插值 |
| 创建订单失败: \(error.localizedDescription) | Failed to create order: %@ | 插值 |

### 6. 生成中

| 中文原文（key） | 英文译文 | 备注 |
|---|---|---|
| 绘本创作中... | Creating Your Book... | |
| 绘本生成中 | Creating Your Book | Alert 标题 |
| 正在生成专属绘本 | Creating your personalized book | |
| 排队中，即将开始... | In line, starting soon... | |
| 正在重新生成... | Retrying... | |
| 创作完成 正在呈现… | Done! Preparing your book… | |
| 生成完成！ | All Done! | |
| 网络开小差了，正在重试... | Connection hiccup — retrying... | 另有 … 变体一条 |
| 检测到有未完成的绘本，点击可查看最新进展 | You have an unfinished book. Tap to check its progress. | |
| 您的绘本已生成完成，点击查看 | Your book is ready! Tap to view. | |
| 生成超时，请检查网络后重试 | Timed out. Please check your connection and try again. | |
| 生成任务创建超时，请稍后重试 | Task creation timed out. Please try again later. | |
| 无法确认生成任务已创建，请稍后重试 | Couldn't confirm the task was created. Please try again later. | |
| 绘本生成失败 | Book Creation Failed | |
| 生成失败 | Creation Failed | |
| 失败原因：\(message) | Reason: %@ | 插值 |
| 图片生成费用订单已生成，无法退款，是否确认取消？ | The image generation order has been placed and cannot be refunded. Cancel anyway? | |
| 绘本生成已取消。由于图片生成服务已调用，订单费用无法退回。 | Book creation cancelled. Because image generation was already in progress, the payment cannot be refunded. | |
| 即可获得专属绘本\n请不要关闭页面，避免生成中断～ | and your personalized book will be ready.\nPlease don't close this page to avoid interruption. | 支付成功页 |
| 即可生成专属绘本 | to create your personalized book | |
| 请上传照片并完成支付 | Please upload a photo and complete payment | |

### 7. 完成页 / 我的绘本

| 中文原文（key） | 英文译文 | 备注 |
|---|---|---|
| 专属绘本已生成 | Your Book Is Ready | |
| 绘本已生成 | Book Created | |
| 请及时保存 卸载app后将无法恢复 | Please save it promptly — it cannot be restored after uninstalling. | |
| 下载成功 | Download Complete | |
| 已保存到相册 | Saved to Photos | |
| 绘本已保存到相册 | Book saved to Photos | |
| 保存绘本图片 | Save Book Images | |
| 保存到相册失败: \(error.localizedDescription) | Failed to save to Photos: %@ | 插值 |
| PDF 已保存 | PDF Saved | |
| PDF 保存失败 | PDF Save Failed | |
| PDF 保存失败: \(error.localizedDescription) | Failed to save PDF: %@ | 插值 |
| 导出PDF | Export PDF | |
| 获取实体书 | Get Printed Book | |
| 二维码加载失败 | Failed to load QR code | |
| 我的绘本 | My Books | |
| 删除绘本 | Delete Book | |
| 确定要删除这本绘本吗？删除后将无法恢复。 | Delete this book? This cannot be undone. | |
| 封面 | Cover | |
| 第 1 / \(book.pageCount) 页 | Page 1 of %lld | 插值 |
| 谢谢阅读！ | The End! | PDF 尾页 |
| 绘本图片加载失败 | Failed to load book images | |
| 图片加载中... | Loading image... | |
| 加载失败: \(error.localizedDescription) | Failed to load: %@ | 插值 |

### 8. 网络 / 通用错误

| 中文原文（key） | 英文译文 | 备注 |
|---|---|---|
| 网络连接异常，请检查网络后重试 | Network error. Please check your connection and try again. | |
| 网络连接中断，请检查网络后重试 | Connection lost. Please check your network and try again. | |
| 连接服务器超时，请检查网络或稍后重试 | Connection timed out. Please check your network or try again later. | |
| 服务器连接异常，请稍后重试或联系客服 | Server connection issue. Please try again later or contact support. | |
| 服务器响应异常 | Unexpected server response | |
| 服务器错误: \(message) | Server error: %@ | 插值 |
| 未知错误 | Unknown error | |
| 没有返回数据 | No data returned | |
| 无效的响应 | Invalid response | |
| 无效的 URL | Invalid URL | |
| 数据解析失败: \(error.localizedDescription) | Failed to parse data: %@ | 插值 |
| 网络错误: \(error.localizedDescription) | Network error: %@ | 插值 |
| 任务执行超时 | Task timed out | |
| 保存失败: \(error.localizedDescription) | Save failed: %@ | 插值 |

---

## 二、不翻译（约定不动，约 100 条）

- **日志/调试输出**：所有 `[轮询管理器]`、`[生成页-xxx]`、`[订单恢复]`、`[支付验证失败]`、`[图片上传]`、`[CompleteView 兜底]`、`[生成耗时]`、`[购买诊断]` 前缀的 print 文案——用户不可见，保持中文便于你排查
- **截图验收测试视图**（ScreenshotTestView）：`P0 - 订单恢复`、`显示xx Alert`、`截图验收` 等——内部测试工具，用户不可见
- **保留原样的特殊串**：
  - `浙ICP备2026063295号-1A`、`备案号：浙ICP备...点击打开工信部备案查询网站`（中国区法律要求，海外显示无妨）
  - 本地文件路径、`yyyy年MM月dd日 HH:mm`（日期格式英文环境会另配 `MMM d, yyyy h:mm a`）
  - `模拟器xxx` 调试串
- **疑似仅日志出现、待代码确认**（确认后归入不翻译）：`用户取消支付`、`任务结果为空`、`状态不正确`、`重复`、`无`、`默认状态`、`任务结果为空`、`请上传`

---

## 三、需要轻度重构的 2 处（翻译前必须处理）

1. [PaymentView] `定制专属《\(book.name)》，仅需\(Text(...))` 这类 **Text 嵌套 Text 的复合样式文案**，xcstrings 无法直接提取，需重构成单句 + 分段着色
2. `仅需\(displayPrice(for: selectedBook))照片并支付` 同理，需重构成「Upload 1 photo and pay %@ to create your personalized book」整句

> 重构只动文案组织方式，不动逻辑和样式，中文显示保持不变。

---

## 四、InfoPlist.strings（英文设备系统弹窗）

| key | 中文 | 英文 |
|---|---|---|
| CFBundleDisplayName | 宝贝绘本 | BabyBook ⚠️ 决策点 3 |
| NSCameraUsageDescription | 需要访问相机以拍摄照片，用于生成专属绘本 | Camera access is needed to take a photo for creating your personalized book. |
| NSPhotoLibraryUsageDescription | 需要访问相册以选择照片，用于生成专属绘本 | Photo library access is needed to choose a photo for creating your personalized book. |
| NSPhotoLibraryAddUsageDescription | 需要将生成的绘本图片保存到相册，方便您随时查看和分享 | Photo library access is needed to save your book images so you can view and share them anytime. |

---

## 五、决策点汇总（等你拍板）

1. **书名**：《这是我》→ This Is Me / 《我长大想做什么》→ When I Grow Up / 《认识颜色》→ My First Colors。绘本内页仍是中文，书名是否照译？
2. **客服联系方式**：3 处错误文案含"添加客服微信"，英文版译文已去掉微信改为 "contact support"。是否需要留具体联系方式（如 support 邮箱）？
3. **App 英文名**：英文设备桌面显示名 `BabyBook`？
