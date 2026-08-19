import SwiftUI
import PhotosUI
#if canImport(UIKit)
import UIKit
#endif

// MARK: - 首页（截图布局版本）
struct HomeView: View {
    @State private var showGenerating = false
    @State private var showFailureResult = false
    @State private var restoredOrder: BackendOrder?
    @State private var restoredBook: Book?
    @State private var selectedBook: Book? = MockService.shared.mockBooks.first
    @State private var showDetail = false
    @State private var showUploadSheet = false
    @State private var showLeaveAppAlert = false

    var body: some View {
        ZStack {
            DesignTokens.Colors.background.ignoresSafeArea()

            homeContent
        }
        .navigationDestination(isPresented: $showDetail) {
            if let book = selectedBook {
                BookDetailView(book: book)
            }
        }
        .navigationDestination(isPresented: $showGenerating) {
            if let book = restoredBook, let order = restoredOrder {
                GeneratingView(book: book, order: order, isRestored: true)
            }
        }
        .navigationDestination(isPresented: $showFailureResult) {
            if let book = restoredBook, let order = restoredOrder {
                FailureResultView(book: book, order: order, taskErrorMessage: nil)
            }
        }
        .overlay {
            if showUploadSheet {
                UploadPhotoSheet(book: selectedBook!, isPresented: $showUploadSheet)
                    .transition(.opacity)
                    .zIndex(100)
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: .resetNavigation)) { _ in
            showUploadSheet = false
            showGenerating = false
            showFailureResult = false
        }
        .onReceive(NotificationCenter.default.publisher(for: .navigateToGenerating)) { notification in
            if let userInfo = notification.object as? [String: Any],
               let book = userInfo["book"] as? Book,
               let order = userInfo["order"] as? BackendOrder {
                self.restoredBook = book
                self.restoredOrder = order
                self.showFailureResult = false
                self.showGenerating = true
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: .navigateToFailureResult)) { notification in
            if let userInfo = notification.object as? [String: Any],
               let book = userInfo["book"] as? Book,
               let order = userInfo["order"] as? BackendOrder {
                self.restoredBook = book
                self.restoredOrder = order
                self.showGenerating = false
                self.showFailureResult = true
            }
        }
        .alert("即将离开 App", isPresented: $showLeaveAppAlert) {
            Button("取消", role: .cancel) {}
            Button("继续") {
                openPhysicalBookStore()
            }
        } message: {
            Text("将打开 Safari 访问外部页面，是否继续？")
        }
    }

    // MARK: - 首页内容
    private var homeContent: some View {
        GeometryReader { geometry in
            ZStack {
                ScrollView(showsIndicators: false) {
                    VStack(spacing: 0) {
                        headerSection
                        guideSection
                        bookCarouselSection
                        Spacer().frame(height: bottomScrollPadding(for: geometry.size.height))
                    }
                }

                bottomActionSection
            }
        }
        .onAppear {
            // 首页出现时触发一次健康检查，提前弹出网络和本地网络权限弹窗
            // 避免用户在上传照片流程中被打断
            triggerNetworkPermissionCheck()
        }
    }

    /// 计算 ScrollView 底部需要的额外滚动空间
    /// 当屏幕足够高时返回 0，避免首页出现多余的可滚动空白
    /// 当屏幕较小时返回刚好能避开底部固定操作区的高度
    private func bottomScrollPadding(for availableHeight: CGFloat) -> CGFloat {
        let contentHeight: CGFloat = 584
        let bottomOverlayHeight: CGFloat = 185
        let deficit = contentHeight + bottomOverlayHeight - availableHeight
        return max(0, deficit)
    }

    // MARK: - 自定义 TabBar（已移除）
    // 我的绘本入口已移至底部操作区，作为文字按钮展示

    // MARK: - 网络权限预触发
    /// 在首页出现时发起一次轻量网络请求，目的是让 iOS 尽早弹出
    /// 「无线数据」和「本地网络」权限弹窗，避免用户进入上传流程后才看到
    private func triggerNetworkPermissionCheck() {
        Task {
            do {
                let _: HealthResponse = try await NetworkService.shared.request(endpoint: .healthCheck)
            } catch {
                // 健康检查失败不需要提示用户，仅用于触发系统权限弹窗
                // 后续真实请求失败时会有对应错误提示
            }
        }
    }

    // MARK: - 顶部 App 名称
    private var headerSection: some View {
        HStack(spacing: 8) {
            Image("appicon-small")
                .resizable()
                .scaledToFit()
                .frame(width: 25, height: 25)
            Text("宝贝绘本")
                .font(.system(size: 18, weight: .bold))
                .foregroundColor(DesignTokens.Colors.primaryText)
            Spacer()
        }
        .padding(.horizontal, DesignTokens.Layout.pagePadding)
        .padding(.top, 24)
        .overlay(alignment: .topTrailing) {
            Image("balloon")
                .resizable()
                .scaledToFit()
                .frame(width: 60, height: 60)
                .padding(.top, 80)
                .padding(.trailing, 20)
        }
    }

