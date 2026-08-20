import SwiftUI
#if canImport(UIKit)
import UIKit
#endif
#if canImport(Network)
import Network
#endif

// MARK: - 生成中页面（接入真实任务轮询）
struct GeneratingView: View {
    let book: Book
    let order: BackendOrder
    /// 是否为恢复场景（杀端后重启进入）。true 时进度从合理基准值开始，避免视觉倒退
    var isRestored: Bool = false

    @StateObject private var statusManager = OrderStatusManager.shared
    @State private var navigateToComplete = false
    @State private var navigateToFailureResult = false
    @State private var statusText = String(localized: "绘本创作中")
    @State private var remainingSeconds = 60
    @State private var timer: Timer?
    @State private var showToast = false
    @State private var toastMessage: String? = nil
    @State private var failureErrorMessage: String? = nil
    @State private var downloadTask: Task<Void, Never>?
    @State private var isFinalizing = false
    @State private var finalizingProgress = 0
    @State private var finalizingTimer: Timer?
    @State private var isDownloadPaused = false
    @State private var pollingProgress: Double = 0           // AI 生图阶段前端匀速展示进度（0~89）
    @State private var pollingProgressTimer: Timer?
    @State private var isPollingPaused = false               // AI 生图阶段是否因网络异常暂停
    @State private var isWaitingRetry = false          // 是否处于重试等待中
    @State private var showManualRetryButton = false   // 整图自动重试耗尽后，展示「重新下载」按钮交给用户
    @State private var isVerifyingFailure = false       // 是否正在核实失败（查订单状态，防重复触发）
    @State private var failureVerifyTask: Task<Void, Never>?  // 核实失败状态的任务句柄，用于页面消失时取消
    @State private var networkRecoveredContinuation: CheckedContinuation<Void, Never>?  // 网络恢复时打断等待
    @State private var networkMonitor: NWPathMonitor?
    @State private var networkMonitorQueue: DispatchQueue?
    // MARK: - 生成耗时诊断日志字段
    @State private var generationStartTime: Date? = nil
    @State private var reached89Time: Date? = nil
    @State private var completedTime: Date? = nil
    // 当前轮询会话 ID，用于过滤只属于自己的超时信号，避免单例竞态
    @State private var pollingSessionId: UUID? = nil
    #if canImport(UIKit)
    @State private var preloadedImage: UIImage? = nil
    #endif
    @Environment(\.dismiss) private var dismiss
    @Environment(\.navPath) private var navPath

    var body: some View {
        ZStack {
            Color(hex: "#FFF9F2").ignoresSafeArea()

            VStack(spacing: 0) {
                Spacer()

                // 中间内容
                contentSection

                Spacer()

                // 底部插画
                bottomIllustration
                    .padding(.bottom, 24)
            }

            // 网络异常底部 Toast
            networkToast
        }
        .navigationTitle("")
        .navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(true)
        // 顶部导航标题已移除（中英文都不显示，页面内大标题已足够表达状态）
        .navigationDestination(isPresented: $navigateToComplete) {
            #if canImport(UIKit)
            CompleteView(book: book, order: order, task: statusManager.currentTask, preloadedImage: preloadedImage)
            #else
            CompleteView(book: book, order: order, task: statusManager.currentTask, preloadedImage: nil)
            #endif
        }
        .navigationDestination(isPresented: $navigateToFailureResult) {
            FailureResultView(book: book, order: order.updatingStatus(to: "FAILED"), taskErrorMessage: failureErrorMessage)
        }
        .onAppear {
            // 进入生成页时强制重置超时和失败状态，防止上次残留的状态立即触发错误路径
            statusManager.isTimeout = false
            statusManager.pollingFailureCount = 0
            // 记录生成开始时间，用于诊断 0→89%→COMPLETED 各阶段耗时
            generationStartTime = Date()
            reached89Time = nil
            completedTime = nil
            persistOrderAsGenerating()
            print("[生成页] onAppear orderId=\(order.id), isRestored=\(isRestored), 当前订单状态=\(order.status)")
            startGeneration()
        }
        .onDisappear {
            timer?.invalidate()
            finalizingTimer?.invalidate()
            pollingProgressTimer?.invalidate()
            statusManager.stopPolling()
            statusManager.isTimeout = false          // 清除超时状态，防止下次进入时立即触发
            statusManager.isTimeoutPaused = false    // 清除断网暂停标志，避免泄漏到下次
            statusManager.pollingFailureCount = 0    // 清除网络失败计数
            // 清空当前会话 ID，避免旧页面的监听器误响应
            pollingSessionId = nil
            downloadTask?.cancel()
            failureVerifyTask?.cancel()
            isVerifyingFailure = false
            // 释放可能挂起的重试等待，避免 continuation 泄漏
            networkRecoveredContinuation?.resume()
            networkRecoveredContinuation = nil
            stopNetworkMonitoring()
        }
    }

