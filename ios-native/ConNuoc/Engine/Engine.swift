import Foundation
import JavaScriptCore

/// Chạy toàn bộ logic của bản web (Resources/engine.js do src/build.py sinh ra) trong JavaScriptCore, ở chế độ
/// "không giao diện": mô hình dự báo, KTTV, "ở đây có cá gì", vùng nước, ô nhiễm, dòng chảy, cộng đồng…
/// Swift cung cấp cho JS: tải mạng (URLSession), hẹn giờ, lưu trữ bền. Mọi lời gọi chạy trên 1 hàng đợi riêng.
final class Engine: @unchecked Sendable {
    static let shared = Engine()

    /// JS báo dữ liệu đã đổi: "dash", "here", "map", "log", "toast:<nội dung>"
    var onNotify: (@Sendable (String) -> Void)?

    private let queue = DispatchQueue(label: "connuoc.engine", qos: .userInitiated)
    private var ctx: JSContext!
    private var cn: JSValue!
    private var pending: [Int: CheckedContinuation<String?, Never>] = [:]
    private var nextId = 0
    private let kv = KVStore()
    private let session: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 30
        c.httpAdditionalHeaders = ["User-Agent": "ConNuoc-iOS/2"]
        return URLSession(configuration: c)
    }()

    private init() {
        // nạp engine.js trên hàng đợi riêng (không chặn màn hình khởi động); mọi lời gọi xếp hàng sau đó
        queue.async { self.setup() }
    }

    private func setup() {
        let c = JSContext()!
        c.name = "Con Nước"
        c.exceptionHandler = { _, ex in print("engine.js lỗi:", ex?.toString() ?? "?") }
        let q = queue

        let log: @convention(block) (String) -> Void = { print("[js]", $0) }
        let notify: @convention(block) (String) -> Void = { [weak self] k in self?.onNotify?(k) }
        let sget: @convention(block) (String) -> Any = { [weak self] k in self?.kv.get(k) ?? NSNull() }
        let sset: @convention(block) (String, JSValue) -> Void = { [weak self] k, v in
            self?.kv.set(k, (v.isNull || v.isUndefined) ? nil : v.toString())
        }
        let timer: @convention(block) (Int, Double) -> Void = { [weak self] id, ms in
            q.asyncAfter(deadline: .now() + .milliseconds(Int(ms))) {
                self?.ctx.objectForKeyedSubscript("__fireTimer")?.call(withArguments: [id])
            }
        }
        let fetch: @convention(block) (Int, String, String, String, JSValue, Bool) -> Void = { [weak self] id, url, method, hdr, body, binary in
            self?.fetch(id: id, url: url, method: method, headers: hdr, body: (body.isNull || body.isUndefined) ? nil : body.toString(), binary: binary)
        }
        let done: @convention(block) (Int, JSValue, JSValue) -> Void = { [weak self] id, v, err in
            guard let self, let cont = self.pending.removeValue(forKey: id) else { return }
            if !(err.isNull || err.isUndefined) { print("engine \(id) lỗi:", err.toString() ?? "") }
            cont.resume(returning: (v.isNull || v.isUndefined) ? nil : v.toString())
        }
        c.setObject(log, forKeyedSubscript: "__nativeLog" as NSString)
        c.setObject(notify, forKeyedSubscript: "__nativeNotify" as NSString)
        c.setObject(sget, forKeyedSubscript: "__nativeStoreGet" as NSString)
        c.setObject(sset, forKeyedSubscript: "__nativeStoreSet" as NSString)
        c.setObject(timer, forKeyedSubscript: "__nativeTimer" as NSString)
        c.setObject(fetch, forKeyedSubscript: "__nativeFetch" as NSString)
        c.setObject(done, forKeyedSubscript: "__nativeDone" as NSString)

        guard let url = Bundle.main.url(forResource: "engine", withExtension: "js"),
              let src = try? String(contentsOf: url, encoding: .utf8) else {
            print("Không thấy engine.js trong gói app"); ctx = c; return
        }
        // mỗi mô-đun chạy như 1 thẻ <script> riêng (giữ đúng "use strict" của từng tệp)
        let parts = src.components(separatedBy: "\n//@@MODULE ")
        for p in parts.dropFirst() {
            let nl = p.firstIndex(of: "\n") ?? p.endIndex
            let name = String(p[..<nl])
            let code = nl < p.endIndex ? String(p[p.index(after: nl)...]) : ""
            c.evaluateScript(code, withSourceURL: URL(string: "engine://\(name).js"))
        }
        ctx = c
        cn = c.objectForKeyedSubscript("CN")
    }

    // MARK: - mạng

    private func fetch(id: Int, url: String, method: String, headers: String, body: String?, binary: Bool) {
        guard let u = URL(string: url) else { finishFetch(id, err: "URL không hợp lệ"); return }
        var r = URLRequest(url: u, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
        r.httpMethod = method
        if let d = headers.data(using: .utf8), let h = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
            for (k, v) in h { r.setValue("\(v)", forHTTPHeaderField: k) }
        }
        if let body { r.httpBody = body.data(using: .utf8) }
        session.dataTask(with: r) { [weak self] data, resp, error in
            guard let self else { return }
            if let error { self.finishFetch(id, err: error.localizedDescription); return }
            let http = resp as? HTTPURLResponse
            var hdr: [String: String] = [:]
            http?.allHeaderFields.forEach { k, v in hdr[String(describing: k).lowercased()] = String(describing: v) }
            let hj = (try? JSONSerialization.data(withJSONObject: hdr)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
            let data = data ?? Data()
            if binary {
                self.finishFetch(id, status: http?.statusCode ?? 0, b64: data.base64EncodedString(), headers: hj)
            } else {
                let text = String(data: data, encoding: .utf8) ?? String(decoding: data, as: UTF8.self)
                self.finishFetch(id, status: http?.statusCode ?? 0, text: text, headers: hj)
            }
        }.resume()
    }

    private func finishFetch(_ id: Int, err: String? = nil, status: Int = 0, text: String? = nil, b64: String? = nil, headers: String? = nil) {
        queue.async {
            let a: [Any] = [id, err ?? NSNull(), status, text ?? NSNull(), b64 ?? NSNull(), headers ?? NSNull()]
            self.ctx.objectForKeyedSubscript("__fetchDone")?.call(withArguments: a)
        }
    }

    // MARK: - gọi CN.*

    /// Mọi hàm CN.* nay chạy trên máy chủ (client mỏng trong engine.js) nên đều là bất đồng bộ – giữ tên call() cho các chỗ gọi cũ.
    func call(_ name: String, _ args: [Any] = []) async -> String? {
        await callAsync(name, args)
    }

    /// Hàm async của JS (trả Promise) – chờ tới khi xong.
    func callAsync(_ name: String, _ args: [Any] = []) async -> String? {
        await withCheckedContinuation { cont in
            queue.async {
                self.nextId += 1
                let id = self.nextId
                self.pending[id] = cont
                self.ctx.objectForKeyedSubscript("__cnCall")?.call(withArguments: [id, name, args])
            }
        }
    }

    private func decode<T: Decodable>(_ s: String?, _ name: String) -> T? {
        guard let s, let d = s.data(using: .utf8) else { return nil }
        do { return try JSONDecoder().decode(T.self, from: d) } catch {
            print("Không đọc được kết quả \(name):", error); return nil
        }
    }

    func get<T: Decodable>(_ type: T.Type, _ name: String, _ args: [Any] = []) async -> T? {
        decode(await call(name, args), name)
    }

    func getAsync<T: Decodable>(_ type: T.Type, _ name: String, _ args: [Any] = []) async -> T? {
        decode(await callAsync(name, args), name)
    }

    // MARK: - API

    func boot() async { _ = await callAsync("boot") }
    func catalog() async -> Catalog? { await get(Catalog.self, "catalog") }
    func spots() async -> [Spot] { await get([Spot].self, "spots") ?? [] }
    func fishDetail(_ key: String) async -> FishDetail? { await get(FishDetail.self, "fishDetail", [key]) }
    func photo(_ key: String) async -> FishPhoto? { await getAsync(FishPhoto.self, "photo", [key]) }
    func spotCatches(_ id: Int) async -> [CommunityCatch] { await get([CommunityCatch].self, "spotCatches", [id]) ?? [] }
    func forecast(day: Int, hour: Int?) async -> Forecast? { await get(Forecast.self, "forecast", [day, hour ?? -1]) }
    func bestTimes(days: Int) async -> [Window] { await get([Window].self, "bestTimes", [days]) ?? [] }
    func here() async -> HereInfo? { await get(HereInfo.self, "here") }

    func setState(_ st: EngineState) async {
        guard let d = try? JSONEncoder().encode(st), let s = String(data: d, encoding: .utf8) else { return }
        _ = await call("setState", [s])
    }
    func setPlace(_ p: Place) async -> EngineStatus? {
        guard let d = try? JSONEncoder().encode(p), let s = String(data: d, encoding: .utf8) else { return nil }
        return await getAsync(EngineStatus.self, "setPlace", [s])
    }
    func refresh() async -> EngineStatus? { await getAsync(EngineStatus.self, "refresh") }
    func cdSync() async { _ = await callAsync("cdSync") }
    func setDepth(_ d: Double?) async { _ = await call("setDepth", [d.map { $0 as Any } ?? NSNull()]) }
    func setHab(_ h: String?) async { _ = await call("setHab", [h ?? NSNull()]) }
    func setMyFish(_ keys: [String]) async {
        let s = String(data: (try? JSONEncoder().encode(keys)) ?? Data("[]".utf8), encoding: .utf8) ?? "[]"
        _ = await call("setMyFish", [s])
    }

    // bản đồ
    func waterIn(s: Double, w: Double, n: Double, e: Double, z: Int) async -> WaterTiles? { await getAsync(WaterTiles.self, "waterIn", [s, w, n, e, z]) }
    func waterInfo(lat: Double, lon: Double, hab: String, name: String, kind: String) async -> WaterInfo? {
        await getAsync(WaterInfo.self, "waterInfo", [lat, lon, hab, name, kind])
    }
    func waterFish(lat: Double, lon: Double, hab: String, name: String) async -> WaterFishInfo? { await getAsync(WaterFishInfo.self, "waterFish", [lat, lon, hab, name]) }
    func waterNews(lat: Double, lon: Double, hab: String, name: String) async -> WaterNewsInfo? { await getAsync(WaterNewsInfo.self, "waterNews", [lat, lon, hab, name]) }
    func eatAt(lat: Double, lon: Double, hab: String, name: String, kind: String) async -> EatMark? { await getAsync(EatMark.self, "eatAt", [lat, lon, hab, name, kind]) }
    /// onWater = chỗ bấm trúng hình sông/kênh/hồ trên bản đồ (bắt vào đường tim tới 2 km); false = chỉ bắt trong 300 m
    func waterRisk(lat: Double, lon: Double, hab: String, name: String, kind: String, onWater: Bool = true) async -> WaterRiskInfo? { await getAsync(WaterRiskInfo.self, "waterRisk", [lat, lon, hab, name, kind, onWater]) }
    func warm(_ p: Place) async -> EngineStatus? {
        guard let d = try? JSONEncoder().encode(p), let s = String(data: d, encoding: .utf8) else { return nil }
        return await get(EngineStatus.self, "warm", [s])
    }
    func prefetch() async { _ = await callAsync("prefetch") }
    func flowAt(lat: Double, lon: Double, onWater: Bool = true) async -> FlowInfo? { await getAsync(FlowInfo.self, "flowAt", [lat, lon, onWater]) }
    func occIn(s: Double, w: Double, n: Double, e: Double, z: Double, tag: String = "map") async -> [OccMarker] { await getAsync([OccMarker].self, "occIn", [s, w, n, e, z, tag]) ?? [] }
    func occInfo(_ id: Int, tag: String = "map") async -> OccInfo? { await get(OccInfo.self, "occInfo", [id, tag]) }
    func wq() async -> WQData? { await getAsync(WQData.self, "wq") }

    // giống web: điều kiện tay khi mất mạng, danh sách bản đồ, vùng nước gần, cẩm nang
    func setManual(_ m: ManualCond) async {
        guard let d = try? JSONEncoder().encode(m), let s = String(data: d, encoding: .utf8) else { return }
        _ = await call("setManual", [s])
    }
    func mapSpots(filter: String, hab: String?, cdOn: Bool, lat: Double?, lon: Double?) async -> MapSpotList? {
        await get(MapSpotList.self, "mapSpots", [filter, hab ?? NSNull(), cdOn, lat.map { $0 as Any } ?? NSNull(), lon.map { $0 as Any } ?? NSNull()])
    }
    func watersNear(lat: Double, lon: Double, km: Double = 2) async -> [NearWater] { await getAsync([NearWater].self, "watersNear", [lat, lon, km]) ?? [] }
    func guide(_ tab: String) async -> [GuideCard] { await get([GuideCard].self, "guide", [tab]) ?? [] }
    func fishCard(_ k: String) async -> FishCardInfo? { await get(FishCardInfo.self, "fishCard", [k]) }
    func methodFish(_ m: String) async -> [String] { await get([String].self, "methodFish", [m]) ?? [] }
    func photoCredits() async -> [PhotoCredit] { await getAsync([PhotoCredit].self, "photoCredits") ?? [] }
}

