// Client /v2 dùng chung cho mọi màn hình. Chưa có đăng nhập: mỗi máy có 1 mã thiết bị ngẫu nhiên (header x-device-id) –
// hồ sơ, điểm theo dõi, trạm, cảnh báo gắn với mã này. Khoá người duyệt (tuỳ chọn) chỉ gửi kèm các lệnh duyệt.
import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

enum APIError: LocalizedError {
    case server(Int, String)
    case decode(String)
    case network(String)
    case badURL

    var errorDescription: String? {
        switch self {
        case .server(let code, let msg):
            if code == 503 { return msg }
            if code == 429 { return "Gọi quá nhiều – thử lại sau ít phút. (\(msg))" }
            if code == 404 { return msg.isEmpty ? "Không tìm thấy" : msg }
            return msg.isEmpty ? "Lỗi máy chủ (\(code))" : msg
        case .decode(let m): return "Dữ liệu máy chủ không khớp phiên bản app: \(m)"
        case .network(let m): return "Không kết nối được máy chủ – kiểm tra mạng. (\(m))"
        case .badURL: return "Địa chỉ máy chủ không hợp lệ (Cài đặt)"
        }
    }

    var isMigrationMissing: Bool {
        if case .server(let code, let msg) = self { return code == 503 && msg.contains("migration") }
        return false
    }
}

struct ServerErrorBody: Codable { let error: String }

final class APIClient {
    static let shared = APIClient()
    /// địa chỉ máy chủ mặc định: repo công khai chỉ có chỗ giữ chỗ, workflow build chèn giá trị thật (server/config.js apply);
    /// chưa chèn → rỗng, người dùng nhập ở Thêm → Cài đặt
    static let defaultBase: String = {
        let s = "__CN_API_URL__"
        return s.hasPrefix("http") ? s : ""
    }()
    static let baseKey = "hoso.api.base"
    static let deviceKey = "hoso.device.id"
    static let reviewKey = "hoso.review.key"

    let defaults: UserDefaults
    let session: URLSession

    init(defaults: UserDefaults = .standard, session: URLSession = .shared) {
        self.defaults = defaults
        self.session = session
    }

    var baseURL: String {
        get {
            let s = defaults.string(forKey: APIClient.baseKey) ?? ""
            return s.isEmpty ? APIClient.defaultBase : s
        }
        set { defaults.set(newValue.trimmingCharacters(in: .whitespacesAndNewlines), forKey: APIClient.baseKey) }
    }

    /// mã thiết bị: sinh 1 lần, lưu trong máy (không gắn danh tính)
    var deviceId: String {
        if let s = defaults.string(forKey: APIClient.deviceKey), s.count >= 16 { return s }
        let s = UUID().uuidString
        defaults.set(s, forKey: APIClient.deviceKey)
        return s
    }

    func resetDeviceId() { defaults.removeObject(forKey: APIClient.deviceKey) }

    var reviewKey: String? {
        get {
            let s = defaults.string(forKey: APIClient.reviewKey) ?? ""
            return s.isEmpty ? nil : s
        }
        set { defaults.set(newValue ?? "", forKey: APIClient.reviewKey) }
    }

    var isReviewer: Bool { reviewKey != nil }

    static func decoder() -> JSONDecoder {
        let d = JSONDecoder()
        d.keyDecodingStrategy = .convertFromSnakeCase
        return d
    }

    func url(_ path: String, _ query: [String: String] = [:]) -> URL? {
        guard var c = URLComponents(string: baseURL + path) else { return nil }
        if !query.isEmpty {
            c.queryItems = query.keys.sorted().map { URLQueryItem(name: $0, value: query[$0]) }
        }
        return c.url
    }

    /// URL đầy đủ cho đường dẫn tương đối máy chủ trả về (link chia sẻ…)
    func absolute(_ path: String) -> URL? {
        if path.hasPrefix("http") { return URL(string: path) }
        return URL(string: baseURL + path)
    }

    private func request(_ method: String, _ path: String, query: [String: String] = [:], body: Data? = nil,
                         contentType: String = "application/json", review: Bool = false) throws -> URLRequest {
        guard let u = url(path, query) else { throw APIError.badURL }
        var r = URLRequest(url: u)
        r.httpMethod = method
        r.timeoutInterval = 60
        r.setValue(contentType, forHTTPHeaderField: "Content-Type")
        if review, let k = reviewKey {
            r.setValue(k, forHTTPHeaderField: "x-api-key")
        } else {
            r.setValue(deviceId, forHTTPHeaderField: "x-device-id")
        }
        r.httpBody = body
        return r
    }