    private var contentSection: some View {
        VStack(spacing: 24) {
            // 大圆环进度
            ZStack {
                Circle()
                    .stroke(Color(hex: "#F0E8DE"), lineWidth: 10)
                    .frame(width: 180, height: 180)

                Circle()
                    .trim(from: 0, to: progressValue)
                    .stroke(Color(hex: "#F28C28"), style: StrokeStyle(lineWidth: 10, lineCap: .round))
                    .frame(width: 180, height: 180)
                    .rotationEffect(.degrees(-90))
                    .animation(.easeInOut(duration: 0.3), value: progressValue)

                VStack(spacing: 2) {
                    Text("\(Int(progressValue * 100))%")
                        .font(.system(size: 40, weight: .bold))
                        .foregroundColor(Color(hex: "#F28C28"))
                }
            }
            .frame(height: 200)

            // 状态文字
            Text(displayedStatusText)
                .font(.system(size: 28, weight: .bold))
                .foregroundColor(Color(hex: "#222222"))
                // 小屏一行放不下时换行并居中对齐（而非默认左对齐）
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                .contentTransition(.opacity)
                .animation(.easeInOut(duration: 0.35), value: displayedStatusText)

            // 提示文案
            subtitleText
                .font(.system(size: 14))
                .foregroundColor(Color(hex: "#666666"))
                .multilineTextAlignment(.center)
                .lineSpacing(4)
                // 防止「重新下载」按钮出现时副标题第二行被布局压缩截断
                .fixedSize(horizontal: false, vertical: true)

            // 下载自动重试耗尽后的手动出口：绘本已生成完成，只是下载受阻，
            // 不能无限自动重试把用户卡死在本页（审核卡 90% 被拒的教训）
            if showManualRetryButton {
                Button(action: manualRetryDownload) {
                    Text("重新下载")
                        .font(.system(size: 16, weight: .bold))
                        .foregroundColor(.white)
                        .frame(width: 160, height: 44)
                        .background(Color(hex: "#F28C28"))
                        .clipShape(Capsule())
                }
                .transition(.opacity)
            }
        }
        .padding(.horizontal, 24)
    }

    // 副标题文案：仅高亮品牌色加粗「1-5分钟」
    private var subtitleText: Text {
        let base = Text("预计共需要")
            .foregroundColor(Color(hex: "#666666"))
        let highlight = Text("1-5分钟")
            .foregroundColor(Color(hex: "#F28C28"))
            .font(.system(size: 14, weight: .bold))
        let trailing = Text("即可获得专属绘本\n请不要关闭页面，避免生成中断～")
            .foregroundColor(Color(hex: "#666666"))

        return base + highlight + trailing
    }

    // MARK: - AI 生图阶段轮播文案（3 本绘本通用，随进度切换，避免约 90 秒只显示同一句话）
    /// 文案不提具体道具/职业/身体部位，对 self_intro / dream_job / color_recognition 全部成立；
    /// 且不提宝宝/宝贝等对象词（2.3.8 审核红线），中文≤9字、英文一行可完整展示
    private var stageStatusText: String {
        switch pollingProgress {
        case ..<25:
            return String(localized: "正在绘制专属形象")
        case 25..<50:
            return String(localized: "正在描绘可爱瞬间")
        case 50..<75:
            return String(localized: "正在涂上温暖色彩")
        default:
            return String(localized: "马上就好")
        }
    }

    /// 是否处于 AI 生图阶段（RUNNING 且未进入整理/完成/失败页）
    private var isAIGeneratingStage: Bool {
        guard !isFinalizing, !navigateToComplete, !navigateToFailureResult else { return false }
        return statusManager.currentTask?.status == "RUNNING"
    }

    /// 实际展示的状态文字：AI 生图阶段按进度轮播，其余阶段（排队/重试/整理/完成）用状态文案
    private var displayedStatusText: String {
        isAIGeneratingStage ? stageStatusText : statusText
    }

    private var bottomIllustration: some View {
        #if os(iOS)
        if let uiImage = UIImage(named: "generating") {
            return AnyView(
                Image(uiImage: uiImage)
                    .resizable()
                    .scaledToFit()
                    .frame(maxWidth: .infinity)
            )
        }
        #else
        if let nsImage = NSImage(named: "generating") {
            return AnyView(
                Image(nsImage: nsImage)
                    .resizable()
                    .scaledToFit()
                    .frame(maxWidth: .infinity)
            )
        }
        #endif
        return AnyView(EmptyView())
    }

    // MARK: - 网络异常底部 Toast
    private var networkToast: some View {
        VStack {
            Spacer()
            if showToast, let message = toastMessage {
                Text(message)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundColor(.white)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 10)
                    .background(Color.black.opacity(0.85))
                    .cornerRadius(999)
                    .padding(.bottom, 24)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.easeInOut(duration: 0.25), value: showToast)
    }

    // MARK: - 显示 Toast
    private func showNetworkToast(_ message: String) {
        toastMessage = message
        showToast = true
    }

    // MARK: - 隐藏 Toast
    private func hideNetworkToast() {
        showToast = false
    }

    // 计算进度值
    private var progressValue: Double {
        // 绘本已生成完成，准备进入完成页，立刻显示 100%
        if navigateToComplete {
            return 1.0
        }
        if isFinalizing {
            // 整理阶段：finalizingProgress 0→100 线性映射到 90%→100%
            // 下载进行中定时器最多走到 99，下载成功后再平滑补到 100
            return 0.9 + Double(finalizingProgress) / 100.0 * 0.1
        }
        if statusManager.currentTask != nil {
            // AI 生图阶段：展示进度统一以 pollingProgress 为准（封顶 89%）。
            // 后端真实进度只作为「地板」抬升 pollingProgress（见 liftPollingProgressFloor），
            // 定时器则在此基础上持续匀速往上爬，避免死卡在后端返回的 30%。
            // 剩余 90%→100% 留给整理/下载阶段。
            return min(0.89, pollingProgress / 100.0)
        }
        return 0.0
    }

