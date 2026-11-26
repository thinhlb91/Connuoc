import Foundation
import Observation
import SwiftUI

struct Place: Codable, Hashable {
    var lat: Double
    var lon: Double
    var name: String
    var src: String
}

/// Trạng thái chung của app: lựa chọn của người dùng, vị trí, dự báo, "ở đây có cá gì", dữ liệu tĩnh.
/// Mọi tính toán & tải dữ liệu đi qua Engine (logic dùng chung với bản web).
@MainActor
@Observable
final class AppState {
    // dữ liệu tĩnh (từ engine)
    var catalog: Catalog?
    var spots: [Spot] = []
    var spotsVersion = 0
    var fishByKey: [String: Fish] = [:]
    var waterByKey: [String: WaterType] = [:]
    var habByKey: [String: Habitat] = [:]

    // lựa chọn (lưu trong máy)
    var water: String = "ngot" { didSet { save() } }
    var fish: [String] = [] { didSet { save() } }
    var methods: [String] = [] { didSet { save() } }
    var place: Place? { didSet { save() } }
    var notify: Bool = false { didSet { save() } }

    // dự báo
    var forecast: Forecast?
    var here: HereInfo?
    var day: Int = 0
    var hour: Int?
    var loading = false
    var updating = false
    var loadingText = ""
    var lastUpdate: Date?
    var offlineSince: Date?
    var message: String?
    /// tăng mỗi khi dữ liệu bản đồ (cộng đồng, pha bắt) đổi
    var mapVersion = 0

    @ObservationIgnored private var ready = false
    @ObservationIgnored private var refreshTask: Task<Void, Never>?
    @ObservationIgnored private var hereTask: Task<Void, Never>?
    @ObservationIgnored private var dashTask: Task<Void, Never>?

    init() {
        let d = UserDefaults.standard
        water = d.string(forKey: "water") ?? "ngot"
        fish = d.stringArray(forKey: "fish") ?? []
        methods = d.stringArray(forKey: "methods") ?? []
        notify = d.bool(forKey: "notify")
        if let data = d.data(forKey: "place") { place = try? JSONDecoder().decode(Place.self, from: data) }
        ready = true
    }

    private func save() {
        guard ready else { return }
        let d = UserDefaults.standard
        d.set(water, forKey: "water"); d.set(fish, forKey: "fish"); d.set(methods, forKey: "methods"); d.set(notify, forKey: "notify")
        if let p = place, let data = try? JSONEncoder().encode(p) { d.set(data, forKey: "place") } else { d.removeObject(forKey: "place") }
    }

    // MARK: - khởi động

    func boot() async {
        let eng = Engine.shared
        eng.onNotify = { [weak self] kind in
            Task { @MainActor in self?.handle(kind) }
        }
        if let c = await eng.catalog() {
            catalog = c
            fishByKey = Dictionary(uniqueKeysWithValues: c.fish.map { ($0.key, $0) })
            waterByKey = Dictionary(uniqueKeysWithValues: c.waters.map { ($0.key, $0) })
            habByKey = Dictionary(uniqueKeysWithValues: c.habs.map { ($0.key, $0) })
        }
        await eng.setState(engineState)
        if let p = place {
            // 1) hiện dự báo NGAY từ dữ liệu đã lưu trên máy (không chờ mạng)
            _ = await eng.warm(p)
            await recompute()
            // 2) thời tiết mới tải ngầm, xong thì tự vẽ lại
            Task {
                updating = true
                apply(await eng.refresh())
                updating = false
                await recompute()
                _ = await eng.call("hereLoad")
                await rescheduleNotifications()
            }
        }
        // 3) những thứ không cần cho màn hình đầu: chạy song song, không chặn
        Task { spots = await eng.spots(); spotsVersion += 1 }
        Task { await eng.boot() }
        Task {
            await eng.cdSync()
            spots = await eng.spots(); spotsVersion += 1
        }
        Task { try? await Task.sleep(for: .seconds(2)); await eng.prefetch() }
        startAutoRefresh()
    }

    /// JS báo dữ liệu đổi → vẽ lại phần tương ứng (gộp nhiều lần báo liên tiếp)
    private func handle(_ kind: String) {
        if kind.hasPrefix("toast:") { message = String(kind.dropFirst(6)); return }
        switch kind {
        case "here":
            hereTask?.cancel()
            hereTask = Task { try? await Task.sleep(for: .milliseconds(250)); if !Task.isCancelled { await reloadHere() } }
        case "dash":
            dashTask?.cancel()
            dashTask = Task { try? await Task.sleep(for: .milliseconds(150)); if !Task.isCancelled { await recompute() } }
        case "map":
            Task { spots = await Engine.shared.spots(); spotsVersion += 1; mapVersion += 1 }
        default: break
        }
    }