    private func send(_ r: URLRequest) async throws -> Data {
        let result: (Data, URLResponse) = try await withCheckedThrowingContinuation { cont in
            let task = session.dataTask(with: r) { data, resp, err in
                if let err = err { cont.resume(throwing: APIError.network(err.localizedDescription)); return }
                guard let resp = resp else { cont.resume(throwing: APIError.network("không có phản hồi")); return }
                cont.resume(returning: (data ?? Data(), resp))
            }
            task.resume()
        }
        let (data, resp) = result
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        if code < 200 || code >= 300 {
            let msg = (try? JSONDecoder().decode(ServerErrorBody.self, from: data))?.error ?? ""
            throw APIError.server(code, msg)
        }
        return data
    }

    func decode<T: Decodable>(_ type: T.Type, _ data: Data) throws -> T {
        do { return try APIClient.decoder().decode(T.self, from: data) }
        catch { throw APIError.decode(String(describing: error).prefix(300).description) }
    }

    func get<T: Decodable>(_ path: String, _ query: [String: String] = [:], review: Bool = false) async throws -> T {
        let data = try await send(try request("GET", path, query: query, review: review))
        return try decode(T.self, data)
    }

    func post<T: Decodable>(_ path: String, _ body: [String: Any] = [:], review: Bool = false) async throws -> T {
        let data = try JSONSerialization.data(withJSONObject: body, options: [])
        let res = try await send(try request("POST", path, body: data, review: review))
        return try decode(T.self, res)
    }

    func postText<T: Decodable>(_ path: String, text: String, contentType: String = "text/csv") async throws -> T {
        let res = try await send(try request("POST", path, body: Data(text.utf8), contentType: contentType))
        return try decode(T.self, res)
    }

    /// tải tệp (PDF, CSV) về thư mục tạm để chia sẻ / xem
    func download(_ path: String, _ query: [String: String] = [:], fileName: String) async throws -> URL {
        let data = try await send(try request("GET", path, query: query))
        let dest = FileManager.default.temporaryDirectory.appendingPathComponent(fileName)
        try? FileManager.default.removeItem(at: dest)
        try data.write(to: dest)
        return dest
    }
}

