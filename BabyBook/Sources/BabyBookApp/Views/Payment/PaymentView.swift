import SwiftUI
import StoreKit
#if canImport(UIKit)
import UIKit
#endif

// MARK: - 支付页面（接入 StoreKit2 真实支付）
struct PaymentView: View {
    let book: Book
    let order: BackendOrder
    #if canImport(UIKit)
    let babyImage: UIImage?
    #else
    let babyImage: Image?
    #endif
    let babyImageUrl: String?  // 已上传的照片 URL

    @StateObject private var paymentService = PaymentService.shared
    @State private var isProcessing = false
    @State private var showError = false
    @State private var errorMessage = ""
    @State private var navigateToGenerating = false
    @State private var navigateToFailureResult = false
    @State private var showTaskConfirmError = false
    @State private var taskConfirmErrorMessage = ""
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ZStack {
            Color(hex: "#FFF9F2")
                .ignoresSafeArea()

            VStack(spacing: 0) {
                // 顶部标题
                headerSection

                // 订单信息
                orderInfoSection

                // 支付方式
                paymentMethodSection

                Spacer()

                // 底部支付按钮
                payButton
            }
        }
        .navigationTitle("支付")
        .navigationDestination(isPresented: $navigateToGenerating) {
            GeneratingView(book: book, order: order)
        }
        .navigationDestination(isPresented: $navigateToFailureResult) {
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
        .alert("支付失败", isPresented: $showError) {
            Button("我知道了", role: .cancel) {}
        } message: {
            Text(errorMessage)
        }
        .task {
            // 页面加载时获取产品信息
            await paymentService.loadProducts()
        }
    }

    private var displayPrice: String {
        #if targetEnvironment(simulator)
        // 模拟器统一显示中国区价格，避免沙盒账号地区不同导致截图价格不一致
        return "¥3.00"
        #else
        if let displayPrice = paymentService.product(for: book.bookId)?.displayPrice {
            return displayPrice
        }
        return "¥\(String(format: "%.2f", order.amount))"
        #endif
    }

    // MARK: - 顶部标题
    private var headerSection: some View {
        Text("支付")
            .font(.system(size: 20, weight: .bold))
            .foregroundColor(Color(hex: "#222222"))
            .padding(.top, 20)
            .padding(.bottom, 24)
    }

    // MARK: - 订单信息
    private var orderInfoSection: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("订单信息")
                .font(.system(size: 16, weight: .semibold))
                .foregroundColor(Color(hex: "#222222"))

            // 绘本信息卡片
            HStack(spacing: 16) {
                // 封面缩略图
                ZStack {
                    RoundedRectangle(cornerRadius: 12)
                        .fill(
                            LinearGradient(
                                colors: [
                                    Color(hex: "#FFF5E6"),
                                    Color(hex: "#FFE8CC")
                                ],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            )
                        )
                        .frame(width: 80, height: 100)

                    Image(systemName: "book.fill")
                        .font(.system(size: 32))
                        .foregroundColor(Color(hex: "#F28C28").opacity(0.6))
                }

                VStack(alignment: .leading, spacing: 4) {
                    Text(book.name)
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundColor(Color(hex: "#222222"))

                    Text("\(book.pageCount)页 · 专属定制")
                        .font(.system(size: 12))
                        .foregroundColor(Color(hex: "#999999"))

                    Text(displayPrice)
                        .font(.system(size: 18, weight: .bold))
                        .foregroundColor(Color(hex: "#F28C28"))
                        .padding(.top, 4)
                }

                Spacer()
            }
            .padding(16)
            .background(Color.white)
            .cornerRadius(12)
            .shadow(color: Color.black.opacity(0.04), radius: 8, x: 0, y: 2)