    // MARK: - 指引操作文案
    private var guideSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 0) {
                    Text("上传")
                        .font(.system(size: 34, weight: .bold))
                        .foregroundColor(DesignTokens.Colors.primaryText)
                    Text("1张")
                        .font(.system(size: 34, weight: .bold))
                        .foregroundColor(DesignTokens.Colors.primary)
                    Text("照片")
                        .font(.system(size: 34, weight: .bold))
                        .foregroundColor(DesignTokens.Colors.primaryText)
                }

                Text("即可生成专属绘本")
                    .font(.system(size: 34, weight: .bold))
                    .foregroundColor(DesignTokens.Colors.primaryText)
            }

            // 副标签
            HStack(spacing: 0) {
                Text("让照片里的TA  成为")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundColor(DesignTokens.Colors.secondaryText)
                Text("绘本主角")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundColor(DesignTokens.Colors.primary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, DesignTokens.Layout.pagePadding)
        .padding(.top, DesignTokens.Spacing.xxl)
    }

    // MARK: - 绘本横向画廊
    // 所有封面水平排开，一屏同时看到多本绘本
    private var bookCarouselSection: some View {
        CircularBookGallery(
            books: MockService.shared.mockBooks,
            selection: $selectedBook,
            onOpen: { book in
                selectedBook = book
                showDetail = true
            }
        )
        .padding(.top, 4)
    }

    // MARK: - 底部操作区
    private var bottomActionSection: some View {
        VStack(spacing: 0) {
            ZStack(alignment: .bottom) {
                // 底部插画（与一键定制按钮底部间距 65px，宽度与页面一致）
                Image("homeBG")
                    .resizable()
                    .scaledToFit()
                    .frame(maxWidth: .infinity)
                    .padding(.bottom, 65)

                // 按钮内容（置底展示）
                VStack(spacing: 16) {
                    // 一键定制按钮（与绘本详情页样式一致）
                    // 价格胶囊内联在按钮文字右侧（HStack 自适应中英文长度），替代原硬编码 offset(x: 80) 避免英文溢出
                    Button(action: {
                        if selectedBook != nil {
                            withAnimation(.easeInOut(duration: 0.25)) {
                                showUploadSheet = true
                            }
                        }
                    }) {
                        HStack(spacing: 8) {
                            Text("一键定制")
                                .font(.system(size: 18, weight: .bold))
                            Text("仅需\(displayPrice(for: selectedBook))")
                                .font(.system(size: 12, weight: .bold))
                                .padding(.horizontal, 10)
                                .padding(.vertical, 4)
                                .background(Color(hex: "#E85D5D"))
                                .cornerRadius(12)
                        }
                        .foregroundColor(.white)
                        .frame(maxWidth: .infinity)
                        .frame(height: 60)
                        .background(Color(hex: "#F28C28"))
                        .cornerRadius(60)
                    }
                    .padding(.horizontal, 32)
                    .padding(.top, 16)

                    // 获取实体书 + 我的绘本（并排一行）
                    HStack(spacing: 32) {
                        // 实体书仅支持中国大陆邮寄，非中文环境隐藏入口
                        if RegionCapability.showsPhysicalBook {
                            Button(action: { showLeaveAppAlert = true }) {
                                HStack(spacing: 4) {
                                    Text("获取实体书")
                                        .font(.system(size: 14, weight: .medium))
                                    Image(systemName: "chevron.right")
                                        .font(.system(size: 12))
                                }
                                .foregroundColor(Color(hex: "#666666"))
                            }
                        }

                        NavigationLink(destination: MyBooksView()) {
                            HStack(spacing: 4) {
                                Text("我的绘本")
                                    .font(.system(size: 14, weight: .medium))
                                Image(systemName: "chevron.right")
                                    .font(.system(size: 12))
                            }
                            .foregroundColor(Color(hex: "#666666"))
                        }
                    }
                    .padding(.vertical, 8)
                }
                .padding(.horizontal, 0)
                .padding(.vertical, 12)
            }
            .background(DesignTokens.Colors.background)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
        .ignoresSafeArea(.keyboard)
    }
}

    // MARK: - 圆弧绘本画廊
/// 参考 React Bits CircularGallery 的横向布局，用 SwiftUI 原生实现：
/// 所有封面水平对齐排开，一屏内同时看到多本绘本，直观传达「后面还有更多」。
/// 位置固定不循环：默认第 1 本居中，其余绘本依次排在右侧，
/// 左滑后第 1 本从左侧滑出，不会绕到最右边。
/// 支持左右拖拽（带惯性吸附到最近一本）、点击两侧卡片居中、点击居中卡片进详情。
struct CircularBookGallery: View {
    let books: [Book]
    @Binding var selection: Book?
    let onOpen: (Book) -> Void

    /// 横向滚动位置的连续值（pt），范围 [0, maxScroll]，不循环；-1 为初始哨兵值（表示未定位）
    @State private var scroll: Double = -1
    /// 拖拽中的横向偏移量（pt），向右拖为正
    @State private var dragOffset: CGFloat = 0

