import Foundation
import Observation
import SwiftUI

struct Place: Codable, Hashable {
    var lat: Double
    var lon: Double
    var name: String
    var src: String

    /// Vị trí lấy từ GPS = chế độ "theo tôi": app tự đổi khi bạn đến chỗ mới.
    /// Chọn điểm câu / dán toạ độ = "ghim": app giữ nguyên, chỉ nhắc khi bạn ở xa.
    var follows: Bool { src == "GPS" }
}

/// Bạn đang ở xa điểm đã ghim → gợi ý xem dự báo tại chỗ đang đứng.
struct AwayHint: Equatable {
    var here: Place
    var km: Double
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
    /// Các nơi đã xem gần đây (mới nhất trước) – đổi qua lại 1 chạm
    var recents: [Place] = [] { didSet { save() } }
    /// Bãi yêu thích ⭐ – ghim lâu dài, thứ tự do người dùng thêm (không tự xáo như "Gần đây")
    var favorites: [Place] = [] { didSet { save() } }

    // vị trí thật của người dùng (lần đo gần nhất) & gợi ý khi đang ở xa điểm ghim
    var me: Place?
    var away: AwayHint?
    @ObservationIgnored private var keptPin: String?
    @ObservationIgnored private var locating = false
    @ObservationIgnored private var lastLocate: Date?
    @ObservationIgnored private var booted = false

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
        if let data = d.data(forKey: "recents") { recents = (try? JSONDecoder().decode([Place].self, from: data)) ?? [] }
        if let data = d.data(forKey: "favorites") { favorites = (try? JSONDecoder().decode([Place].self, from: data)) ?? [] }
        ready = true
    }

    private func save() {
        guard ready else { return }
        let d = UserDefaults.standard
        d.set(water, forKey: "water"); d.set(fish, forKey: "fish"); d.set(methods, forKey: "methods"); d.set(notify, forKey: "notify")
        if let p = place, let data = try? JSONEncoder().encode(p) { d.set(data, forKey: "place") } else { d.removeObject(forKey: "place") }
        if let data = try? JSONEncoder().encode(recents) { d.set(data, forKey: "recents") }
        if let data = try? JSONEncoder().encode(favorites) { d.set(data, forKey: "favorites") }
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
                // 4) bạn đang ở đâu? (chỉ khi đã có quyền vị trí – không hỏi quyền lúc mở app).
                //    Chạy sau khi tải xong để không chồng 2 lần tải thời tiết cho 2 nơi khác nhau.
                booted = true
                await locateMe(force: true)
            }
        } else {
            booted = true
        }
        if place == nil, LocationService.shared.authorized {
            // lần đầu nhưng đã cho phép vị trí → vào thẳng dự báo tại chỗ, không bắt chọn
            Task { _ = await useGPS(quiet: true) }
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
        away = nil
        remember(p)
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

    func useGPS(quiet: Bool = false) async -> Bool {
        if !quiet { loading = true; loadingText = "Đang lấy vị trí của bạn…" }
        guard let l = await LocationService.shared.current(timeout: 15, maxAge: 60) else { loading = false; return false }
        loading = false
        let lat = l.coordinate.latitude, lon = l.coordinate.longitude
        let p = Place(lat: lat, lon: lon, name: await nameFor(lat: lat, lon: lon), src: "GPS")
        me = p
        await setPlace(p)
        return true
    }

    private func nameFor(lat: Double, lon: Double) async -> String {
        if let s = nearestSpot(lat: lat, lon: lon), s.1 < 1.5 { return s.0.name }
        if let n = await LocationService.placeName(lat: lat, lon: lon) { return n }
        return "Vị trí của bạn"
    }

    /// Mỗi lần mở app / quay lại app: đo lại vị trí (lặng lẽ, chỉ khi đã có quyền).
    /// - Đang "theo tôi" (GPS) và đã đi xa > 3 km → tự chuyển dự báo sang chỗ mới.
    /// - Đang ghim một điểm và bạn ở xa > 25 km → hiện gợi ý "Xem dự báo ở đây", không tự đổi
    ///   (người câu hay xem trước điểm sắp đi, đổi tự động sẽ phá kế hoạch).
    func locateMe(force: Bool = false) async {
        guard booted, LocationService.shared.authorized, !locating else { return }
        if !force, let t = lastLocate, Date().timeIntervalSince(t) < 90 { return }
        locating = true; defer { locating = false; lastLocate = Date() }
        guard let l = await LocationService.shared.current(timeout: 10, maxAge: 300) else { return }
        let lat = l.coordinate.latitude, lon = l.coordinate.longitude
        guard let p = place else { return }
        let km = distKm(p.lat, p.lon, lat, lon)
        if let m = me, distKm(m.lat, m.lon, lat, lon) < 1 { me = Place(lat: lat, lon: lon, name: m.name, src: "GPS") }
        else { me = Place(lat: lat, lon: lon, name: await nameFor(lat: lat, lon: lon), src: "GPS") }
        guard let here = me else { return }
        if p.follows {
            if km > 3 {
                await setPlace(here)
                message = "📍 Đã chuyển về \(here.name) – theo vị trí của bạn"
            }
        } else if km > 25, keptPin != pinKey(p) {
            withAnimation { away = AwayHint(here: here, km: km) }
        } else {
            away = nil
        }
    }

    /// "Xem dự báo ở đây" từ gợi ý → chuyển sang chế độ theo tôi.
    func acceptAway() async {
        guard let a = away else { return }
        await setPlace(a.here)
    }

    /// "Giữ điểm này" → không nhắc lại cho điểm ghim này trong lần dùng app này.
    func keepPin() {
        if let p = place { keptPin = pinKey(p) }
        withAnimation { away = nil }
    }

    private func pinKey(_ p: Place) -> String { String(format: "%.3f,%.3f", p.lat, p.lon) }

    /// Lưu vào "Gần đây": tối đa 6 nơi, gộp nơi trùng (< 1 km), vị trí GPS chỉ giữ 1 bản mới nhất.
    private func remember(_ p: Place) {
        var list = recents.filter { distKm($0.lat, $0.lon, p.lat, p.lon) >= 1 && !(p.follows && $0.follows) }
        list.insert(p, at: 0)
        recents = Array(list.prefix(6))
    }

    func forget(_ p: Place) {
        recents.removeAll { $0 == p }
    }

    // MARK: - bãi yêu thích & đổi nhanh

    func isFavorite(_ p: Place) -> Bool { favorites.contains { distKm($0.lat, $0.lon, p.lat, p.lon) < 0.5 } }

    /// Thêm / bỏ ⭐. Lưu một nơi đo bằng GPS thành bãi yêu thích = ghim cố định chỗ đó
    /// (chọn lại sau này sẽ xem đúng bãi đó, không nhảy theo vị trí của bạn).
    func toggleFavorite(_ p: Place) {
        if isFavorite(p) {
            favorites.removeAll { distKm($0.lat, $0.lon, p.lat, p.lon) < 0.5 }
            message = "Đã bỏ \(p.name) khỏi bãi yêu thích"
        } else {
            var f = p
            if f.follows { f.src = "Bãi đã lưu" }
            favorites.append(f)
            message = "⭐ Đã lưu \(p.name) vào bãi yêu thích"
        }
    }

    /// Các nơi để đổi nhanh trên màn Dự báo: ⭐ yêu thích trước, rồi gần đây (bỏ nơi đang xem, bỏ trùng).
    var quickPlaces: [Place] {
        var out: [Place] = []
        for p in favorites + recents.filter({ !$0.follows }) {
            if let cur = place, distKm(cur.lat, cur.lon, p.lat, p.lon) < 0.5 { continue }
            if out.contains(where: { distKm($0.lat, $0.lon, p.lat, p.lon) < 0.5 }) { continue }
            out.append(p)
        }
        return Array(out.prefix(8))
    }

    /// Vuốt ngang tên bãi: vòng cố định [Vị trí của tôi, ⭐1, ⭐2, …] – thứ tự không đổi nên dễ nhớ.
    func cyclePlace(_ step: Int) async {
        var ring: [Place?] = [nil] // nil = theo vị trí của tôi
        ring += favorites.map { Optional($0) }
        guard ring.count > 1, let cur = place else {
            message = "Bấm ⭐ để lưu bãi quen – sau đó vuốt ngang tên bãi để đổi nhanh"
            return
        }
        let idx = cur.follows ? 0 : (ring.firstIndex { $0.map { distKm($0.lat, $0.lon, cur.lat, cur.lon) < 0.5 } ?? false } ?? 0)
        let next = ring[(idx + step + ring.count) % ring.count]
        if let n = next { await setPlace(n) }
        else if !(await useGPS()) { message = "Không lấy được vị trí. Bật quyền Vị trí cho Con Nước trong Cài đặt." }
    }

    /// Khoảng cách từ bạn tới một điểm (nếu đã biết vị trí của bạn)
    func kmFromMe(_ lat: Double, _ lon: Double) -> Double? {
        guard let m = me else { return nil }
        return distKm(m.lat, m.lon, lat, lon)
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
        // đang theo vị trí: nhắc ghi rõ là chỗ bạn đang ở (cập nhật lại mỗi lần mở app / đổi chỗ)
        Notifier.schedule(wins, place: p.follows ? "\(p.name) (gần bạn)" : p.name)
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
