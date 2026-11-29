import Foundation
import CoreLocation
import UserNotifications

// MARK: - Vị trí (CoreLocation)

@MainActor
final class LocationService: NSObject, CLLocationManagerDelegate {
    static let shared = LocationService()
    private let mgr = CLLocationManager()
    private var waiters: [CheckedContinuation<CLLocation?, Never>] = []

    override init() {
        super.init()
        mgr.delegate = self
        mgr.desiredAccuracy = kCLLocationAccuracyBest
    }

    var denied: Bool {
        let s = mgr.authorizationStatus
        return s == .denied || s == .restricted
    }

    /// Đã được phép dùng vị trí (để đo lặng lẽ mà không bật hộp hỏi quyền).
    var authorized: Bool {
        let s = mgr.authorizationStatus
        return s == .authorizedWhenInUse || s == .authorizedAlways
    }

    /// Lấy vị trí hiện tại (hỏi quyền nếu cần). nil = bị từ chối / không lấy được / quá `timeout` giây.
    /// `maxAge` > 0: dùng luôn vị trí máy vừa đo trong khoảng đó (nhanh, không chờ GPS).
    func current(timeout: Double = 15, maxAge: Double = 0) async -> CLLocation? {
        if denied { return nil }
        if maxAge > 0, let l = mgr.location, -l.timestamp.timeIntervalSinceNow < maxAge, l.horizontalAccuracy >= 0, l.horizontalAccuracy < 1500 {
            return l
        }
        let guardTask = Task { [weak self] in
            try? await Task.sleep(for: .seconds(timeout))
            if !Task.isCancelled { self?.finish(nil) }
        }
        defer { guardTask.cancel() }
        return await withCheckedContinuation { c in
            waiters.append(c)
            if mgr.authorizationStatus == .notDetermined { mgr.requestWhenInUseAuthorization() }
            else { mgr.requestLocation() }
        }
    }

    private func finish(_ l: CLLocation?) {
        let w = waiters; waiters.removeAll()
        w.forEach { $0.resume(returning: l) }
    }

    nonisolated func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        Task { @MainActor in
            guard !self.waiters.isEmpty else { return }
            switch m.authorizationStatus {
            case .authorizedWhenInUse, .authorizedAlways: m.requestLocation()
            case .denied, .restricted: self.finish(nil)
            default: break
            }
        }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didUpdateLocations locs: [CLLocation]) {
        Task { @MainActor in self.finish(locs.last) }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in self.finish(nil) }
    }

    /// Tên nơi (phường/xã, tỉnh) bằng tiếng Việt.
    static func placeName(lat: Double, lon: Double) async -> String? {
        let g = CLGeocoder()
        guard let p = try? await g.reverseGeocodeLocation(CLLocation(latitude: lat, longitude: lon), preferredLocale: Locale(identifier: "vi_VN")).first else { return nil }
        let parts = [p.subLocality ?? p.locality, p.administrativeArea ?? p.locality].compactMap { $0 }
        var seen = Set<String>()
        let uniq = parts.filter { seen.insert($0).inserted }
        return uniq.isEmpty ? p.name : uniq.joined(separator: ", ")
    }
}

// MARK: - Thông báo nhắc giờ cá ăn

enum Notifier {
    static func requestPermission() async -> Bool {
        (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    /// Nhắc trước khung giờ đẹp nhất mỗi ngày 30 phút (chỉ khung ≥ 60%), 3 ngày tới.
    static func schedule(_ wins: [Window], place: String) {
        let c = UNUserNotificationCenter.current()
        c.removePendingNotificationRequests(withIdentifiers: (0..<7).map { "bite-\($0)" })
        let now = Date().timeIntervalSince1970 * 1000
        for (i, w) in wins.enumerated() where w.avg >= 60 {
            guard let t = w.t else { continue }
            let at = t - 30 * 60_000
            if at < now + 5 * 60_000 { continue }
            let content = UNMutableNotificationContent()
            content.title = "Sắp tới giờ cá ăn đẹp"
            content.body = String(format: "%02d:00–%02d:00 · %d%% tại %@", w.b, w.e % 24, w.avg, place)
            content.sound = .default
            let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: Date(timeIntervalSince1970: at / 1000))
            c.add(UNNotificationRequest(identifier: "bite-\(i)", content: content, trigger: UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)))
        }
    }

    static func cancelAll() {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: (0..<7).map { "bite-\($0)" })
    }
}