    // MARK: 效果参数
    private let cardSize: CGFloat = 280    // 卡片边长（与 1.0 版封面卡片一致）
    private let itemSpacing: CGFloat = 24  // 相邻卡片间距

    private var count: Int { books.count }
    private var itemWidth: Double { Double(cardSize + itemSpacing) }
    /// 滚动范围上限：最后一本书居中
    private var maxScroll: Double { itemWidth * Double(max(count - 1, 0)) }
    /// 实际滚动位置（未定位时默认第 1 本居中，右侧露出后续绘本暗示可左滑）
    private var baseScroll: Double { scroll < 0 ? 0 : scroll }

    var body: some View {
        if books.isEmpty {
            EmptyView()
        } else {
            galleryContent
        }
    }

    private var galleryContent: some View {
        GeometryReader { geometry in
            let halfWidth = Double(geometry.size.width / 2)
            // 边界橡皮筋效果：拖过两端时阻力增大（位置固定，不循环）
            let displayedScroll = resistedScroll(baseScroll - Double(dragOffset))
            let centered = centeredIndex(displayedScroll: displayedScroll)

            VStack(spacing: 12) {
                ZStack {
                    ForEach(Array(books.enumerated()), id: \.element.id) { index, book in
                        let x = cardX(for: index, displayedScroll: displayedScroll)
                        CircularGalleryCard(book: book, size: cardSize, isCentered: index == centered)
                            .offset(x: x)
                            .zIndex(-abs(x))
                            .allowsHitTesting(abs(x) < halfWidth)
                            .onTapGesture { handleTap(on: index, book: book, displayedScroll: displayedScroll) }
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .contentShape(Rectangle())
                .gesture(dragGesture)
                .onChange(of: centered) { newIndex in
                    // 居中绘本变化时同步给首页（驱动底部价格与一键定制对象）
                    let book = books[newIndex]
                    if selection?.id != book.id { selection = book }
                }

                // 选中指引点（与 1.0 一致，可点击直接跳转）
                HStack(spacing: 8) {
                    ForEach(Array(books.enumerated()), id: \.element.id) { index, _ in
                        Circle()
                            .fill(centered == index ? DesignTokens.Colors.primary : DesignTokens.Colors.border)
                            .frame(width: 8, height: 8)
                            .onTapGesture {
                                withAnimation(.easeOut(duration: 0.6)) {
                                    scroll = Double(index) * itemWidth
                                }
                            }
                    }
                }
                .padding(.bottom, 8)
            }
            .padding(.top, 24)
        }
        .frame(height: 366)   // 顶部留白 24 + 卡片 280 + 书名 24 + 间距 12 + 指引点 8 + 底部 8
        .clipped()
        .onAppear {
            // 首次出现：把滚动位置从哨兵值落定为「第 1 本居中」，并同步选中项
            if scroll < 0, count > 0 {
                scroll = 0
                let book = books[0]
                if selection?.id != book.id { selection = book }
            }
        }
    }

    // MARK: - 单张卡片的位置计算
    /// 卡片相对屏幕中心的横向位置（位置固定，不循环）
    private func cardX(for index: Int, displayedScroll: Double) -> Double {
        Double(index) * itemWidth - displayedScroll
    }

    /// 边界橡皮筋：超出 [0, maxScroll] 的部分按 0.35 阻力衰减
    private func resistedScroll(_ raw: Double) -> Double {
        if raw < 0 { return raw * 0.35 }
        if raw > maxScroll { return maxScroll + (raw - maxScroll) * 0.35 }
        return raw
    }

    /// 屏幕中心处的绘本下标（越界时收敛到两端）
    private func centeredIndex(displayedScroll: Double) -> Int {
        guard count > 0 else { return 0 }
        let i = Int((displayedScroll / itemWidth).rounded())
        return min(max(i, 0), count - 1)
    }

    // MARK: - 左右拖拽（带惯性，松手吸附到最近一本；对应 onTouchMove + onCheck）
    private var dragGesture: some Gesture {
        DragGesture(minimumDistance: 8)
            .onChanged { value in
                dragOffset = value.translation.width
            }
            .onEnded { value in
                // 先提交拖拽位移（无动画，避免跳变），再按惯性预测位置并限制在两端内吸附
                scroll = baseScroll - Double(value.translation.width)
                dragOffset = 0
                let projected = scroll - Double(value.predictedEndTranslation.width - value.translation.width)
                let clamped = min(max(projected, 0), maxScroll)
                let snapped = (clamped / itemWidth).rounded() * itemWidth
                withAnimation(.easeOut(duration: 0.6)) {
                    scroll = snapped
                }
            }
    }

    private func handleTap(on index: Int, book: Book, displayedScroll: Double) {
        if index == centeredIndex(displayedScroll: displayedScroll) {
            onOpen(book)   // 点击居中卡片 → 进入绘本详情
        } else {
            // 点击两侧卡片 → 滚到居中
            withAnimation(.easeOut(duration: 0.6)) {
                scroll = Double(index) * itemWidth
            }
        }
    }
}

    // MARK: - 圆弧画廊封面卡片（封面 + 书名标签，对应 React 版 Media + Title）
struct CircularGalleryCard: View {
    let book: Book
    let size: CGFloat
    let isCentered: Bool

    var body: some View {
        VStack(spacing: 10) {
            ZStack {
                RoundedRectangle(cornerRadius: DesignTokens.Radius.bookCover)
                    .fill(DesignTokens.Colors.pageBackground)

                // 封面图片
                if let coverImage = loadCoverImage() {
                    coverImage
                        .resizable()
                        .scaledToFit()
                        .frame(width: size - 40, height: size - 40)
                        .clipShape(RoundedRectangle(cornerRadius: 16))
                } else {
                    // 封面占位图
                    ZStack {
                        RoundedRectangle(cornerRadius: 16)
                            .fill(DesignTokens.Colors.secondary.opacity(0.3))
                            .frame(width: size - 40, height: size - 40)

                        Image(systemName: "person.crop.square.fill")
                            .font(.system(size: 60))
                            .foregroundColor(DesignTokens.Colors.primary.opacity(0.3))
                    }
                }
            }
            .frame(width: size, height: size)
            .clipShape(RoundedRectangle(cornerRadius: DesignTokens.Radius.bookCover))
            .shadow(
                color: DesignTokens.Shadows.card.color,
                radius: DesignTokens.Shadows.card.radius,
                x: DesignTokens.Shadows.card.x,
                y: DesignTokens.Shadows.card.y
            )

            // 书名标签 + 箭头（与 1.0 版一致；居中卡片高亮，两侧卡片弱化）
            HStack(spacing: 4) {
                Text("《\(book.name)》")
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundColor(DesignTokens.Colors.primaryText)
                    .lineLimit(1)

                Image("arrow")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 12, height: 12)
            }
            .opacity(isCentered ? 1 : 0.55)
        }
    }

    // 加载封面图片（优先从 Bundle 读取，回退到绝对路径）
    private func loadCoverImage() -> Image? {
        #if os(iOS)
        let bundlePath = "\(book.bundleFolder)/cover"
        if let uiImage = UIImage(named: bundlePath, in: Bundle.main, compatibleWith: nil) {
            return Image(uiImage: uiImage)
        }
        if let uiImage = UIImage(contentsOfFile: book.coverImage) {
            return Image(uiImage: uiImage)
        }
        #else
        if let nsImage = NSImage(contentsOfFile: book.coverImage) {
            return Image(nsImage: nsImage)
        }
        #endif
        return nil
    }
}

// MARK: - 上传照片蒙层弹窗（首页/绘本详情共用）
struct UploadPhotoSheet: View {
    // 线上隐私政策地址（需与 App Store Connect「App 隐私」中填写的 URL 保持一致）
    static let privacyPolicyURL = "https://babybook-privacy.pages.dev"

