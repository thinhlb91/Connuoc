// Trạng thái dùng chung toàn app: tab đang mở, vị trí hiện tại, yêu cầu mở bản đồ tại 1 điểm, số cảnh báo chưa đọc.
import SwiftUI
import CoreLocation
import MapKit
import Combine

struct GeoPoint: Hashable, Identifiable {
    let lat: Double
    let lon: Double
    var name: String = ""
    var id: String { Fmt.coord(lat) + "," + Fmt.coord(lon) }
    var coordinate: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: lat, longitude: lon) }
}

final class LocationModel: NSObject, ObservableObject, CLLocationManagerDelegate {
    @Published var current: GeoPoint?
    @Published var denied = false
    private let manager = CLLocationManager()

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
    }

    func start() {
        let st = manager.authorizationStatus
        if st == .notDetermined { manager.requestWhenInUseAuthorization() }
        else if st == .authorizedWhenInUse || st == .authorizedAlways { manager.requestLocation() }
        else { DispatchQueue.main.async { self.denied = true } }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let st = manager.authorizationStatus
        if st == .authorizedWhenInUse || st == .authorizedAlways { manager.requestLocation() }
        DispatchQueue.main.async { self.denied = (st == .denied || st == .restricted) }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let l = locations.last else { return }
        let p = GeoPoint(lat: l.coordinate.latitude, lon: l.coordinate.longitude, name: "Vị trí của tôi")
        DispatchQueue.main.async { self.current = p }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}
}

@MainActor
final class AppModel: ObservableObject {
    @Published var tab: AppTab = .today
    @Published var mapFocus: GeoPoint?
    @Published var unreadAlerts = 0
    let location = LocationModel()
    let api = APIClient.shared
    private var bag = Set<AnyCancellable>()

    init() {
        // vị trí đổi → màn hình đang theo dõi AppModel vẽ lại
        location.objectWillChange
            .receive(on: DispatchQueue.main)
            .sink { [weak self] _ in self?.objectWillChange.send() }
            .store(in: &bag)
    }

    /// mở tab Bản đồ tại 1 điểm (từ sự kiện, hồ sơ, điểm theo dõi)
    func showOnMap(_ p: GeoPoint) {
        mapFocus = p
        tab = .map
    }

    /// điểm mặc định khi chưa có vị trí: trung tâm TP.HCM
    var here: GeoPoint { location.current ?? GeoPoint(lat: 10.7769, lon: 106.7009, name: "TP.HCM (mặc định)") }
}