    // MARK: - 启动整理阶段进度动画（从当前进度继续匀速走到 99%）
    private func startFinalizingProgressAnimation() {
        finalizingTimer?.invalidate()

        // 整理阶段预计最多 30 秒，从当前进度匀速走到 99%
        let totalDuration: TimeInterval = 30
        let interval: TimeInterval = 0.5
        let stepCount = Int(totalDuration / interval)
        let stepValue = 100 / Double(stepCount)

        finalizingTimer = Timer.scheduledTimer(withTimeInterval: interval, repeats: true) { _ in
            // 只在下载进行中才推进进度；暂停或已完成时不动
            guard !self.isDownloadPaused, !self.navigateToComplete else { return }
            if self.finalizingProgress < 99 {
                self.finalizingProgress = min(99, self.finalizingProgress + Int(stepValue))
            }
        }
    }

    // MARK: - 暂停整理阶段进度动画（进度停在当前位置）
    private func pauseFinalizingProgressAnimation() {
        isDownloadPaused = true
    }

    // MARK: - 恢复整理阶段进度动画（从当前进度继续）
    private func resumeFinalizingProgressAnimation() {
        isDownloadPaused = false
    }

    // MARK: - 停止整理阶段进度动画
    private func stopFinalizingProgressAnimation() {
        finalizingTimer?.invalidate()
        finalizingTimer = nil
    }

    // MARK: - 启动 AI 生图阶段进度动画（匀速缓慢爬升到 89%）
    /// 真实 AI 生图较慢，后端进度会长时间停在 30% 左右，这里让前端进度匀速自增，
    /// 避免进度条死卡。逻辑与整理阶段一致：网络异常时暂停，网络恢复后继续。
    /// 体验映射：0%=未创建 10%=已创建/排队/已提交 10%~89%=真实生图过程。
    private func startPollingProgressAnimation() {
        pollingProgressTimer?.invalidate()

        // 10% → 89% 这段代表真实 AI 生图过程，实测约 75~88 秒（均值 ~82 秒）。
        // 把这段匀速爬升拉长到 180 秒，让生图完成时进度通常还在爬升途中，
        // 避免过早卡在 89%；同时 0%→10% 的任务创建阶段留给用户可见的启动过程。
        let totalDuration: TimeInterval = 180
        let interval: TimeInterval = 0.5
        let stepCount = Int(totalDuration / interval)
        let stepValue = 79 / Double(stepCount) // 89 - 10 = 79

        pollingProgressTimer = Timer.scheduledTimer(withTimeInterval: interval, repeats: true) { _ in
            // 进入整理阶段/已完成/暂停时不推进
            guard !self.isFinalizing, !self.navigateToComplete, !self.isPollingPaused else { return }
            if self.pollingProgress < 89 {
                self.pollingProgress = min(89, self.pollingProgress + stepValue)
                // 记录首次到达 89% 的时间，用于诊断卡在 89% 的等待时长
                if self.reached89Time == nil && self.pollingProgress >= 89 {
                    self.reached89Time = Date()
                    let elapsed = self.generationStartTime.map { Date().timeIntervalSince($0) } ?? 0
                    print("[生成耗时] 进度到达 89%，自进入生成页已耗时 \(String(format: "%.1f", elapsed)) 秒")
                }
            }
        }
    }

    // MARK: - 暂停 AI 生图阶段进度动画（网络异常时，进度停在当前位置）
    private func pausePollingProgressAnimation() {
        isPollingPaused = true
    }

    // MARK: - 恢复 AI 生图阶段进度动画（网络恢复后从当前进度继续）
    private func resumePollingProgressAnimation() {
        isPollingPaused = false
    }

    // MARK: - 停止 AI 生图阶段进度动画
    private func stopPollingProgressAnimation() {
        pollingProgressTimer?.invalidate()
        pollingProgressTimer = nil
    }

    // MARK: - 用后端真实进度抬升前端展示进度地板
    /// 前端展示进度（pollingProgress）只增不减：后端进度更高时把它抬到后端值，
    /// 使定时器从后端进度继续往上爬，避免死卡；封顶 89%，剩余留给整理阶段。
    /// 注意：后端原以 30% 作为任务启动基准，现统一映射为 10%。
    private func liftPollingProgressFloor(to backendProgress: Int) {
        let mapped = mapBackendProgressToFrontend(backendProgress)
        let floor = min(89, Double(mapped))
        if pollingProgress < floor {
            print("[生成页-进度] 后端进度 \(backendProgress)% 映射为前端 \(mapped)%，抬升地板从 \(String(format: "%.1f", pollingProgress))% 到 \(String(format: "%.1f", floor))%")
            pollingProgress = floor
        }
    }

    // MARK: - 后端进度映射到前端展示进度
    /// 后端 0%=未创建，30%=已创建/排队/已提交，30%~100%=生图过程。
    /// 前端 0%=未创建，10%=已创建/排队/已提交，10%~89%=生图过程。
    private func mapBackendProgressToFrontend(_ backendProgress: Int) -> Int {
        if backendProgress <= 0 { return 0 }
        if backendProgress <= 30 { return 10 }
        // 后端 30~100 线性映射到前端 10~89
        let mapped = 10 + Int(Double(backendProgress - 30) / 70.0 * 79.0)
        return min(89, max(10, mapped))
    }

    // MARK: - 进入生成页时持久化订单为 GENERATING
    private func persistOrderAsGenerating() {
        let generatingOrder = order.updatingStatus(to: "GENERATING")
        OrderStatusManager.shared.currentOrder = generatingOrder
        OrderStatusManager.shared.saveCurrentOrder(generatingOrder)
    }

