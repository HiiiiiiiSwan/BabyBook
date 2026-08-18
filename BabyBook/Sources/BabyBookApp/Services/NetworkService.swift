import Foundation

// MARK: - 网络服务
class NetworkService {
    static let shared = NetworkService()

    private let session: URLSession
    /// 绘本产物下载专用 session：MB 级图片在慢链路下需要更长的整体资源超时，
    /// 与短平快的 API 请求隔离，互不影响超时策略
    private let downloadSession: URLSession
    private let decoder: JSONDecoder

    private init() {
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = APIConfig.requestTimeout
        config.timeoutIntervalForResource = APIConfig.uploadTimeout
        // 等待网络就绪而非立即失败，避免真机首次请求因联网授权时序被拒（-1009）
        config.waitsForConnectivity = true
        // 允许蜂窝与受限网络访问，防止系统把请求误判为受限接口而拒绝
        config.allowsCellularAccess = true
        config.allowsConstrainedNetworkAccess = true
        config.allowsExpensiveNetworkAccess = true
        self.session = URLSession(configuration: config)

        let downloadConfig = URLSessionConfiguration.default
        downloadConfig.timeoutIntervalForRequest = APIConfig.downloadRequestTimeout
        downloadConfig.timeoutIntervalForResource = APIConfig.downloadResourceTimeout
        downloadConfig.waitsForConnectivity = true
        downloadConfig.allowsCellularAccess = true
        downloadConfig.allowsConstrainedNetworkAccess = true
        downloadConfig.allowsExpensiveNetworkAccess = true
        self.downloadSession = URLSession(configuration: downloadConfig)

        self.decoder = JSONDecoder()
        self.decoder.keyDecodingStrategy = .convertFromSnakeCase
        self.decoder.dateDecodingStrategy = .iso8601
    }

    // MARK: - 通用请求方法
    func request<T: Codable>(
        endpoint: APIEndpoint,
        body: Encodable? = nil,
        queryItems: [URLQueryItem]? = nil
    ) async throws -> T {
        guard var url = endpoint.url else {
            throw APIError.invalidURL
        }

        // 添加查询参数
        if let queryItems = queryItems {
            var components = URLComponents(url: url, resolvingAgainstBaseURL: true)
            components?.queryItems = queryItems
            if let finalURL = components?.url {
                url = finalURL
            }
        }

        var request = URLRequest(url: url)
        request.httpMethod = endpoint.method
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")

        // 添加设备认证头
        request.setValue(DeviceService.shared.deviceId, forHTTPHeaderField: "X-Device-Id")

        // 添加请求体
        if let body = body {
            request.httpBody = try JSONEncoder().encode(body)
        }

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch let urlError as URLError {
            // 详细打印真机网络失败的确切原因，便于定位
            print("""
            [网络失败] URL=\(url.absoluteString)
              code=\(urlError.code.rawValue) (\(urlError.code))
              描述=\(urlError.localizedDescription)
              失败接口=\(urlError.userInfo["_NSURLErrorNWPathKey"] ?? "无")
              底层错误=\(urlError.userInfo[NSUnderlyingErrorKey].map { String(describing: $0) } ?? "无")
            """)
            throw APIError.networkError(urlError)
        }

        guard let httpResponse = response as? HTTPURLResponse else {
            throw APIError.invalidResponse
        }

        // 检查 HTTP 状态码
        guard (200...299).contains(httpResponse.statusCode) else {
            let errorMessage = String(data: data, encoding: .utf8) ?? String(localized: "未知错误")
            throw APIError.httpError(httpResponse.statusCode, errorMessage)
        }

        // 解析响应数据
        do {
            let result = try decoder.decode(T.self, from: data)
            return result
        } catch {
            throw APIError.decodingError(error)
        }
    }