/// Các lệnh /v2 có tên rõ – màn hình gọi qua đây (dễ đổi đường dẫn ở 1 chỗ)
extension APIClient {
    func health() async throws -> HealthInfo { try await get("/v2/health") }
    func overview(lat: Double?, lon: Double?) async throws -> Overview {
        var q: [String: String] = [:]
        if let lat = lat, let lon = lon { q["lat"] = Fmt.coord(lat); q["lon"] = Fmt.coord(lon) }
        return try await get("/v2/overview", q)
    }
    func events(query: [String: String]) async throws -> EventsPage { try await get("/v2/events", query) }
    func event(_ id: String) async throws -> EventDetail { try await get("/v2/events/" + id) }
    func createEvent(_ body: [String: Any]) async throws -> EventCreateResult { try await post("/v2/events", body) }
    func map(s: Double, w: Double, n: Double, e: Double, layers: [String]) async throws -> MapData {
        try await get("/v2/map", ["s": Fmt.coord(s), "w": Fmt.coord(w), "n": Fmt.coord(n), "e": Fmt.coord(e), "layers": layers.joined(separator: ",")])
    }
    func area(polygon: [[Double]]) async throws -> AreaResult { try await post("/v2/query/area", ["polygon": polygon]) }
    func area(lat: Double, lon: Double, km: Double) async throws -> AreaResult { try await post("/v2/query/area", ["lat": lat, "lon": lon, "km": km]) }
    func brief(lat: Double, lon: Double, name: String, water: String) async throws -> PointBrief {
        try await post("/v2/brief", ["lat": lat, "lon": lon, "name": name, "water": water])
    }
    func salinity(lat: Double, lon: Double) async throws -> SalinityBrief { try await get("/v2/salinity", ["lat": Fmt.coord(lat), "lon": Fmt.coord(lon)]) }
    func measurements(query: [String: String]) async throws -> MeasurementsPage { try await get("/v2/measurements", query) }
    func series(query: [String: String]) async throws -> Series { try await get("/v2/measurements/series", query) }
    func importCSV(_ csv: String) async throws -> ImportResult { try await postText("/v2/measurements", text: csv) }
    func standards() async throws -> StandardsList { try await get("/v2/standards/list") }
    func stations() async throws -> StationsPage { try await get("/v2/stations") }
    func station(_ id: Int) async throws -> StationDetail { try await get("/v2/stations/\(id)") }
    func addStation(_ body: [String: Any]) async throws -> StationCreated { try await post("/v2/stations", body) }
    func updateStation(_ id: Int, _ body: [String: Any]) async throws -> JSONValue { try await post("/v2/stations/\(id)", body) }
    func pushReadings(_ id: Int, csv: String) async throws -> ImportResult { try await postText("/v2/stations/\(id)/readings", text: csv) }
    func watches() async throws -> WatchesPage { try await get("/v2/watches") }
    func addWatch(_ body: [String: Any]) async throws -> WatchItem { try await post("/v2/watches", body) }
    func deleteWatch(_ id: Int) async throws -> OkResult { try await post("/v2/watches/\(id)/delete") }
    func watchBrief(_ id: Int) async throws -> WatchBrief { try await get("/v2/watches/\(id)/brief") }
    func alerts(run: Bool = true) async throws -> AlertsPage { try await get("/v2/alerts", run ? [:] : ["run": "0"]) }
    func addRule(_ body: [String: Any]) async throws -> RuleCreated { try await post("/v2/alerts/rules", body) }
    func setRule(_ id: Int, active: Bool) async throws -> OkResult { try await post("/v2/alerts/rules/\(id)", ["active": active]) }
    func markRead(_ id: Int) async throws -> OkResult { try await post("/v2/alerts/\(id)/read") }
    func cases() async throws -> CasesPage { try await get("/v2/cases") }
    func caseDetail(_ id: String) async throws -> CaseDetail { try await get("/v2/cases/" + id) }
    func createCase(eventId: String) async throws -> CaseCreated { try await post("/v2/cases", ["event_id": eventId]) }
    func setState(_ id: String, to: String, note: String?) async throws -> StateResult {
        var b: [String: Any] = ["to": to]
        if let n = note, !n.isEmpty { b["note"] = n }
        return try await post("/v2/cases/\(id)/state", b)
    }
    func refreshCase(_ id: String) async throws -> JSONValue { try await post("/v2/cases/\(id)/refresh") }
    func hypothesis(_ id: String, _ body: [String: Any]) async throws -> CaseViewResult { try await post("/v2/cases/\(id)/hypotheses", body) }
    func task(_ id: String, _ body: [String: Any]) async throws -> CaseViewResult { try await post("/v2/cases/\(id)/tasks", body) }
    func addItem(_ id: String, _ body: [String: Any]) async throws -> CaseItemResult { try await post("/v2/cases/\(id)/items", body) }
    func share(_ id: String, days: Int) async throws -> ShareResult { try await post("/v2/cases/\(id)/share", ["days": days]) }
    func review() async throws -> ReviewPending { try await get("/v2/review", review: true) }
    func reviewPick(_ eventId: String, body: [String: Any]) async throws -> JSONValue { try await post("/v2/review/" + eventId, body, review: true) }
    func pendingMeasurements() async throws -> PendingMeasurements { try await get("/v2/measurements/pending", review: true) }
    func reviewMeasurement(_ id: Int, status: String, note: String?) async throws -> JSONValue {
        var b: [String: Any] = ["status": status]
        if let n = note, !n.isEmpty { b["note"] = n }
        return try await post("/v2/measurements/\(id)/review", b, review: true)
    }
    func modelCard() async throws -> ModelCard { try await get("/v2/model-card") }
    func datasets() async throws -> DatasetsPage { try await get("/v2/datasets") }
    func audit() async throws -> AuditPage { try await get("/v2/audit") }
    func mstations(query: [String: String]) async throws -> MStationsPage { try await get("/v2/mstations", query) }
    func pollutionMap(s: Double, w: Double, n: Double, e: Double, z: Int) async throws -> PollutionMap {
        try await get("/v2/pollution-map", ["s": Fmt.coord(s), "w": Fmt.coord(w), "n": Fmt.coord(n), "e": Fmt.coord(e), "z": String(z)])
    }
    func mstationSummary() async throws -> MStationSummary { try await get("/v2/mstations/summary") }
    func mstation(_ id: String) async throws -> MStationDetail {
        let enc = id.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? id
        return try await get("/v2/mstations/" + enc)
    }
    /// range: 7d | 30d | 90d | 1y | 5y | all (bỏ trống = máy chủ chọn theo loại trạm); param: mã thông số
    func mstationHistory(_ id: String, range: String?, param: String?) async throws -> MStationHistory {
        let enc = id.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? id
        var q: [String: String] = [:]
        if let r = range { q["range"] = r }
        if let p = param { q["param"] = p }
        return try await get("/v2/mstations/" + enc + "/history", q)
    }
}