    private func startGeneration() {
        // 开始倒计时
        remainingSeconds = 60
        timer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { _ in
            if remainingSeconds > 0 {
                remainingSeconds -= 1
            }
        }

        // 模拟器环境：模拟生成过程，5秒后自动完成并保存绘本
        #if targetEnvironment(simulator)
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) {
            statusText = String(localized: "生成完成！")
            timer?.invalidate()
            Task {
                await self.saveSimulatedGeneratedBook()
            }
        }
        #else
        // 真机环境：开始轮询任务状态
        // 记录当前会话 ID，用于过滤只属于自己的超时信号
        let sessionId = statusManager.startPolling(orderId: order.id)
        pollingSessionId = sessionId
        print("[生成页] 当前轮询会话 sessionId=\(sessionId.uuidString.prefix(8))")
        // 恢复场景：进度从后端已知进度或合理基准值（10%）开始，避免视觉倒退
        if isRestored {
            let backendProgress = statusManager.currentTask?.progress ?? 10
            pollingProgress = Double(min(89, backendProgress))
        }
        // 启动 AI 生图阶段进度动画（匀速爬升到 89%，避免进度条死卡在后端 30%）
        startPollingProgressAnimation()
        #if canImport(Network)
        startNetworkMonitoring()
        #endif

        // 监听任务状态变化：每次 currentTask 更新时触发检查
        // 注意：startPolling 会把 currentTask 清空，不需要也不应该在此处立即调用 checkTaskStatus()，
        // 避免读到上次遗留的旧 task 状态误触发失败/完成流程。
        Task {
            for await _ in statusManager.$currentTask.values {
                await MainActor.run {
                    // 只有当前会话的 task 更新才响应
                    guard self.pollingSessionId == sessionId else {
                        print("[生成页-状态] 收到非当前会话的 task 更新，忽略")
                        return
                    }
                    self.checkTaskStatus()
                }
            }
        }

        // 监听轮询失败次数变化，用于网络异常 Toast
        Task {
            for await _ in statusManager.$pollingFailureCount.values {
                await MainActor.run {
                    guard self.pollingSessionId == sessionId else { return }
                    self.updateNetworkToast()
                }
            }
        }