    let book: Book
    @Binding var isPresented: Bool
    @State private var selectedPhoto: PhotosPickerItem? = nil
    #if canImport(UIKit)
    @State private var selectedImage: UIImage? = nil
    #endif
    @State private var isAnalyzing = false
    @State private var faceDetected = false
    @State private var showError = false
    @State private var errorMessage = ""
    @State private var navigateToGenerating = false
    @State private var navigateToFailureResult = false
    @State private var isProcessingPayment = false
    @State private var isCreatingOrder = false
    @State private var isUploadingImage = false
    @State private var createdOrder: BackendOrder?
    @State private var uploadedImageUrl: String?
    @StateObject private var paymentService = PaymentService.shared
    @State private var showPermissionAlert = false
    @State private var permissionAlertMessage = ""
    @State private var showCamera = false
    @State private var showFaceDetectionError = false
    @State private var faceDetectionErrorMessage = ""
    @State private var showPhotoPicker = false
    // 隐私合规：照片上传前的明确同意（默认必须为未勾选，Apple 3.3.3(K) / 5.1.2(i) / GDPR 要求主动同意）
    @State private var hasConsented = false
    // 未勾选同意却尝试选照片时，触发同意区块抖动提示
    @State private var consentShake = false

    var body: some View {
        ZStack {
            // 半透明黑色蒙层
            Color.black.opacity(0.4)
                .ignoresSafeArea()
                .onTapGesture {
                    withAnimation(.easeInOut(duration: 0.25)) {
                        isPresented = false
                    }
                }

            // 底部弹窗内容
            VStack {
                Spacer()
                uploadSheetContent
                    .transition(.move(edge: .bottom))
            }
            .ignoresSafeArea(.container, edges: .bottom)
        }
        .navigationDestination(isPresented: $navigateToGenerating) {
            if let order = createdOrder {
                GeneratingView(book: book, order: order)
            }
        }
        .navigationDestination(isPresented: $navigateToFailureResult) {
            if let order = createdOrder {
                FailureResultView(book: book, order: BackendOrder(
                    id: order.id,
                    deviceId: order.deviceId,
                    bookId: order.bookId,
                    bookName: order.bookName,
                    amount: order.amount,
                    status: "FAILED",
                    createdAt: order.createdAt,
                    updatedAt: order.updatedAt
                ), taskErrorMessage: String(localized: "支付成功但服务器连接异常，请添加客服微信协助处理"))
            }
        }
        .alert("提示", isPresented: $showError) {
            Button("确定", role: .cancel) {}
        } message: {
            Text(errorMessage)
        }
        .alert("相机权限", isPresented: $showPermissionAlert) {
            Button("取消", role: .cancel) {}
            Button("前往设置") {
                #if canImport(UIKit)
                if let url = URL(string: UIApplication.openSettingsURLString) {
                    UIApplication.shared.open(url)
                }
                #endif
            }
        } message: {
            Text(permissionAlertMessage)
        }
        .alert("人脸检测", isPresented: $showFaceDetectionError) {
            Button("确定", role: .cancel) {}
        } message: {
            Text(faceDetectionErrorMessage)
        }
        .overlay {
            if isUploadingImage || isCreatingOrder || isProcessingPayment {
                LoadingOverlay(message: overlayMessage)
            }
        }
        .sheet(isPresented: $showCamera) {
            #if canImport(UIKit)
            CameraView(
                capturedImage: $selectedImage,
                isPresented: $showCamera,
                onCapture: { _ in
                    performFaceDetection()
                },
                onCancel: {}
            )
            #endif
        }
        .photosPicker(
            isPresented: $showPhotoPicker,
            selection: $selectedPhoto,
            matching: .images
        )
    }