    // MARK: - 下载文件
    /// 下载自家后端的绘本产物（整图/页图/PDF）。这些端点带 DeviceAuthGuard，
    /// 必须携带 X-Device-Id，否则 401（模板 v2 起 resultUrl 指向自家后端，不再直达豆包 CDN）。
    /// 使用下载专用 session（资源超时 300s），慢链路下大文件也有机会传完。
    func downloadFile(from urlString: String) async throws -> Data {
        guard let url = URL(string: urlString) else {
            throw APIError.invalidURL
        }

        var request = URLRequest(url: url)
        request.setValue(DeviceService.shared.deviceId, forHTTPHeaderField: "X-Device-Id")

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await downloadSession.data(for: request)
        } catch let urlError as URLError {
            // 与 request() 一致打印确切失败原因，便于定位慢链路/审核环境问题
            print("""
            [下载失败] URL=\(url.absoluteString)
              code=\(urlError.code.rawValue) (\(urlError.code))
              描述=\(urlError.localizedDescription)
              底层错误=\(urlError.userInfo[NSUnderlyingErrorKey].map { String(describing: $0) } ?? "无")
            """)
            throw APIError.networkError(urlError)
        }

        guard let httpResponse = response as? HTTPURLResponse else {
            throw APIError.invalidResponse
        }
        guard (200...299).contains(httpResponse.statusCode) else {
            print("[下载失败] URL=\(url.absoluteString) HTTP \(httpResponse.statusCode)")
            throw APIError.httpError(httpResponse.statusCode, "下载失败")
        }

        return data
    }

    // MARK: - 创建订单
    func createOrder(bookId: String, deviceId: String, imageUrl: String? = nil) async throws -> BackendOrder {
        let requestBody = CreateOrderRequest(
            bookId: bookId,
            deviceId: deviceId,
            imageUrl: imageUrl
        )
        return try await request(endpoint: .createOrder, body: requestBody)
    }

    // MARK: - 查询订单详情
    func getOrder(orderId: String) async throws -> BackendOrder {
        return try await request(endpoint: .getOrder(orderId))
    }

    // MARK: - 查询订单列表
    func listOrders(deviceId: String? = nil, status: String? = nil, page: Int = 1, limit: Int = 10) async throws -> OrderListResponse {
        var queryItems: [URLQueryItem] = []
        if let deviceId = deviceId {
            queryItems.append(URLQueryItem(name: "deviceId", value: deviceId))
        }
        if let status = status {
            queryItems.append(URLQueryItem(name: "status", value: status))
        }
        queryItems.append(URLQueryItem(name: "page", value: String(page)))
        queryItems.append(URLQueryItem(name: "limit", value: String(limit)))

        return try await request(endpoint: .listOrders, queryItems: queryItems)
    }

    // MARK: - 验证支付
    func verifyPayment(orderId: String, receiptData: String, transactionId: String, imageUrl: String? = nil) async throws -> PaymentVerifyResponse {
        let requestBody = VerifyPaymentRequest(
            orderId: orderId,
            receiptData: receiptData,
            transactionId: transactionId,
            imageUrl: imageUrl
        )
        return try await request(endpoint: .verifyPayment, body: requestBody)
    }

    // MARK: - 查询任务状态
    func getTask(taskId: String) async throws -> BackendTask {
        return try await request(endpoint: .getTask(taskId))
    }

    // MARK: - 根据订单ID查询任务
    func getTaskByOrderId(orderId: String) async throws -> BackendTask? {
        do {
            return try await request(endpoint: .getTaskByOrder(orderId))
        } catch let error as APIError {
            if case .httpError(404, _) = error {
                return nil
            }
            throw error
        }
    }

    // MARK: - 取消任务
    func cancelTask(taskId: String) async throws {
        let _: [String: String] = try await request(endpoint: .cancelTask(taskId))
    }

    // MARK: - 获取绘本下载信息
    func getBookDownloadInfo(orderId: String) async throws -> BookDownloadResponse {
        return try await request(endpoint: .downloadBook(orderId))
    }

    // MARK: - 更新订单图片 URL
    func updateOrderImage(orderId: String, imageUrl: String) async throws {
        let requestBody = UpdateOrderImageRequest(imageUrl: imageUrl)
        let _: [String: String] = try await request(endpoint: .updateOrderImage(orderId), body: requestBody)
    }

    // MARK: - 下载绘本图片
    func downloadBookImage(orderId: String) async throws -> Data {
        guard let url = APIEndpoint.downloadBookImage(orderId).url else {
            throw APIError.invalidURL
        }

        let (data, response) = try await session.data(from: url)

        guard let httpResponse = response as? HTTPURLResponse,
              (200...299).contains(httpResponse.statusCode) else {
            throw APIError.invalidResponse
        }

        return data
    }
}