        // 监听超时状态
        // 保护条件：isPolling == false 说明是 timeoutTask 真实触发的超时（timeoutTask 触发时会先把 isPolling 设为 false）；
        // isPolling == true 说明是监听器建立前的残留值 emit，或其他路径误触发，直接忽略，避免竞态跳失败页。
        Task {
            for await isTimeout in statusManager.$isTimeout.values {
                if isTimeout && !statusManager.isPolling {
                    await MainActor.run {
                        // 消费式处理：只处理当前会话且未被消费过的超时
                        guard self.pollingSessionId == sessionId else {
                            print("[生成页-超时] 收到非当前会话的超时信号，忽略")
                            return
                        }
                        let consumed = statusManager.consumeTimeout(sessionId: sessionId)
                        if consumed {
                            print("[生成页-超时] 消费当前会话超时信号，触发 handleTimeout")
                            self.handleTimeout()
                        } else {
                            print("[生成页-超时] 超时信号已被消费或非当前会话，忽略")
                        }
                    }
                }
            }
        }
        #endif
    }

    // MARK: - 网络异常 Toast 更新
    private func updateNetworkToast() {
        guard !isFinalizing else {
            hideNetworkToast()
            return
        }

        guard statusManager.isPolling else {
            hideNetworkToast()
            return
        }

        if statusManager.pollingFailureCount >= 3 {
            showNetworkToast(String(localized: "网络连接异常，请检查网络后重试"))
            // 网络异常：暂停 AI 生图阶段进度，停在当前位置
            pausePollingProgressAnimation()
        } else if statusManager.pollingFailureCount > 0 {
            showNetworkToast(String(localized: "网络开小差了，正在重试…"))
            pausePollingProgressAnimation()
        } else {
            hideNetworkToast()
            // 网络恢复/轮询正常：继续推进 AI 生图阶段进度
            resumePollingProgressAnimation()
        }
    }

    #if canImport(Network)
    // MARK: - 监听网络状态变化：断网时主动暂停并提示，恢复时隐藏提示并继续
    // 关键：URLSession 配置了 waitsForConnectivity=true，断网（飞行模式等）时请求
    // 不会立即抛错、而是一直挂起，导致 pollingFailureCount 永远不增加——依赖它的
    // toast 与进度暂停逻辑全部失效，进度会一路爬到 89% 封顶死等，最终误触发 5 分钟超时。
    // 因此断网感知必须由 NWPathMonitor 主动驱动，而不能只依赖轮询失败计数。
    // 注意：真机后端为公网地址，NWPathMonitor 只能判断"有没有网络接口"，
    // 不能保证一定能连上后端。它作为"断网/恢复"的主信号，能否成功仍由请求结果决定。
    private func startNetworkMonitoring() {
        guard networkMonitor == nil else { return }
        let monitor = NWPathMonitor()
        let queue = DispatchQueue(label: "com.babybook.networkmonitor")
        monitor.pathUpdateHandler = { path in
            let isConnected = path.status == .satisfied
            Task { @MainActor in
                if isConnected {
                    self.handleNetworkRecovered()
                } else {
                    self.handleNetworkLost()
                }
            }
        }
        monitor.start(queue: queue)
        networkMonitor = monitor
        networkMonitorQueue = queue
    }

    // MARK: - 网络断开（飞行模式等）：暂停进度与总超时计时，主动提示
    @MainActor
    private func handleNetworkLost() {
        // 整理/下载阶段的断网由各自的重试逻辑处理，这里只管 AI 生图轮询阶段
        guard !isFinalizing, !navigateToComplete, !navigateToFailureResult else { return }
        let progress = Int(progressValue * 100)
        print("[生成页-网络] 网络断开，暂停计时与进度 progress=\(progress)%, isTimeoutPaused=true")
        // 暂停总超时计时，避免把断网等待误判为生成超时
        statusManager.isTimeoutPaused = true
        // 暂停前端匀速进度，停在当前位置
        pausePollingProgressAnimation()
        showNetworkToast(String(localized: "网络连接异常，请检查网络后重试"))
    }

    // MARK: - 网络恢复：恢复计时与进度，隐藏提示，并确保轮询在运行
    @MainActor
    private func handleNetworkRecovered() {
        let progress = Int(progressValue * 100)
        print("[生成页-网络] 网络恢复，当前进度=\(progress)%, isPolling=\(statusManager.isPolling), isTimeoutPaused=\(statusManager.isTimeoutPaused)")
        // 恢复总超时计时
        statusManager.isTimeoutPaused = false
        hideNetworkToast()
        // 整理阶段若正处于重试等待中，立刻打断等待，尽早发起下载
        if isWaitingRetry {
            print("[生成页-网络] 整理阶段处于重试等待，立即打断")
            resumeRetryWaitImmediately()
            return
        }
        // 自动重试已耗尽、等待手动重试时：网络恢复即自动重新下载，无需用户再点
        if showManualRetryButton {
            print("[生成页-网络] 网络恢复，自动重新发起下载")
            manualRetryDownload()
            return
        }
        // AI 生图阶段：恢复匀速进度，并确保轮询仍在运行（断网期间挂起的请求可能已被系统丢弃）
        guard !isFinalizing, !navigateToComplete, !navigateToFailureResult else { return }
        resumePollingProgressAnimation()
        if !statusManager.isPolling {
            print("[生成页-网络] 轮询已停止，重新启动轮询")
            statusManager.startPolling(orderId: order.id)
        }
    }

    // MARK: - 立刻结束当前重试等待（网络恢复时调用）
    private func resumeRetryWaitImmediately() {
        networkRecoveredContinuation?.resume()
        networkRecoveredContinuation = nil
    }

    private func stopNetworkMonitoring() {
        networkMonitor?.cancel()
        networkMonitor = nil
        networkMonitorQueue = nil
    }
    #endif

    private func handleTimeout() {
        let progress = Int(progressValue * 100)
        print("[生成页-超时] 触发 handleTimeout progress=\(progress)%, isFinalizing=\(isFinalizing), navigateToComplete=\(navigateToComplete), navigateToFailureResult=\(navigateToFailureResult)")
        // 双重保护：整理阶段或已跳转完成页时，超时事件属于过期信号，直接忽略
        guard !isFinalizing, !navigateToComplete, !navigateToFailureResult else {
            print("[生成页-超时] 已处于非轮询阶段或已跳转，忽略本次超时")
            return
        }
        timer?.invalidate()
        statusManager.stopPolling()
        stopPollingProgressAnimation()
        showToast = false
        failureErrorMessage = String(localized: "生成超时，请检查网络后重试")
        navigateToFailureResult = true
    }

    private func checkTaskStatus() {
        guard let task = statusManager.currentTask else {
            print("[生成页-状态] currentTask 为空，跳过检查")
            return
        }

        print("[生成页-状态] 收到任务状态 status=\(task.status), progress=\(task.progress), orderId=\(task.orderId)")
        switch task.status {
        case "COMPLETED":
            guard !isFinalizing else {
                print("[生成页-状态] COMPLETED 但已在整理阶段，忽略")
                return
            }
            // 记录后端任务变为 COMPLETED 的时间，并打印全程耗时与 89% 等待时长
            completedTime = Date()
            if let start = generationStartTime {
                let total = Date().timeIntervalSince(start)
                if let reached89 = reached89Time {
                    let stuckAt89 = Date().timeIntervalSince(reached89)
                    print("[生成耗时] 后端任务 COMPLETED，总耗时 \(String(format: "%.1f", total)) 秒，其中卡在 89% 等待 \(String(format: "%.1f", stuckAt89)) 秒")
                } else {
                    print("[生成耗时] 后端任务 COMPLETED，总耗时 \(String(format: "%.1f", total)) 秒，未到达 89%")
                }
            }
            statusText = String(localized: "创作完成 正在呈现")
            timer?.invalidate()
            statusManager.stopPolling()
            hideNetworkToast()
            resetPollingFailureState()
            // 停止 AI 生图阶段动画，切换到整理/下载阶段（90%→100%）
            stopPollingProgressAnimation()
            isFinalizing = true
            finalizingProgress = 0
            isDownloadPaused = false
            startFinalizingProgressAnimation()
            // 生成完成，自动保存绘本到本地并预加载
            downloadTask = Task {
                await processCompletedTask()
            }
        case "FAILED":
            // 任务失败不代表最终失败：后端会对失败任务自动重试最多 2 次，
            // 此时任务(task)是 FAILED，但订单(order)仍保持 GENERATING。
            // 因此必须以订单状态为准：订单已 FAILED 才是真正的最终失败，
            // 否则说明后端还在自动重试，应继续留在生成中页轮询等待。
            print("[生成页-状态] 任务状态 FAILED，开始核实订单最终状态")
            handleTaskFailed(task: task)
        case "RUNNING":
            statusText = String(localized: "绘本创作中")
            // 用后端真实进度抬升前端进度地板（前端只会更高，不会被拉低）
            liftPollingProgressFloor(to: task.progress)
        case "PENDING":
            statusText = String(localized: "排队中，即将开始")
            liftPollingProgressFloor(to: task.progress)
        default:
            print("[生成页-状态] 未知任务状态: \(task.status)")
            break
        }
    }

    // MARK: - 任务失败处理：核实订单状态，区分「最终失败」与「等待自动重试」
    /// 后端失败任务会自动重试最多 2 次：任务(task)=FAILED 期间，订单(order)仍可能是 GENERATING。
    /// 因此收到 task=FAILED 时先查一次订单状态：
    /// - 订单已 FAILED → 真正的最终失败，跳失败结果页
    /// - 订单仍 GENERATING → 后端还在重试，留在生成中页继续轮询等待
    /// - 查询失败（如断网）→ 保守起见继续轮询，不误跳失败页
    private func handleTaskFailed(task: BackendTask) {
        // 防止轮询期间 task 持续为 FAILED 反复触发
        guard !isVerifyingFailure else { return }
        isVerifyingFailure = true

        failureVerifyTask = Task {
            guard !Task.isCancelled else { return }
            let orderStatus: String
            do {
                let latestOrder = try await NetworkService.shared.getOrder(orderId: order.id)
                orderStatus = latestOrder.status
            } catch {
                print("核实订单状态失败，继续轮询等待重试: \(error)")
                // 网络异常查不到订单：不跳失败页，稍后恢复轮询等待后续状态
                await resumePollingAfterRetryDelay()
                return
            }

            await MainActor.run {
                if orderStatus == "FAILED" {
                    // 订单确认最终失败，跳失败结果页
                    statusText = String(localized: "生成失败")
                    timer?.invalidate()
                    statusManager.stopPolling()
                    stopPollingProgressAnimation()
                    hideNetworkToast()
                    failureErrorMessage = task.errorMessage
                    navigateToFailureResult = true
                }
            }

            if orderStatus != "FAILED" {
                // 订单仍在生成中（后端每 2 分钟自动重试一次），留在本页，
                // 延迟后恢复轮询等待，避免任务仍为 FAILED 时高频重复请求
                await MainActor.run { statusText = String(localized: "正在重新生成") }
                await resumePollingAfterRetryDelay()
            }
        }
    }

    // MARK: - 延迟后恢复轮询（用于任务失败但订单仍在自动重试的等待）
    /// 后端失败任务重试间隔为 2 分钟，前端用较短延迟定期复查，
    /// 既能较快感知重试结果，又不会在中间态高频打请求。
    private func resumePollingAfterRetryDelay() async {
        try? await Task.sleep(nanoseconds: 5_000_000_000) // 5 秒
        guard !Task.isCancelled else { return }
        await MainActor.run {
            isVerifyingFailure = false
            if !statusManager.isPolling {
                statusManager.startPolling(orderId: order.id)
            }
        }
    }

    // MARK: - 清除轮询阶段的网络异常提示状态
    private func resetPollingFailureState() {
        statusManager.pollingFailureCount = 0
        statusManager.isTimeout = false
    }

    // MARK: - 整图下载（单次尝试）
    /// 优先 fullImageUrl（设计稿合成整图，展示用），回退 resultUrl（兼容旧后端）。
    private func downloadFullImage(task: BackendTask) async throws -> Data {
        guard let fullUrl = task.fullImageUrl ?? task.resultUrl else {
            throw NSError(domain: "BabyBook", code: -1, userInfo: [NSLocalizedDescriptionKey: String(localized: "任务结果为空")])
        }
        return try await NetworkService.shared.downloadFile(from: fullUrl)
    }

    // MARK: - 整图下载（自动重试有上限，耗尽后交还用户手动重试）
    /// 返回 nil 表示自动重试耗尽或已取消：耗尽时已切换为手动重试状态，流程不再自动推进。
    /// 绘本在后端已生成完成，下载受阻只是网络问题——不能无限自动重试把用户卡死在 90%
    ///（审核被拒根因），也不能跳「生成失败」页误导用户；耗尽后停在本页展示「重新下载」
    /// 按钮，网络恢复时也会自动重新下载。
    private func downloadFullImageWithAutoRetry(task: BackendTask) async -> Data? {
        // 3 次足以覆盖瞬时抖动（电梯/Wi-Fi 切换多在 1~2 次内恢复），再多次也极少救得回；
        // 快速失败（服务器错误/拒连/DNS）约 15 秒出手动按钮，
        // 全丢包黑洞的最坏情况约 3 分钟（3×60s 请求超时 + 2+4s 间隔）
        let maxAttempts = 3
        let retryIntervals: [UInt64] = [2, 4, 6].map { $0 * 1_000_000_000 }

        for attempt in 1...maxAttempts {
            guard !Task.isCancelled else { return nil }
            do {
                let data = try await downloadFullImage(task: task)
                await MainActor.run {
                    resumeFinalizingProgressAnimation()
                    hideNetworkToast()
                }
                print("[生成页-下载] 整图下载成功（第 \(attempt)/\(maxAttempts) 次尝试），\(data.count) bytes")
                return data
            } catch {
                guard !Task.isCancelled else { return nil }
                print("[生成页-下载] 整图第 \(attempt)/\(maxAttempts) 次下载失败: \(error)")
                if attempt == maxAttempts { break }
                await MainActor.run {
                    pauseFinalizingProgressAnimation()
                    statusText = String(localized: "创作完成 正在呈现")
                    showNetworkToast(String(localized: "网络开小差了，正在重试..."))
                }
                // 等待递增间隔（若期间网络恢复，会被立刻打断，尽早重试）
                await waitForRetry(nanoseconds: retryIntervals[min(attempt - 1, retryIntervals.count - 1)])
            }
        }

        await MainActor.run {
            guard !navigateToComplete else { return }
            pauseFinalizingProgressAnimation()
            showNetworkToast(String(localized: "下载持续失败，请检查网络后点击重试"))
            showManualRetryButton = true
            print("[生成页-下载] 整图自动重试 \(maxAttempts) 次全部失败，切换为手动重试")
        }
        return nil
    }

    // MARK: - 页图下载（两轮尝试，仍失败则降级整图均分，绝不阻塞完成流程）
    /// 页图仅用于 PDF 排版增强；慢链路下允许放弃页图，回退为「只用整图、PDF 本地均分切 9 页」。
    /// 这样完成流程最多只依赖 1 张整图（约 2MB）能传完，而不是 10 个请求全部成功。
    private func downloadPageImagesWithFallback(task: BackendTask) async -> [Data] {
        guard let pageUrls = task.pageUrls, pageUrls.count == 9 else {
            print("[生成页-下载] 无 pageUrls（旧后端/旧数据），PDF 将回退均分切整图")
            return []
        }
        for round in 1...2 {
            guard !Task.isCancelled else { return [] }
            do {
                let images = try await downloadPageImages(pageUrls: pageUrls)
                print("[生成页-下载] 9 张页图下载成功（第 \(round)/2 轮）")
                return images
            } catch {
                guard !Task.isCancelled else { return [] }
                print("[生成页-下载] 页图第 \(round)/2 轮下载失败: \(error)")
                if round < 2 {
                    await waitForRetry(nanoseconds: 3_000_000_000)
                }
            }
        }
        print("[生成页-下载] 页图两轮均失败，降级为整图均分切 9 页完成流程")
        return []
    }

    // MARK: - 页图限流并发下载（3 张一组，避免 9 路并发在慢链路下互相拖垮带宽）
    private func downloadPageImages(pageUrls: [String]) async throws -> [Data] {
        var results = [Data?](repeating: nil, count: pageUrls.count)
        let batchSize = 3
        var batchStart = 0
        while batchStart < pageUrls.count {
            let batchEnd = min(batchStart + batchSize, pageUrls.count)
            try await withThrowingTaskGroup(of: (Int, Data).self) { group in
                for index in batchStart..<batchEnd {
                    group.addTask {
                        let data = try await NetworkService.shared.downloadFile(from: pageUrls[index])
                        return (index, data)
                    }
                }
                for try await (index, data) in group {
                    results[index] = data
                }
            }
            batchStart = batchEnd
        }
        // 任一张失败时 taskGroup 已抛错，能走到这里理论上全部成功；数量兜底校验防万一
        let completed = results.compactMap { $0 }
        guard completed.count == pageUrls.count else { throw APIError.noData }
        return completed
    }

    // MARK: - 生成完成后处理：下载、保存、预加载、跳转
    private func processCompletedTask() async {
        guard !Task.isCancelled else { return }
        guard let task = statusManager.currentTask,
              (task.fullImageUrl ?? task.resultUrl) != nil else {
            await MainActor.run {
                failureErrorMessage = String(localized: "任务结果为空")
                navigateToFailureResult = true
            }
            return
        }

        await MainActor.run {
            statusText = String(localized: "创作完成 正在呈现")
        }

        // 整图必须成功（无降级）：自动重试耗尽则已转为手动重试状态，本函数不再推进
        guard let imageData = await downloadFullImageWithAutoRetry(task: task) else { return }
        guard !Task.isCancelled else { return }

        // 页图是 PDF 排版增强项：两轮尝试仍失败则降级为整图均分，不阻塞完成流程
        let pageImages = await downloadPageImagesWithFallback(task: task)
        guard !Task.isCancelled else { return }

        await finishWithDownloadedArtifacts(imageData: imageData, pageImages: pageImages, task: task)
    }

    // MARK: - 下载完成后的保存、预加载与跳转
    private func finishWithDownloadedArtifacts(imageData: Data, pageImages: [Data], task: BackendTask) async {
        do {
            try writeGeneratedBook(imageData: imageData, pageImages: pageImages, createTime: parseISODate(task.updatedAt))
        } catch {
            // 本地写盘失败重试无意义，直接进失败页（与网络下载失败区分，便于定位）
            print("[生成页-下载] 写入本地失败: \(error)")
            await MainActor.run {
                failureErrorMessage = String(localized: "保存绘本到本地失败，请重试")
                navigateToFailureResult = true
                hideNetworkToast()
            }
            return
        }

        #if canImport(UIKit)
        let preloaded = UIImage(data: imageData)
        print("[生成页-下载] 图片预加载结果: \(preloaded == nil ? "失败" : "成功")")
        #else
        let preloaded: UIImage? = nil
        #endif

        stopFinalizingProgressAnimation()
        OrderStatusManager.shared.clearSavedOrder()
        await navigateToCompleteWithMinDelay(preloadedImage: preloaded)
    }

    // MARK: - 手动重试下载（自动重试耗尽后由用户点击，或网络恢复时自动触发）
    private func manualRetryDownload() {
        guard showManualRetryButton else { return }
        print("[生成页-下载] 触发手动重新下载")
        showManualRetryButton = false
        hideNetworkToast()
        resumeFinalizingProgressAnimation()
        downloadTask?.cancel()
        downloadTask = Task {
            await processCompletedTask()
        }
    }

    // MARK: - 更新整理阶段进度（带动画）
    private func updateFinalizingProgress(target: Int) async {
        await MainActor.run {
            finalizingProgress = target
        }
        // 给 UI 动画留出时间
        try? await Task.sleep(nanoseconds: 200_000_000)
    }

    // MARK: - 可被网络恢复打断的重试等待
    /// 正常情况下等待 nanoseconds；若期间 NWPathMonitor 检测到网络恢复，则立刻返回。
    /// 两个恢复来源（定时到期 / 网络恢复）通过 MainActor 串行 + continuation 判空，确保只恢复一次。
    private func waitForRetry(nanoseconds: UInt64) async {
        await MainActor.run { isWaitingRetry = true }

        // 定时到期任务：到点后若 continuation 仍在，则由它恢复
        let timeoutTask = Task { @MainActor in
            try? await Task.sleep(nanoseconds: nanoseconds)
            if let c = self.networkRecoveredContinuation {
                self.networkRecoveredContinuation = nil
                c.resume()
            }
        }

        await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
            Task { @MainActor in
                // 保存 continuation，供 monitor（网络恢复）或 timeoutTask（定时到期）恢复
                self.networkRecoveredContinuation = continuation
            }
        }

        timeoutTask.cancel()
        await MainActor.run { isWaitingRetry = false }
    }

    // MARK: - 跳转完成页前的最小延迟等待
    private func navigateToCompleteWithMinDelay(preloadedImage: UIImage?) async {
        guard !Task.isCancelled else { return }

        let startTime = Date()
        let minDisplayDuration: TimeInterval = 0.8

        // 优先使用已预加载图片，否则尝试从本地文件加载
        var loadedImage = preloadedImage
        if loadedImage == nil {
            loadedImage = await loadImageFromLocalFile()
        }

        // 停止匀速定时器，改为平滑地从当前进度补到 100%
        stopFinalizingProgressAnimation()
        await smoothFinishProgressToFull()

        let elapsed = Date().timeIntervalSince(startTime)
        let remaining = max(0, minDisplayDuration - elapsed)

        if remaining > 0 {
            try? await Task.sleep(nanoseconds: UInt64(remaining * 1_000_000_000))
        }

        guard !Task.isCancelled else { return }

        await MainActor.run {
            statusText = String(localized: "生成完成！")
            #if canImport(UIKit)
            self.preloadedImage = loadedImage
            #endif
            self.navigateToComplete = true
        }
    }

    // MARK: - 平滑地把进度从当前值补到 100%
    private func smoothFinishProgressToFull() async {
        // 从当前进度匀速走到 100，总时长约 0.5 秒，避免瞬间跳变
        let stepInterval: UInt64 = 30_000_000  // 30ms 一步
        while finalizingProgress < 100 {
            guard !Task.isCancelled else { return }
            await MainActor.run {
                finalizingProgress = min(100, finalizingProgress + 3)
            }
            try? await Task.sleep(nanoseconds: stepInterval)
        }
    }

    // MARK: - 从本地文件加载图片
    private func loadImageFromLocalFile() async -> UIImage? {
        guard let bookRecord = LocalBookStore.shared.get(orderId: order.id) else { return nil }
        #if canImport(UIKit)
        return UIImage(contentsOfFile: bookRecord.filePath)
        #else
        return nil
        #endif
    }

    // MARK: - 模拟器环境：生成模拟绘本到本地
    private func saveSimulatedGeneratedBook() async {
        // 使用 cover 资源生成模拟绘本图片
        #if canImport(UIKit)
        let coverName: String
        switch book.bookId {
        case "Book002":
            coverName = "cover2"
        case "Book003":
            coverName = "cover3"
        default:
            coverName = "cover1"
        }

        guard let uiImage = UIImage(named: coverName) else {
            print("模拟器保存绘本失败：找不到 cover 图片")
            return
        }

        guard let imageData = uiImage.pngData() else {
            print("模拟器保存绘本失败：无法转换图片数据")
            return
        }

        do {
            try writeGeneratedBook(imageData: imageData, createTime: nil)
            OrderStatusManager.shared.clearSavedOrder()
            isFinalizing = true
            finalizingProgress = 0
            await navigateToCompleteWithMinDelay(preloadedImage: uiImage)
            print("模拟器自动生成绘本保存成功")
        } catch {
            print("模拟器保存绘本失败: \(error)")
            await MainActor.run {
                failureErrorMessage = String(localized: "模拟器保存绘本失败")
                navigateToFailureResult = true
            }
        }
        #endif
    }

    // MARK: - 写入绘本文件和元数据（整图 + 模板 v2 的 9 张页图）
    private func writeGeneratedBook(imageData: Data, pageImages: [Data] = [], createTime: Date?) throws {
        guard let documentsPath = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else {
            throw NSError(domain: "BabyBook", code: -1, userInfo: [NSLocalizedDescriptionKey: "无法获取 Documents 目录"])
        }

        let fileName = "book_\(order.id).png"
        let filePath = documentsPath.appendingPathComponent(fileName)
        try imageData.write(to: filePath)

        // 页图：book_{orderId}_page_{1~9}.png（模板 v2 PDF 用）
        var pagePaths: [String]? = nil
        if pageImages.count == 9 {
            var paths: [String] = []
            for (index, data) in pageImages.enumerated() {
                let pagePath = documentsPath.appendingPathComponent("book_\(order.id)_page_\(index + 1).png")
                try data.write(to: pagePath)
                paths.append(pagePath.path)
            }
            pagePaths = paths
        }

        LocalBookStore.shared.save(
            orderId: order.id,
            bookId: order.bookId,
            bookName: book.name,
            filePath: filePath.path,
            pagePaths: pagePaths,
            createTime: createTime ?? Date()
        )
    }

    private func parseISODate(_ dateString: String?) -> Date? {
        guard let dateString = dateString else { return nil }
        let formatter = ISO8601DateFormatter()
        return formatter.date(from: dateString)
    }
}

// MARK: - Preview
#Preview {
    NavigationStack {
        GeneratingView(
            book: MockService.shared.mockBooks[0],
            order: BackendOrder(
                id: "test-order-id",
                deviceId: "test-device",
                bookId: "Book001",
                bookName: "《这是我》",
                amount: 3.0,
                status: "GENERATING",
                createdAt: "2026-06-23T10:00:00Z",
                updatedAt: nil
            )
        )
    }
}