    private var uploadSheetContent: some View {
        VStack(spacing: 0) {
            // 拖拽指示条
            RoundedRectangle(cornerRadius: 2)
                .fill(DesignTokens.Colors.border)
                .frame(width: 40, height: 4)
                .padding(.top, 16)

            // 关闭按钮 + 标题
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("请上传照片并完成支付")
                        .font(.system(size: 24, weight: .bold))
                        .foregroundColor(DesignTokens.Colors.primaryText)

                    // 分段拼接以便本地化（Text 嵌套无法被 String Catalog 提取）
                    // 四段必须各自显式设置相同字号：拼接 Text 的尾部 modifier 传播行为不确定，会导致价格段字号偏大
                    Text("定制专属《\(book.name)》，仅需")
                        .font(.system(size: 14, weight: .medium))
                        .foregroundColor(DesignTokens.Colors.secondaryText)
                    + Text("1张")
                        .font(.system(size: 14, weight: .medium))
                        .foregroundColor(DesignTokens.Colors.primary)
                    + Text("照片并支付")
                        .font(.system(size: 14, weight: .medium))
                        .foregroundColor(DesignTokens.Colors.secondaryText)
                    + Text(displayPrice(for: book))
                        .font(.system(size: 14, weight: .medium))
                        .foregroundColor(DesignTokens.Colors.primary)
                }
                Spacer()
                Button(action: {
                    withAnimation(.easeInOut(duration: 0.25)) {
                        isPresented = false
                    }
                }) {
                    Image(systemName: "xmark")
                        .font(.system(size: 20))
                        .foregroundColor(DesignTokens.Colors.tertiaryText)
                }
            }
            .padding(.horizontal, DesignTokens.Layout.pagePadding)
            .padding(.top, 24)

            // 建议照片 + 示例
            HStack(spacing: 24) {
                // 建议照片
                VStack(alignment: .leading, spacing: 12) {
                    Text("上传照片建议：")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundColor(DesignTokens.Colors.primaryText)

                    VStack(alignment: .leading, spacing: 10) {
                        CheckItem(text: "正脸清晰")
                        CheckItem(text: "光线充足")
                        CheckItem(text: "背景干净")
                    }
                }
                .padding(.leading, 24)

                Spacer()

                // 示例照片
                ZStack(alignment: .topLeading) {
                    RoundedRectangle(cornerRadius: 20)
                        .fill(DesignTokens.Colors.secondary.opacity(0.3))
                        .frame(width: 120, height: 120)

                    Image("photocase")
                        .resizable()
                        .scaledToFill()
                        .frame(width: 120, height: 120)
                        .clipShape(RoundedRectangle(cornerRadius: 20))

                    Text("示例")
                        .font(.system(size: 12, weight: .medium))
                        .foregroundColor(.white)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 4)
                        .background(DesignTokens.Colors.primary)
                        .clipShape(PartialRoundedRectangle(cornerRadius: 10, corners: [.topLeft, .bottomRight]))
                }
                .padding(.trailing, 24)
            }
            .padding(.vertical, 20)
            .background(Color(hex: "#F5F5F5"))
            .cornerRadius(16)
            .padding(.top, 16)
            .padding(.horizontal, 24)

            // 隐私合规：照片上传前的明确同意（默认未勾选）
            consentSection