            // 价格明细
            VStack(spacing: 12) {
                HStack {
                    Text("绘本定制服务")
                        .font(.system(size: 14))
                        .foregroundColor(Color(hex: "#666666"))
                    Spacer()
                    Text(displayPrice)
                        .font(.system(size: 14))
                        .foregroundColor(Color(hex: "#222222"))
                }

                HStack {
                    Text("优惠")
                        .font(.system(size: 14))
                        .foregroundColor(Color(hex: "#666666"))
                    Spacer()
                    Text("-¥0.0")
                        .font(.system(size: 14))
                        .foregroundColor(Color(hex: "#8BC34A"))
                }

                Divider()
                    .background(Color(hex: "#F0E8DE"))

                HStack {
                    Text("实付金额")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundColor(Color(hex: "#222222"))
                    Spacer()
                    Text(displayPrice)
                        .font(.system(size: 24, weight: .bold))
                        .foregroundColor(Color(hex: "#F28C28"))
                }
            }
            .padding(16)
            .background(Color.white)
            .cornerRadius(12)
            .shadow(color: Color.black.opacity(0.04), radius: 8, x: 0, y: 2)
        }
        .padding(.horizontal, 24)
    }

    // MARK: - 支付方式
    private var paymentMethodSection: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("支付方式")
                .font(.system(size: 16, weight: .semibold))
                .foregroundColor(Color(hex: "#222222"))

            // In-App Purchase 选项
            HStack(spacing: 16) {
                Image(systemName: "lock.shield.fill")
                    .font(.system(size: 24))
                    .foregroundColor(Color(hex: "#F28C28"))

                VStack(alignment: .leading, spacing: 4) {
                    Text("App Store 支付")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundColor(Color(hex: "#222222"))

                    Text("安全快捷，由 Apple 处理")
                        .font(.system(size: 12))
                        .foregroundColor(Color(hex: "#999999"))
                }

                Spacer()

                Image(systemName: "checkmark.circle.fill")
                    .font(.system(size: 24))
                    .foregroundColor(Color(hex: "#F28C28"))
            }
            .padding(16)
            .background(Color.white)
            .cornerRadius(12)
            .overlay(
                RoundedRectangle(cornerRadius: 12)
                    .stroke(Color(hex: "#F28C28").opacity(0.3), lineWidth: 2)
            )

            // 安全提示
            HStack(spacing: 8) {
                Image(systemName: "lock.shield")
                    .font(.system(size: 14))
                    .foregroundColor(Color(hex: "#8BC34A"))

                Text("支付信息由 Apple 加密保护，我们不会保存您的支付信息")
                    .font(.system(size: 12))
                    .foregroundColor(Color(hex: "#999999"))
                    .lineSpacing(2)
            }
        }
        .padding(.horizontal, 24)
        .padding(.top, 24)
    }

    // MARK: - 支付按钮
    private var payButton: some View {
        VStack(spacing: 0) {
            Divider()
                .background(Color(hex: "#F0E8DE"))

            Button(action: {
                startPayment()
            }) {
                HStack {
                    if isProcessing {
                        ProgressView()
                            .scaleEffect(0.8)
                            .tint(.white)
                    } else {
                        Text("立即支付")
                    }
                }
                .font(.system(size: 16, weight: .semibold))
                .foregroundColor(.white)
                .frame(maxWidth: .infinity)
                .frame(height: 48)
                .background(
                    isProcessing
                        ? Color(hex: "#F28C28").opacity(0.6)
                        : Color(hex: "#F28C28")
                )
                .cornerRadius(24)
            }
            .disabled(isProcessing)
            .padding(.horizontal, 24)
            .padding(.vertical, 16)
            .background(Color(hex: "#FFF9F2"))
        }
    }

    // MARK: - 处理支付
    private func startPayment() {
        isProcessing = true

        Task {
            do {
                // 模拟器环境：跳过真实支付，直接模拟成功
                #if targetEnvironment(simulator)
                try await Task.sleep(nanoseconds: 1_500_000_000) // 模拟 1.5 秒支付延迟
                await MainActor.run {
                    isProcessing = false
                    navigateToGenerating = true
                }
                #else
                // 真机环境：使用 StoreKit2 进行真实支付
                let _ = try await paymentService.purchase(
                    bookId: book.bookId,
                    orderId: order.id
                )

                // 支付成功后，如果有图片 URL，更新到订单
                if let imageUrl = babyImageUrl {
                    try? await NetworkService.shared.updateOrderImage(
                        orderId: order.id,
                        imageUrl: imageUrl
                    )
                }

                // 支付成功后，确认后端已创建生成任务
                try await confirmTaskCreated(orderId: order.id)

                await MainActor.run {
                    isProcessing = false
                    navigateToGenerating = true
                }
                #endif
            } catch PaymentError.userCancelled {
                await MainActor.run {
                    isProcessing = false
                }
            } catch {
                await MainActor.run {
                    isProcessing = false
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
    // MARK: - 确认后端已创建生成任务
    private func confirmTaskCreated(orderId: String) async throws {
        // 最多重试 5 次，每次间隔 2 秒
        let maxRetries = 5
        let retryInterval: UInt64 = 2_000_000_000 // 2 秒

        for attempt in 1...maxRetries {
            do {
                // 查询订单状态
                let order = try await NetworkService.shared.getOrder(orderId: orderId)

                // 如果订单状态已经是 GENERATING 或 SUCCESS，说明任务已创建
                if order.status == "GENERATING" || order.status == "SUCCESS" {
                    print("确认任务已创建，订单状态: \(order.status)")
                    return
                }

                // 如果订单状态是 PAID，说明支付成功但任务可能还没创建，继续等待
                if order.status == "PAID" && attempt < maxRetries {
                    print("订单状态为 PAID，等待任务创建... (第 \(attempt) 次重试)")
                    try await Task.sleep(nanoseconds: retryInterval)
                    continue
                }
            } catch {
                print("确认任务创建失败 (第 \(attempt) 次): \(error)")
                if attempt == maxRetries {
                    throw PaymentError.verificationFailed("无法确认生成任务已创建，请稍后重试")
                }
                try await Task.sleep(nanoseconds: retryInterval)
            }
        }

        // 如果循环结束仍未确认，抛出错误
        throw PaymentError.verificationFailed(String(localized: "生成任务创建超时，请稍后重试"))
    }
}

// MARK: - Preview
#Preview {
    NavigationStack {
        PaymentView(
            book: MockService.shared.mockBooks[0],
            order: BackendOrder(
                id: "test-order-id",
                deviceId: "test-device",
                bookId: "Book001",
                bookName: "《这是我》",
                amount: 3.0,
                status: "UNPAID",
                createdAt: "2026-06-23T10:00:00Z",
                updatedAt: nil
            ),
            babyImage: nil,
            babyImageUrl: nil
        )
    }
}