    private func startAutoRefresh() {
        refreshTask?.cancel()
        refreshTask = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(600))
                guard let self, self.place != nil else { continue }
                await self.refresh(quiet: true)
            }
        }
    }

    // MARK: - dự báo

    var engineState: EngineState { EngineState(water: water, fish: fish, methods: methods) }

    private func apply(_ st: EngineStatus?) {
        guard let st else { return }
        if st.online && st.cachedAt == 0 { lastUpdate = Date(timeIntervalSince1970: st.lastUpd / 1000); offlineSince = nil }
        else if st.cachedAt > 0 { offlineSince = Date(timeIntervalSince1970: st.cachedAt / 1000) }
        else { offlineSince = nil }
    }

    /// Tải thời tiết mới (+ KTTV) rồi tính lại dự báo.
    func refresh(quiet: Bool = false) async {
        guard place != nil else { return }
        if !quiet { loading = true; loadingText = "Đang cập nhật…" }
        let st = await Engine.shared.refresh()
        apply(st)
        await recompute()
        loading = false
        if !quiet { message = st?.fetchOk == true ? "Đã cập nhật dữ liệu mới" : "Không kết nối được – dùng dữ liệu đã lưu / tính tại máy" }
        await rescheduleNotifications()
    }

    /// Tính lại dự báo (không tải mạng) – khi đổi ngày, giờ, loài, độ sâu…
    func recompute() async {
        guard place != nil else { return }
        await Engine.shared.setState(engineState)
        if let f = await Engine.shared.forecast(day: day, hour: hour) {
            withAnimation(.easeOut(duration: 0.2)) { forecast = f }
        }
        await reloadHere()
    }

    /// Sau khi đổi loại nước / loài / cách câu: tính lại dự báo; đổi loại nước thì tải lại "ở đây có cá gì"
    func applySetup() async {
        await Engine.shared.setState(engineState)
        if place != nil { _ = await Engine.shared.call("hereLoad") }
        await recompute()
    }

    func reloadHere() async {
        guard place != nil else { here = nil; return }
        here = await Engine.shared.here()
    }

    func selectDay(_ d: Int) {
        day = d; hour = nil
        Task { await recompute() }
    }

    func selectHour(_ h: Int?) {
        hour = h
        Task { await recompute() }
    }

    func setPlace(_ p: Place) async {
        place = p
        day = 0; hour = nil
        here = nil
        let eng = Engine.shared
        await eng.setState(engineState)
        // hiện dự báo ngay (dữ liệu đã lưu nếu cùng chỗ, không thì điều kiện mặc định), thời tiết mới tải ngầm
        apply(await eng.warm(p))
        await recompute()
        updating = true
        apply(await eng.refresh())
        updating = false
        await recompute()
        _ = await eng.call("hereLoad")
        await rescheduleNotifications()
    }

    func setWater(_ w: String) {
        water = w
        fish = fish.filter { fishByKey[$0]?.waters.contains(w) ?? false }
    }

    func useGPS() async -> Bool {
        loading = true; loadingText = "Đang lấy vị trí chính xác…"
        guard let l = await LocationService.shared.current() else { loading = false; return false }
        loading = false
        let lat = l.coordinate.latitude, lon = l.coordinate.longitude
        var name = "Vị trí của bạn"
        if let n = await LocationService.placeName(lat: lat, lon: lon) { name = n }
        else if let s = nearestSpot(lat: lat, lon: lon), s.1 < 3 { name = s.0.name }
        await setPlace(Place(lat: lat, lon: lon, name: name, src: "GPS"))
        return true
    }

    func nearestSpot(lat: Double, lon: Double) -> (Spot, Double)? {
        var best: (Spot, Double)?
        for s in spots {
            let d = distKm(lat, lon, s.lat, s.lon)
            if best == nil || d < best!.1 { best = (s, d) }
        }
        return best
    }

    // MARK: - độ sâu, nơi câu, loài của tôi

    func setDepth(_ d: Double?) async {
        await Engine.shared.setDepth(d)
        await recompute()
    }

    func setHab(_ h: String?) async {
        await Engine.shared.setHab(h)
        await reloadHere()
    }

    func setMyFish(_ keys: [String]) async {
        await Engine.shared.setMyFish(keys)
        await reloadHere()
    }

    /// Điều kiện tay khi mất mạng (trời, gió, áp suất, nhiệt độ nước)
    func setManual(_ m: ManualCond) async {
        await Engine.shared.setManual(m)
        await recompute()
    }

    // MARK: - thông báo

    func rescheduleNotifications() async {
        guard notify, let p = place else { return }
        let wins = await Engine.shared.bestTimes(days: 3)
        Notifier.schedule(wins, place: p.name)
    }

    func toggleNotify() async {
        if notify { notify = false; Notifier.cancelAll(); message = "Đã tắt nhắc giờ cá ăn"; return }
        guard await Notifier.requestPermission() else { message = "Hãy bật thông báo cho Con Nước trong Cài đặt"; return }
        notify = true
        await rescheduleNotifications()
        message = "Sẽ nhắc trước khung giờ cá ăn đẹp (≥ 60%) trong 3 ngày tới"
    }

    // MARK: - tiện ích

    func fishName(_ k: String) -> String { fishByKey[k]?.name ?? k }
    func waterIcon(_ k: String) -> String { waterByKey[k]?.icon ?? "💧" }
    func waterColor(_ k: String) -> Color { Color(hex: waterByKey[k]?.color ?? "#4FE3C1") }
}

func distKm(_ a: Double, _ b: Double, _ c: Double, _ d: Double) -> Double {
    let r = Double.pi / 180
    let x = pow(sin((c - a) * r / 2), 2) + cos(a * r) * cos(c * r) * pow(sin((d - b) * r / 2), 2)
    return 2 * 6371 * asin(sqrt(x))
}