            // 按钮：拍照（次按钮）+ 从相册选择（主按钮）
            HStack(spacing: 12) {
                // 拍照按钮（次按钮样式：浅色底主色字）
                Button(action: { requireConsent { checkCameraPermission() } }) {
                    HStack {
                        Image(systemName: "camera.fill")
                        Text("拍照")
                    }
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundColor(DesignTokens.Colors.primary)
                    .frame(maxWidth: .infinity)
                    .frame(height: 56)
                    .background(DesignTokens.Colors.secondary.opacity(0.3))
                    .cornerRadius(28)
                }

                // 从相册选择按钮（主按钮样式：黄色底白字）
                #if targetEnvironment(simulator)
                Button(action: {
                    requireConsent {
                        #if canImport(UIKit)
                        if let image = UIImage(named: "babyimage", in: Bundle.main, compatibleWith: nil) {
                            selectedImage = image
                        } else {
                            selectedImage = createPlaceholderImage()
                        }
                        performFaceDetection()
                        #endif
                    }
                }) {
                    HStack {
                        Image(systemName: "photo.on.rectangle")
                        Text("从相册选择")
                    }
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundColor(.white)
                    .frame(maxWidth: .infinity)
                    .frame(height: 56)
                    .background(DesignTokens.Colors.primary)
                    .cornerRadius(28)
                }
                #else
                Button(action: {
                    requireConsent { showPhotoPicker = true }
                }) {
                    HStack {
                        Image(systemName: "photo.on.rectangle")
                        Text("从相册选择")
                    }
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundColor(.white)
                    .frame(maxWidth: .infinity)
                    .frame(height: 56)
                    .background(DesignTokens.Colors.primary)
                    .cornerRadius(28)
                }
                #endif
            }
            .padding(.horizontal, DesignTokens.Layout.pagePadding)
            .padding(.top, 40)
            .padding(.bottom, 32)
        }
        .background(DesignTokens.Colors.cardBackground)
        .cornerRadius(DesignTokens.Radius.card)
        .shadow(
            color: Color.black.opacity(0.08),
            radius: 16,
            x: 0,
            y: -4
        )
        .onChange(of: selectedPhoto) { newItem in
            guard let newItem else { return }
            selectedPhoto = nil
            loadImage(from: newItem)
        }
    }

    private func loadImage(from item: PhotosPickerItem) {
        isAnalyzing = true; faceDetected = false
        item.loadTransferable(type: Data.self) { result in
            DispatchQueue.main.async {
                switch result {
                case .success(let data?):
                    #if canImport(UIKit)
                    if let uiImage = UIImage(data: data) {
                        selectedImage = uiImage
                    } else {
                        selectedImage = nil
                    }
                    #endif
                    performFaceDetection()
                case .success(nil):
                    errorMessage = String(localized: "无法读取图片"); showError = true; isAnalyzing = false
                case .failure(let error):
                    errorMessage = String(localized: "加载失败: \(error.localizedDescription)"); showError = true; isAnalyzing = false
                }
            }
        }
    }

    // MARK: - 隐私合规：上传前明确同意区块（默认未勾选）
    private var consentSection: some View {
        HStack(alignment: .top, spacing: 10) {
            // 复选框（纯展示；勾选热区为整张卡片，见下方 onTapGesture）
            // symbolEffect replace 切换干脆利落，避免 crossfade 拖影造成的"没点中"错觉
            Image(systemName: hasConsented ? "checkmark.square.fill" : "square")
                .font(.system(size: 20))
                .foregroundColor(hasConsented ? DesignTokens.Colors.primary : DesignTokens.Colors.tertiaryText)
                .symbolReplaceTransition()

            // 同意说明文字：轻量化披露（仅用于生成 + 用后删除），隐私政策入口在下方独立按钮
            VStack(alignment: .leading, spacing: 4) {
                Text("照片仅用于 AI 生成专属绘本，用后即刻删除。")
                    .font(.system(size: 12))
                    .foregroundColor(DesignTokens.Colors.secondaryText)
                    .fixedSize(horizontal: false, vertical: true)

                // 隐私政策链接保持独立按钮，点击不会被外层卡片热区拦截
                Button(action: { openPrivacyPolicy() }) {
                    Text("查看《隐私政策》")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundColor(DesignTokens.Colors.primary)
                }
                .buttonStyle(.plain)
            }
        }
        // 撑满全宽：内容无 Spacer，仅靠文字换行被动撑宽，
        // 文案长度变化（如英文本地化）会导致背景比上方示例灰底窄，故强制占满使两者等宽
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(consentShake ? DesignTokens.Colors.primary.opacity(0.08) : Color(hex: "#F5F5F5"))
        .overlay(
            RoundedRectangle(cornerRadius: 12)
                .stroke(consentShake ? DesignTokens.Colors.primary : Color.clear, lineWidth: 1)
        )
        .cornerRadius(12)
        // 整卡可点：contentShape 把热区扩到整个卡片（含 padding 区），隐私政策按钮内层优先响应不受影响
        .contentShape(Rectangle())
        .onTapGesture {
            // easeOut 0.12s 起步即动 + 触觉反馈，点中感立竿见影
            withAnimation(.easeOut(duration: 0.12)) {
                hasConsented.toggle()
            }
            #if canImport(UIKit)
            UISelectionFeedbackGenerator().selectionChanged()
            #endif
        }
        .padding(.horizontal, DesignTokens.Layout.pagePadding)
        .padding(.top, 16)
        .offset(x: consentShake ? -6 : 0)
    }

    // 守卫：未勾选同意时拦截选照片/拍照，并抖动提示同意区块
    private func requireConsent(_ action: @escaping () -> Void) {
        guard hasConsented else {
            // 触发抖动提示，引导用户先勾选同意
            withAnimation(.default) { consentShake = true }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) {
                withAnimation(.default) { consentShake = false }
            }
            return
        }
        action()
    }

    // 打开隐私政策（线上地址，需与 App Store Connect 中配置一致）
    private func openPrivacyPolicy() {
        #if canImport(UIKit)
        if let url = URL(string: Self.privacyPolicyURL) {
            UIApplication.shared.open(url)
        }
        #endif
    }

    private func checkCameraPermission() {
        #if canImport(UIKit)
        let status = AVCaptureDevice.authorizationStatus(for: .video)
        switch status {
        case .authorized:
            showCamera = true
        case .denied, .restricted:
            permissionAlertMessage = String(localized: "需要访问相机才能拍摄照片，请在设置中开启权限")
            showPermissionAlert = true
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .video) { granted in
                DispatchQueue.main.async {
                    if granted {
                        showCamera = true
                    } else {
                        permissionAlertMessage = String(localized: "需要访问相机才能拍摄照片，请在设置中开启权限")
                        showPermissionAlert = true
                    }
                }
            }
        @unknown default:
            break
        }
        #endif
    }

    private func performFaceDetection() {
        #if canImport(UIKit)
        guard let image = selectedImage else { return }
        isAnalyzing = true
        faceDetected = false

        Task {
            let result = await FaceDetectionService.shared.detectFaces(in: image)
            await MainActor.run {
                isAnalyzing = false
                switch result {
                case .success:
                    faceDetected = true
                    uploadImageAndCreateOrder()
                case .noFaceDetected:
                    faceDetectionErrorMessage = String(localized: "未检测到人脸，请上传正脸清晰照片")
                    showFaceDetectionError = true
                case .multipleFacesDetected(let count):
                    faceDetectionErrorMessage = String(localized: "检测到 \(count) 张人脸，请只上传1张照片")
                    showFaceDetectionError = true
                case .failed(let error):
                    faceDetectionErrorMessage = String(localized: "人脸检测失败: \(error.localizedDescription)")
                    showFaceDetectionError = true
                }
            }
        }
        #else
        // 非 UIKit 平台跳过人脸检测
        faceDetected = true
        uploadImageAndCreateOrder()
        #endif
    }

    private var overlayMessage: String {
        if isUploadingImage {
            return String(localized: "正在上传照片...")
        } else if isCreatingOrder {
            return String(localized: "正在创建订单...")
        } else if isProcessingPayment {
            return String(localized: "正在唤起支付...")
        }
        return ""
    }

    private func uploadImageAndCreateOrder() {
        #if canImport(UIKit)
        guard let image = selectedImage else { return }
        isUploadingImage = true

        Task {
            do {
                #if targetEnvironment(simulator)
                // 模拟器环境：跳过真实上传，使用 mock 图片 URL
                try await Task.sleep(nanoseconds: 800_000_000)
                let mockImageUrl = "https://mock.babybook.app/images/baby_\(Int.random(in: 1000...9999)).jpg"
                uploadedImageUrl = mockImageUrl
                await MainActor.run {
                    isUploadingImage = false
                }
                createOrder(imageUrl: mockImageUrl)
                #else
                let imageUrl = try await ImageUploadService.shared.uploadImage(image)
                uploadedImageUrl = imageUrl

                await MainActor.run {
                    isUploadingImage = false
                }

                createOrder(imageUrl: imageUrl)
                #endif
            } catch {
                await MainActor.run {
                    errorMessage = String(localized: "图片上传失败: \(error.localizedDescription)")
                    showError = true
                    isUploadingImage = false
                }
            }
        }
        #else
        createOrder(imageUrl: nil)
        #endif
    }

    private func createOrder(imageUrl: String? = nil) {
        #if canImport(UIKit)
        guard selectedImage != nil else { return }
        #endif
        isCreatingOrder = true

        Task {
            do {
                #if targetEnvironment(simulator)
                try await Task.sleep(nanoseconds: 1_000_000_000)
                let mockOrder = BackendOrder(
                    id: "mock-order-\(Int.random(in: 1000...9999))",
                    deviceId: "simulator-device",
                    bookId: book.bookId,
                    bookName: book.name,
                    amount: book.price,
                    status: "UNPAID",
                    createdAt: ISO8601DateFormatter().string(from: Date()),
                    updatedAt: nil
                )
                await MainActor.run {
                    createdOrder = mockOrder
                    isCreatingOrder = false
                }
                // 保存订单到本地（用于崩溃恢复）
                OrderStatusManager.shared.saveCurrentOrder(mockOrder)
                await startPayment(order: mockOrder)
                #else
                let deviceId = DeviceService.shared.deviceId
                let order = try await NetworkService.shared.createOrder(
                    bookId: book.bookId,
                    deviceId: deviceId,
                    imageUrl: imageUrl
                )

                await MainActor.run {
                    createdOrder = order
                    isCreatingOrder = false
                }
                // 保存订单到本地（用于崩溃恢复）
                OrderStatusManager.shared.saveCurrentOrder(order)
                await startPayment(order: order)
                #endif
            } catch {
                await MainActor.run {
                    errorMessage = String(localized: "创建订单失败: \(error.localizedDescription)")
                    showError = true
                    isCreatingOrder = false
                }
            }
        }
    }

    private func startPayment(order: BackendOrder) async {
        isProcessingPayment = true
        do {
            #if targetEnvironment(simulator)
            try await Task.sleep(nanoseconds: 1_500_000_000)
            #else
            // 确保 IAP 产品已加载（从弹窗直接支付时可能尚未加载）
            if paymentService.products.isEmpty {
                await paymentService.loadProducts()
            }
            guard paymentService.product(for: book.bookId) != nil else {
                throw PaymentError.productNotFound
            }
            let _ = try await paymentService.purchase(
                bookId: book.bookId,
                orderId: order.id
            )
            if let imageUrl = uploadedImageUrl {
                try? await NetworkService.shared.updateOrderImage(
                    orderId: order.id,
                    imageUrl: imageUrl
                )
            }
            #endif
            await MainActor.run {
                isProcessingPayment = false

                // 支付成功后立即把本地订单更新为 PAID，
                // 这样即使立刻杀端，恢复时也能识别为已支付的绘本订单。
                if let paidOrder = createdOrder?.updatingStatus(to: "PAID") {
                    OrderStatusManager.shared.currentOrder = paidOrder
                    OrderStatusManager.shared.saveCurrentOrder(paidOrder)
                }

                withAnimation(.easeInOut(duration: 0.25)) {
                    isPresented = false
                }
                navigateToGenerating = true
            }
        } catch PaymentError.userCancelled {
            await MainActor.run {
                isProcessingPayment = false
            }
        } catch {
            await MainActor.run {
                isProcessingPayment = false
                if let paymentError = error as? PaymentError,
                   case .paidButServerError = paymentError {
                    // Apple 已扣款，但后端验证/任务创建失败，进入失败结果页联系客服
                    navigateToFailureResult = true
                } else {
                    // Apple 支付阶段失败（未付款成功）
                    errorMessage = error.localizedDescription
                    showError = true
                }
            }
        }
    }
}