/// Lưu trữ khoá → chuỗi cho localStorage của JS: giữ trong bộ nhớ, ghi xuống tệp (mỗi khoá 1 tệp).
final class KVStore: @unchecked Sendable {
    private var mem: [String: String?] = [:]
    private let lock = NSLock()
    private let dir: URL = {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("ConNuoc/store", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()
    private let io = DispatchQueue(label: "connuoc.store", qos: .utility)

    private func file(_ k: String) -> URL {
        let safe = k.data(using: .utf8)!.base64EncodedString().replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "+", with: "-")
        return dir.appendingPathComponent(safe)
    }

    func get(_ k: String) -> String? {
        lock.lock(); defer { lock.unlock() }
        if let v = mem[k] { return v }
        let v = try? String(contentsOf: file(k), encoding: .utf8)
        mem[k] = .some(v)
        return v
    }

    func set(_ k: String, _ v: String?) {
        lock.lock(); mem[k] = .some(v); lock.unlock()
        let f = file(k)
        io.async {
            if let v { try? v.write(to: f, atomically: true, encoding: .utf8) } else { try? FileManager.default.removeItem(at: f) }
        }
    }
}

struct EngineState: Codable {
    var water: String
    var fish: [String]
    var methods: [String]
}

struct EngineStatus: Decodable {
    let online: Bool
    let cachedAt: Double
    let lastUpd: Double
    let coastal: Bool?
    let fetchOk: Bool
}