// MARK: - 根据绘本获取展示价格（优先 StoreKit Product.displayPrice）
@MainActor
private func displayPrice(for book: Book?) -> String {
    #if targetEnvironment(simulator)
    // 模拟器统一显示中国区价格，避免沙盒账号地区不同导致截图价格不一致
    return "¥3.0"
    #else
    guard let book = book else { return "¥3.0" }
    if let displayPrice = PaymentService.shared.product(for: book.bookId)?.displayPrice {
        return displayPrice
    }
    return "¥\(String(format: "%.1f", book.price))"
    #endif
}

#if canImport(UIKit)
private func createPlaceholderImage() -> UIImage {
    let size = CGSize(width: 200, height: 200)
    UIGraphicsBeginImageContextWithOptions(size, false, 0)
    defer { UIGraphicsEndImageContext() }

    let context = UIGraphicsGetCurrentContext()!
    context.setFillColor(UIColor(red: 0.95, green: 0.55, blue: 0.16, alpha: 1.0).cgColor)
    context.fill(CGRect(origin: .zero, size: size))

    let icon = UIImage(systemName: "face.smiling.fill")!
    let iconSize = CGSize(width: 80, height: 80)
    let iconRect = CGRect(
        x: (size.width - iconSize.width) / 2,
        y: (size.height - iconSize.height) / 2,
        width: iconSize.width,
        height: iconSize.height
    )
    icon.draw(in: iconRect)

    return UIGraphicsGetImageFromCurrentImageContext()!
}
#endif

// MARK: - 打开实体书微店
private func openPhysicalBookStore() {
    let storeURL = URL(string: "https://weidian.com/?userid=1868613735")!

    #if os(iOS)
    UIApplication.shared.open(storeURL)
    #endif
}

// MARK: - 部分圆角形状（用于示例标签）
struct PartialRoundedRectangle: Shape {
    let cornerRadius: CGFloat
    let corners: UIRectCorner

    func path(in rect: CGRect) -> Path {
        let path = UIBezierPath(
            roundedRect: rect,
            byRoundingCorners: corners,
            cornerRadii: CGSize(width: cornerRadius, height: cornerRadius)
        )
        return Path(path.cgPath)
    }
}

// MARK: - Preview
struct HomeView_Previews: PreviewProvider {
    static var previews: some View {
        NavigationStack {
            HomeView()
        }
    }
}