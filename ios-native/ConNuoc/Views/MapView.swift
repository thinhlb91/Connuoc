import SwiftUI
import MapKit

struct MapLayers: Equatable {
    var water = true
    var occ = false
    var wq = true
    var eat = false
}

/// Điều cần mở khi chạm vào bản đồ / danh sách
enum MapPick: Identifiable {
    case spot(Spot)
    case water(WaterTarget)
    case occ(Int, String)
    case legend
    var id: String {
        switch self {
        case .spot(let s): return "s\(s.id)"
        case .water(let w): return "w\(w.lat),\(w.lon)"
        case .occ(let i, let t): return "o\(t)\(i)"
        case .legend: return "legend"
        }
    }
}

struct WaterTarget: Hashable {
    let lat: Double
    let lon: Double
    let hab: String
    let name: String
    let kind: String
    var flow: Bool = false
    var onWater: Bool = true      // chạm trúng hình vùng nước trên bản đồ
}

/// Vị trí & mức zoom hiện tại của bản đồ – cập nhật khi kéo mà không làm SwiftUI vẽ lại cả màn hình
final class MapRegionSink {
    var center: CLLocationCoordinate2D?
    var zoom = 10.0
}

/// Bản đồ MapKit (hoặc danh sách): điểm câu, vùng nước, ghi nhận cá, ô nhiễm & mặn, dòng chảy – như tab Bản đồ của web.
struct SpotsMapView: View {
    @Environment(AppState.self) private var app
    @Binding var tab: Int
    @AppStorage("mapMode") private var mode = 0            // 0 bản đồ · 1 danh sách
    @AppStorage("cdLayer") private var cdOn = false        // lớp "🐠 Pha bắt & điểm câu" (mặc định tắt như web)
    @AppStorage("occLayer") private var occOn = false
    @AppStorage("eatLayer") private var eatOn = false
    @AppStorage("spotLayer") private var spotOn = true     // điểm câu biên soạn (tắt được như các lớp khác)     // chế độ "An toàn ăn cá"
    @State private var filter = "all"
    @State private var hab: String?
    @State private var pick: MapPick?
    @State private var satellite = false
    @State private var recenter = 0
    @State private var layers = MapLayers()
    @State private var status = ""
    @State private var flow: FlowInfo?
    @State private var flowTick = 0                       // tăng mỗi lần có kết quả mới → bản đồ luôn vẽ lại (kể cả chọn lại chỗ cũ)
    @State private var flowTarget: WaterTarget?           // lần bấm giữ mới nhất – kết quả của lần cũ về muộn thì bỏ
    @State private var shown: MapSpotList?
    @State private var region = MapRegionSink()          // vị trí bản đồ – lớp tham chiếu, không làm SwiftUI vẽ lại khi kéo
    @State private var candidates: [Spot] = []

    private let filters: [(String, String)] = [("all", "Tất cả"), ("mine", "Hợp loài tôi chọn"), ("ngot", "🏞️ Ngọt"), ("lo", "🌿 Lợ"), ("man", "🌊 Mặn"), ("occ", "🐟 Ghi nhận cá")]

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                controls
                ZStack(alignment: .bottom) {
                    if mode == 0 { map.overlay(alignment: .top) { eatBar.padding(.top, 8) } } else { MapListView(filter: filter, hab: hab, shown: shown, ref: ref, onPick: { pick = $0 }) }
                    if mode == 0, !status.isEmpty || flow != nil {
                        HStack(spacing: 8) {
                            Text(flow != nil ? "Đang hiện dòng chảy – bấm ✕ để tắt" : status).font(.caption).lineLimit(2)
                            if flow != nil { Button { flow = nil; flowTick += 1 } label: { Image(systemName: "xmark.circle.fill") } }
                        }
                        .padding(.horizontal, 12).padding(.vertical, 8).background(.ultraThinMaterial, in: Capsule())
                        .padding(.bottom, 16).padding(.horizontal, 12)
                    }
                }
            }
            .background(Theme.bg.ignoresSafeArea())
            .navigationTitle("Bản đồ")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    Picker("", selection: $mode) { Text("Bản đồ").tag(0); Text("Danh sách").tag(1) }.pickerStyle(.segmented).frame(width: 210)
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Toggle("🍽️ An toàn ăn cá (tô màu vùng nước)", isOn: $eatOn)
                        Toggle("📍 Điểm câu biên soạn", isOn: $spotOn)
                        Toggle("💧 Vùng nước (sông, kênh, hồ, ao)", isOn: $layers.water)
                        Toggle("🐠 Pha bắt & điểm câu (dữ liệu)", isOn: $cdOn)
                        Toggle("🐟 Ghi nhận cá (iNaturalist, GBIF)", isOn: $occOn)
                        Toggle("⚠️ Ô nhiễm & độ mặn", isOn: $layers.wq)
                        Toggle("🛰️ Ảnh vệ tinh", isOn: $satellite)
                        Divider()
                        Button { openGoogleMaps() } label: { Label("Mở Google Maps tại đây", systemImage: "map") }
                        Button { pick = .legend } label: { Label("Chú thích", systemImage: "info.circle") }
                    } label: { Image(systemName: "square.3.layers.3d") }
                }
            }
            .sheet(item: $pick) { p in
                switch p {
                case .spot(let s): SpotDetailView(spot: s, tab: $tab).presentationDetents([.medium, .large])
                case .water(let w): WaterInfoView(target: w, tab: $tab, onFlow: w.flow ? { f in if flowTarget == w { flow = f; flowTick += 1 } } : nil).presentationDetents([.medium, .large])
                case .occ(let i, let t): OccInfoView(id: i, tag: t).presentationDetents([.medium, .large])
                case .legend: LegendView().presentationDetents([.medium, .large])
                }
            }
            .task(id: reloadKey) { await reloadSpots() }
            .onChange(of: occOn) { _, v in layers.occ = v }
            .onChange(of: eatOn) { _, v in layers.eat = v; if v { layers.water = true } }
            .onChange(of: layers.water) { _, v in if !v { eatOn = false } }
            .onAppear { layers.occ = occOn; layers.eat = eatOn; if eatOn { layers.water = true } }
        }
    }

    /// Nút bật nhanh / chú thích màu của chế độ "An toàn ăn cá"
    @ViewBuilder private var eatBar: some View {
        if eatOn {
            HStack(spacing: 10) {
                Text("🍽️").font(.caption)
                dot("#4FE3C1", "Ít rủi ro"); dot("#FFC36B", "Hạn chế"); dot("#E5534B", "Không nên ăn"); dot("#8C97B2", "Đang tính")
                Button { eatOn = false } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.mute) }
            }
            .padding(.horizontal, 12).padding(.vertical, 7).background(.ultraThinMaterial, in: Capsule())
        } else {
            HStack { Spacer()
                Button { eatOn = true } label: { Text("🍽️ An toàn ăn cá").font(.caption.weight(.semibold)).padding(.horizontal, 12).padding(.vertical, 7).background(.ultraThinMaterial, in: Capsule()) }
                    .buttonStyle(.plain)
            }.padding(.horizontal, 12)
        }
    }
    private func dot(_ hex: String, _ t: String) -> some View {
        HStack(spacing: 4) { Circle().fill(Color(hex: hex)).frame(width: 9, height: 9); Text(t).font(.caption2) }
    }

    private var ref: CLLocationCoordinate2D {
        if let p = app.place { return CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon) }
        return region.center ?? CLLocationCoordinate2D(latitude: 14.5, longitude: 107.5)
    }

    private var controls: some View {
        VStack(spacing: 6) {
            ScrollView(.horizontal) {
                HStack(spacing: 6) {
                    ForEach(filters, id: \.0) { f in Chip(text: f.1, on: filter == f.0) { filter = f.0; hab = nil } }
                }.padding(.horizontal, 12)
            }.scrollIndicators(.hidden)
            if app.waterByKey[filter] != nil {
                ScrollView(.horizontal) {
                    HStack(spacing: 6) {
                        ForEach((app.catalog?.habs ?? []).filter { $0.water == filter }) { h in
                            Chip(text: "\(h.icon) \(h.name)", on: hab == h.key) { hab = hab == h.key ? nil : h.key }
                        }
                    }.padding(.horizontal, 12)
                }.scrollIndicators(.hidden)
            }
            HStack {
                Text(summary).font(.caption).foregroundStyle(Theme.mute).lineLimit(2)
                Spacer()
                if mode == 0 {
                    Button { recenter += 1 } label: { Image(systemName: "location.fill").font(.caption).padding(8).background(Theme.card2, in: Circle()) }
                }
            }.padding(.horizontal, 12)
        }
        .padding(.vertical, 6)
        .background(Theme.bg.ignoresSafeArea())
    }

    private var summary: String {
        switch filter {
        case "occ": return "Ghi nhận cá iNaturalist/GBIF theo ô ~2 km"
        default:
            guard let s = shown else { return "" }
            if !spotOn && !cdOn { return "Điểm câu đang tắt – bật lại ở nút lớp → 📍 Điểm câu biên soạn" }
            return "\(s.total.formatted()) điểm câu\(s.ids.count < s.total ? " · đang hiện \(s.ids.count.formatted()) (bật lớp 🐠 để thấy hết)" : "")\(s.latest > 0 ? " · pha bắt mới nhất \(Fmt.date(s.latest))" : "")"
        }
    }

    private var map: some View {
        var ly = layers
        if filter == "occ" { ly.occ = true }
        return MapKitView(spots: spotOn || cdOn ? candidates : [], center: app.place, satellite: satellite, recenter: recenter,
                          layers: ly, version: app.mapVersion, flow: flow, flowTick: flowTick,
                          color: { app.waterColor($0) },
                          onPick: { pick = $0 },
                          onStatus: { if status != $0 { status = $0 } },
                          region: region,
                          onLongPress: { lat, lon, f in longPress(lat, lon, f) })
    }

    private var reloadKey: String { "\(filter)|\(hab ?? "")|\(cdOn)|\(app.spotsVersion)|\(app.place?.lat ?? 0)|\(app.fish.joined())" }

    private func reloadSpots() async {
        let r = await Engine.shared.mapSpots(filter: filter, hab: hab, cdOn: cdOn, lat: ref.latitude, lon: ref.longitude)
        let all = app.spots
        candidates = (r?.ids ?? []).compactMap { $0 < all.count ? all[$0] : nil }
        shown = r
    }

    private func openGoogleMaps() {
        let c = region.center ?? ref
        if let u = URL(string: String(format: "https://www.google.com/maps/@%.5f,%.5f,%dz", c.latitude, c.longitude, Int(region.zoom.rounded()))) { UIApplication.shared.open(u) }
    }

    /// Bấm giữ: mở bảng NGAY (tên kênh lấy từ dữ liệu đã tải), lần dòng chảy chạy trong bảng, xong thì vẽ lên bản đồ
    private func longPress(_ lat: Double, _ lon: Double, _ f: WaterFeature?) {
        flow = nil; flowTick += 1
        let w = WaterTarget(lat: lat, lon: lon, hab: f?.hab ?? "song", name: f?.name ?? "", kind: f?.kind ?? "Mặt nước", flow: true, onWater: f != nil)
        flowTarget = w
        pick = .water(w)
    }

}

// MARK: - chú thích & lớp phủ

final class SpotAnnotation: NSObject, MKAnnotation {
    let spot: Spot
    let coordinate: CLLocationCoordinate2D
    var title: String? { spot.name }
    init(_ s: Spot) { spot = s; coordinate = CLLocationCoordinate2D(latitude: s.lat, longitude: s.lon) }
}

final class OccAnnotation: NSObject, MKAnnotation {
    let m: OccMarker
    let coordinate: CLLocationCoordinate2D
    init(_ m: OccMarker) { self.m = m; coordinate = CLLocationCoordinate2D(latitude: m.lat, longitude: m.lon) }
}

final class PolAnnotation: NSObject, MKAnnotation {
    let p: PolMarker
    let coordinate: CLLocationCoordinate2D
    init(_ p: PolMarker) { self.p = p; coordinate = CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon) }
}

final class SalAnnotation: NSObject, MKAnnotation {
    let s: SalMarker
    let coordinate: CLLocationCoordinate2D
    init(_ s: SalMarker) { self.s = s; coordinate = CLLocationCoordinate2D(latitude: s.lat, longitude: s.lon) }
}

/// Ghim nguồn thải (KCN, bãi rác, khu dân cư…) & điểm tính trên đường nước khi đang hiện dòng chảy
final class FlowMarkAnnotation: NSObject, MKAnnotation {
    let icon: String
    let pct: Int
    let coordinate: CLLocationCoordinate2D
    let title: String?
    let subtitle: String?
    init(icon: String, pct: Int, lat: Double, lon: Double, title: String, subtitle: String?) {
        self.icon = icon; self.pct = pct; coordinate = CLLocationCoordinate2D(latitude: lat, longitude: lon); self.title = title; self.subtitle = subtitle
    }
}

/// Sông/kênh gộp thành vài lớp phủ (theo độ dày nét) thay vì hàng nghìn lớp riêng – MapKit vẽ nhanh hơn nhiều
final class WaterLines: MKMultiPolyline {
    var width: CGFloat = 2
}
final class WaterAreas: MKMultiPolygon {}
/// Hình học cho lớp "An toàn ăn cá" (cùng chỉ số với WaterTiles.lines / polys)
struct EatGeo {
    var lines: [EatGrad.Line] = []
    var pts: [[MKMapPoint]] = []
    var rects: [MKMapRect] = []
    var ip: [Int] = []
    var ww: [String] = []
    var polys: [[[MKMapPoint]]] = []     // vòng ngoài + lỗ (đảo, cồn)
    var polyRect: [MKMapRect] = []
    var polyW: [Double] = []
    var inside: [[Int]] = []             // các đoạn đường nằm trong từng mặt nước
    /// mặt nước bị cắt thành nhiều mảnh theo ô bản đồ: gộp các mảnh cùng 1 sông/hồ (cùng loại, tên, chạm nhau) → gốc nhóm
    var root: [Int] = []
    /// các đoạn đường tim nằm trong cả nhóm (chỉ ở phần tử gốc) – tô mỗi mảnh theo đường tim của cả con sông, không theo màu trung bình từng mảnh
    var groupRuns: [Int: [Int]] = [:]
}

/// Lớp tô màu "An toàn ăn cá" có DẢI MÀU pha loãng: 1 lớp phủ, vẽ bằng EatFieldRenderer
final class EatField: NSObject, MKOverlay {
    /// 1 đường tô màu theo từng đỉnh; wMP > 0: bề rộng theo mét (đổi ra điểm bản đồ), 0: theo điểm ảnh màn hình
    struct Run { let pts: [MKMapPoint]; let val: [Double?]; let rect: MKMapRect; let wMP: Double }
    /// mặt nước: tô nền theo giá trị trung bình rồi vẽ các dải màu bên trong (cắt theo mép mặt nước)
    struct Area { let rings: [[MKMapPoint]]; let rect: MKMapRect; let fill: Double?; let runs: [Run] }
    let lines: [Run]
    let areas: [Area]
    let lineW: CGFloat
    let boundingMapRect: MKMapRect
    var coordinate: CLLocationCoordinate2D { MKMapPoint(x: boundingMapRect.midX, y: boundingMapRect.midY).coordinate }
    init(lines: [Run], areas: [Area], lineW: CGFloat) {
        self.lines = lines; self.areas = areas; self.lineW = lineW
        var r = MKMapRect.null
        for l in lines { r = r.union(l.rect) }
        for a in areas { r = r.union(a.rect) }
        boundingMapRect = r.isNull ? MKMapRect(x: 0, y: 0, width: 1, height: 1) : r.insetBy(dx: -2000, dy: -2000)
    }
    var isEmpty: Bool { lines.isEmpty && areas.isEmpty }
}

final class EatFieldRenderer: MKOverlayRenderer {
    /// 0 ít rủi ro (ngọc) → 1 hạn chế (vàng cam) → 2 không nên ăn (đỏ), nội suy liên tục
    private static let stops: [(CGFloat, CGFloat, CGFloat)] = [(79, 227, 193), (255, 195, 107), (229, 83, 75)]
    static func color(_ v: Double) -> CGColor {
        let x = max(0, min(2, v)), i = min(1, Int(x)), t = CGFloat(x - Double(i))
        let a = stops[i], b = stops[i + 1]
        return CGColor(red: (a.0 + (b.0 - a.0) * t) / 255, green: (a.1 + (b.1 - a.1) * t) / 255, blue: (a.2 + (b.2 - a.2) * t) / 255, alpha: 1)
    }

    override func draw(_ mapRect: MKMapRect, zoomScale: MKZoomScale, in ctx: CGContext) {
        guard let f = overlay as? EatField else { return }
        ctx.setLineCap(.round); ctx.setLineJoin(.round)
        let pad = mapRect.insetBy(dx: -mapRect.size.width * 0.25, dy: -mapRect.size.height * 0.25)
        for a in f.areas where a.rect.intersects(pad) {
            let path = CGMutablePath()
            for r in a.rings {
                guard let p0 = r.first else { continue }
                path.move(to: point(for: p0))
                for p in r.dropFirst() { path.addLine(to: point(for: p)) }
                path.closeSubpath()
            }
            ctx.saveGState()
            ctx.addPath(path); ctx.clip(using: .evenOdd)
            // vẽ đục trong 1 lớp rồi phủ cả lớp 50% → các nét dày chồng nhau không đậm lên
            ctx.setAlpha(0.5)
            ctx.beginTransparencyLayer(auxiliaryInfo: nil)
            if let v = a.fill { ctx.addPath(path); ctx.setFillColor(Self.color(v)); ctx.fillPath(using: .evenOdd) }
            for r in a.runs { stroke(r, width: CGFloat(r.wMP), ctx) }
            ctx.endTransparencyLayer()
            ctx.restoreGState()
        }
        let lw = f.lineW / zoomScale
        let pad2 = mapRect.insetBy(dx: -Double(lw) * 2, dy: -Double(lw) * 2)
        for r in f.lines where r.rect.intersects(pad2) { stroke(r, width: lw, ctx) }
    }

    /// mỗi đoạn nhỏ (≤ 60 m) 1 màu = trung bình 2 đầu → nhìn như dải màu liên tục
    private func stroke(_ r: EatField.Run, width: CGFloat, _ ctx: CGContext) {
        guard r.pts.count > 1, r.val.count == r.pts.count else { return }
        ctx.setLineWidth(width)
        for i in 1..<r.pts.count {
            guard let a = r.val[i - 1], let b = r.val[i] else { continue }
            ctx.setStrokeColor(Self.color((a + b) / 2))
            ctx.move(to: point(for: r.pts[i - 1])); ctx.addLine(to: point(for: r.pts[i]))
            ctx.strokePath()
        }
    }
}

/// 1 điểm mẫu: đoạn sông/kênh ~1,2 km hoặc 1 hồ/ao; key trùng khoá cache của engine (ô ~100 m + loại nước)
struct EatChunk {
    let key: String
    let lat: Double
    let lon: Double
    let hab: String
    let name: String
    let kind: String
    let rank: Int          // 0 sông · 1 kênh / hồ lớn · 2 suối · 3 mương, ao nhỏ
    let coords: [CLLocationCoordinate2D]
    let area: Bool
    let rect: MKMapRect
    /// đoạn đường (chỉ số trong WaterTiles.lines, −1 nếu là mặt nước) và khoảng đỉnh [i0, i1]; poly: chỉ số mặt nước (−1 nếu là đường)
    var line = -1, i0 = 0, i1 = 0, poly = -1
}

/// Thông tin từng đoạn sông/kênh/hồ để chạm vào biết là gì (tính trên dữ liệu, không trên lớp phủ)
struct WaterFeature {
    let name: String
    let kind: String
    let hab: String
    let pts: [MKMapPoint]
    let holes: [[MKMapPoint]]
    let rect: MKMapRect
    let area: Bool
}
/// Lớp dòng chảy: role = up / down / src / det
final class FlowOverlay: MKPolyline {
    var role = "up"
}

struct MapKitView: UIViewRepresentable {
    let spots: [Spot]
    let center: Place?
    let satellite: Bool
    let recenter: Int
    let layers: MapLayers
    let version: Int
    let flow: FlowInfo?
    let flowTick: Int
    let color: (String) -> Color
    let onPick: (MapPick) -> Void
    let onStatus: (String) -> Void
    let region: MapRegionSink
    let onLongPress: (Double, Double, WaterFeature?) -> Void

    func makeCoordinator() -> Coord { Coord(self) }

    func makeUIView(context: Context) -> MKMapView {
        let m = MKMapView()
        m.delegate = context.coordinator
        m.showsUserLocation = true
        m.pointOfInterestFilter = .excludingAll
        m.overrideUserInterfaceStyle = .dark
        m.showsBuildings = false
        m.isPitchEnabled = false
        for id in ["spot", "occ", "pol", "sal", "fmark", MKMapViewDefaultClusterAnnotationViewReuseIdentifier] {
            m.register(MKMarkerAnnotationView.self, forAnnotationViewWithReuseIdentifier: id)
        }
        let c = center.map { CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lon) } ?? CLLocationCoordinate2D(latitude: 14.5, longitude: 107.5)
        let span = center == nil ? 1_600_000.0 : 25_000.0
        m.setRegion(MKCoordinateRegion(center: c, latitudinalMeters: span, longitudinalMeters: span), animated: false)
        let tap = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coord.tapped(_:)))
        tap.delegate = context.coordinator
        m.addGestureRecognizer(tap)
        let lp = UILongPressGestureRecognizer(target: context.coordinator, action: #selector(Coord.pressed(_:)))
        lp.minimumPressDuration = 0.55
        m.addGestureRecognizer(lp)
        context.coordinator.map = m
        return m
    }

    func updateUIView(_ m: MKMapView, context: Context) {
        let co = context.coordinator
        co.parent = self
        let mt: MKMapType = satellite ? .hybrid : .standard
        if m.mapType != mt { m.mapType = mt }
        // điểm câu: chỉ vẽ những điểm trong khung nhìn (MapKit chậm khi thêm hàng nghìn chú thích cùng lúc)
        let key = "\(spots.count)|\(spots.first?.id ?? -1)|\(spots.last?.id ?? -1)|\(version)"
        if key != co.key { co.key = key; co.candidates = spots; co.syncSpots(force: true) }
        if layers != co.layers || version != co.version {
            let changedWater = layers.water != co.layers.water
            co.layers = layers; co.version = version
            if changedWater { co.waterBox = nil }
            co.refreshLayers(force: true)
        }
        if recenter != co.recenter {
            co.recenter = recenter
            let target = m.userLocation.location?.coordinate ?? center.map { CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lon) }
            if let t = target { m.setRegion(MKCoordinateRegion(center: t, latitudinalMeters: 15_000, longitudinalMeters: 15_000), animated: true) }
        }
        co.showFlow(flow, tick: flowTick)
    }

    @MainActor
    final class Coord: NSObject, MKMapViewDelegate, UIGestureRecognizerDelegate {
        var parent: MapKitView
        weak var map: MKMapView?
        var key = ""
        var candidates: [Spot] = []
        var onMap: [Int: SpotAnnotation] = [:]
        var recenter = 0
        var layers = MapLayers()
        var version = -1
        var waterBox: MKMapRect?
        var waterZ = 0
        var waterSeq = 0
        var moveTask: Task<Void, Never>?
        var wqLoaded = false
        var flowKey = ""
        var waterOverlays: [MKOverlay] = []
        var features: [WaterFeature] = []
        var occRect: MKMapRect?, occZ = -1
        var statusText = ""
        // chế độ An toàn ăn cá
        var chunks: [EatChunk] = []
        var eatRes: [String: Int] = [:]      // key → mức (−1 = không tính được)
        var eatBusy = Set<String>()
        var eatQueue: [EatChunk] = []
        var eatWorkers = 0
        var eatOverlays: [MKOverlay] = []
        var geo = EatGeo()
        var eatRedraw: Task<Void, Never>?
        var eatWas = false

        init(_ p: MapKitView) { parent = p; recenter = p.recenter }

        // MARK: mức zoom & khung nhìn
        var zoom: Double {
            guard let m = map, m.bounds.width > 0 else { return 5 }
            return log2(360 * Double(m.bounds.width) / 256 / max(1e-6, m.region.span.longitudeDelta))
        }
        var bbox: (s: Double, w: Double, n: Double, e: Double)? {
            guard let m = map else { return nil }
            let r = m.region
            return (r.center.latitude - r.span.latitudeDelta * 0.6, r.center.longitude - r.span.longitudeDelta * 0.6,
                    r.center.latitude + r.span.latitudeDelta * 0.6, r.center.longitude + r.span.longitudeDelta * 0.6)
        }

        /// Đưa lên bản đồ các điểm câu trong khung nhìn (tối đa ~600), gỡ điểm ra khỏi khung
        func syncSpots(force: Bool = false) {
            guard let m = map else { return }
            var want: [Spot]
            if candidates.count <= 300 { want = candidates }
            else {
                let r = m.region
                let la = r.span.latitudeDelta * 0.75, lo = r.span.longitudeDelta * 0.75
                want = candidates.filter { abs($0.lat - r.center.latitude) <= la && abs($0.lon - r.center.longitude) <= lo }
                if want.count > 350 {
                    want.sort { ($0.community ? 1 : 0, -$0.catches) < ($1.community ? 1 : 0, -$1.catches) }
                    want = Array(want.prefix(350))
                }
            }
            let ids = Set(want.map(\.id))
            let gone = onMap.filter { !ids.contains($0.key) }
            if !gone.isEmpty { m.removeAnnotations(Array(gone.values)); gone.keys.forEach { onMap.removeValue(forKey: $0) } }
            let add = want.filter { onMap[$0.id] == nil }.map { s -> SpotAnnotation in let a = SpotAnnotation(s); onMap[s.id] = a; return a }
            if !add.isEmpty { m.addAnnotations(add) }
        }

        func mapView(_ m: MKMapView, regionDidChangeAnimated animated: Bool) {
            parent.region.center = m.region.center; parent.region.zoom = zoom
            syncSpots()
            moveTask?.cancel()
            moveTask = Task { try? await Task.sleep(for: .milliseconds(350)); if !Task.isCancelled { refreshLayers(force: false) } }
        }

        private func status(_ t: String) { if t != statusText { statusText = t; parent.onStatus(t) } }

        /// Khung đang thấy nới rộng (để kéo nhẹ không phải tải lại)
        private func padded(_ k: Double) -> MKMapRect? {
            guard let m = map else { return nil }
            let v = m.visibleMapRect
            return v.insetBy(dx: -v.width * k, dy: -v.height * k)
        }

        func refreshLayers(force: Bool) {
            guard let m = map else { return }
            if force { occRect = nil }
            if parent.layers.eat != eatWas {
                eatWas = parent.layers.eat
                eatQueue = []
                if eatWas { eatRes = eatRes.filter { $0.value >= 0 } } else { eatRedrawNow() }
            }
            Task { await loadWater(force: force); eatSchedule() }
            Task { await loadOcc() }
            if parent.layers.wq && !wqLoaded {
                wqLoaded = true
                Task {
                    if let d = await Engine.shared.wq() {
                        var anns: [MKAnnotation] = d.pol.map { PolAnnotation($0) }
                        anns.append(contentsOf: d.sal.map { SalAnnotation($0) as MKAnnotation })
                        m.addAnnotations(anns)
                        self.applyVisibility()
                    }
                }
            }
            applyVisibility()
        }

        private func applyVisibility() {
            guard let m = map else { return }
            for a in m.annotations {
                guard let v = m.view(for: a) else { continue }
                if a is PolAnnotation || a is SalAnnotation { v.isHidden = !parent.layers.wq }
                if let cl = a as? MKClusterAnnotation, cl.memberAnnotations.allSatisfy({ $0 is PolAnnotation }) { v.isHidden = !parent.layers.wq }
            }
        }

        private func loadWater(force: Bool) async {
            guard let m = map else { return }
            guard parent.layers.water else {
                m.removeOverlays(waterOverlays); waterOverlays = []; features = []; chunks = []; geo = EatGeo(); eatRedrawNow(); waterBox = nil; status(""); return
            }
            let z = zoom
            guard z >= 9 else {
                m.removeOverlays(waterOverlays); waterOverlays = []; features = []; chunks = []; geo = EatGeo(); eatRedrawNow(); waterBox = nil
                status("Phóng to để hiện sông, kênh, rạch, hồ, ao – chạm để xem có cá gì, bấm giữ để xem dòng chảy"); return
            }
            let tz = min(14, Int(z.rounded()) + 1)
            if !force, let b = waterBox, b.contains(m.visibleMapRect), waterZ == tz { return }
            guard let bb = bbox else { return }
            waterSeq += 1; let my = waterSeq
            status(tz >= 13 ? "Đang tải sông, kênh, rạch, ao…" : "Đang tải sông, kênh… (phóng to để thấy rạch nhỏ)")
            // lỗi mạng / máy chủ bận: tự thử lại tối đa 2 lần (không bắt người dùng phải kéo, zoom lại)
            var got = await Engine.shared.waterIn(s: bb.s, w: bb.w, n: bb.n, e: bb.e, z: tz)
            for wait in [800, 2000] where got == nil && my == waterSeq {
                try? await Task.sleep(for: .milliseconds(wait))
                guard my == waterSeq else { return }
                got = await Engine.shared.waterIn(s: bb.s, w: bb.w, n: bb.n, e: bb.e, z: tz)
            }
            guard let t = got else {
                if my == waterSeq { status("Không tải được vùng nước – kéo bản đồ để thử lại"); waterBox = nil }
                return
            }
            guard my == waterSeq else { return }
            // dựng hình ngoài luồng giao diện; gộp hàng nghìn đoạn thành vài lớp phủ
            let k: CGFloat = z >= 13 ? 1 : z >= 11 ? 0.75 : 0.55
            let built = await Task.detached(priority: .userInitiated) { () -> ([MKOverlay], [WaterFeature], [EatChunk], EatGeo) in
                Self.build(t, k: k)
            }.value
            guard my == waterSeq else { return }
            m.removeOverlays(waterOverlays)
            m.addOverlays(built.0, level: .aboveRoads)
            waterOverlays = built.0
            features = built.1
            chunks = built.2
            geo = built.3
            eatRedrawNow()
            let nw = MKMapPoint(CLLocationCoordinate2D(latitude: bb.n, longitude: bb.w)), se = MKMapPoint(CLLocationCoordinate2D(latitude: bb.s, longitude: bb.e))
            waterBox = MKMapRect(x: nw.x, y: nw.y, width: se.x - nw.x, height: se.y - nw.y)
            waterZ = tz
            status(features.isEmpty ? "Không có vùng nước nào trên OpenStreetMap trong khung này"
                   : "\(features.count) đoạn sông, kênh, hồ, ao – chạm để xem có cá gì, bấm giữ để xem dòng chảy" + (t.bad > 0 ? " (thiếu \(t.bad) ô)" : ""))
        }

        nonisolated static func build(_ t: WaterTiles, k: CGFloat) -> ([MKOverlay], [WaterFeature], [EatChunk], EatGeo) {
            var feats: [WaterFeature] = []
            var chs: [EatChunk] = []
            var geo = EatGeo()
            func key(_ c: CLLocationCoordinate2D, _ hab: String) -> String { String(format: "%.3f_%.3f_", c.latitude, c.longitude) + hab }
            // mặt nước có đường tim sông/kênh chạy bên trong: tô theo các đoạn đó (không lấy thêm 1 điểm mẫu ở trọng tâm)
            var inside = Array(repeating: [Int](), count: t.polys.count)
            for (li, l) in t.lines.enumerated() { if let ip = l.ip, ip >= 0, ip < inside.count { inside[ip].append(li) } }
            geo.inside = inside
            var polys: [MKPolygon] = []
            for (pi, p) in t.polys.enumerated() {
                let rings = p.rings.map { r in r.map { CLLocationCoordinate2D(latitude: $0[0], longitude: $0[1]) } }
                geo.polys.append(rings.map { $0.map { MKMapPoint($0) } }); geo.polyW.append(p.w ?? 0)
                guard let ring = rings.first, ring.count > 2 else { geo.polyRect.append(.null); continue }
                var cs = ring
                let holes = Array(rings.dropFirst())
                let hp = holes.map { h -> MKPolygon in var hh = h; return MKPolygon(coordinates: &hh, count: hh.count) }
                let poly = MKPolygon(coordinates: &cs, count: cs.count, interiorPolygons: hp)
                polys.append(poly)
                geo.polyRect.append(poly.boundingMapRect)
                feats.append(WaterFeature(name: p.name, kind: p.kind, hab: p.hab, pts: cs.map { MKMapPoint($0) },
                                          holes: holes.map { $0.map { MKMapPoint($0) } }, rect: poly.boundingMapRect, area: true))
            }
            // gộp mảnh: cùng loại + tên, khung bao (nới ~30 m) chạm nhau
            var root = Array(t.polys.indices)
            func find(_ i: Int) -> Int { var i = i; while root[i] != i { root[i] = root[root[i]]; i = root[i] }; return i }
            let pad = 30 / MKMetersPerMapPointAtLatitude(t.polys.first?.rings.first?.first?.first ?? 10)
            let order = t.polys.indices.filter { !geo.polyRect[$0].isNull }.sorted { geo.polyRect[$0].minX < geo.polyRect[$1].minX }
            for (a, i) in order.enumerated() {
                let ri = geo.polyRect[i].insetBy(dx: -pad, dy: -pad)
                for j in order[(a + 1)...] {
                    let rj = geo.polyRect[j]
                    if rj.minX > ri.maxX { break }
                    guard ri.intersects(rj), t.polys[i].kind == t.polys[j].kind, t.polys[i].name == t.polys[j].name else { continue }
                    let x = find(i), y = find(j); if x != y { root[max(x, y)] = min(x, y) }
                }
            }
            geo.root = t.polys.indices.map { find($0) }
            for pi in t.polys.indices where !inside[pi].isEmpty { geo.groupRuns[geo.root[pi], default: []].append(contentsOf: inside[pi]) }
            // nhóm không có đường tim bên trong (hồ, ao): 1 điểm mẫu cho cả nhóm, ở mảnh lớn nhất
            var best: [Int: Int] = [:]
            for pi in order where geo.groupRuns[geo.root[pi]] == nil {
                let r = geo.root[pi], a = geo.polyRect[pi]
                if let b = best[r], geo.polyRect[b].size.width * geo.polyRect[b].size.height >= a.size.width * a.size.height { continue }
                best[r] = pi
            }
            for (r, pi) in best {
                let cs = t.polys[pi].rings[0].map { CLLocationCoordinate2D(latitude: $0[0], longitude: $0[1]) }
                let rect = geo.polyRect[pi], wm = rect.size.width * MKMetersPerMapPointAtLatitude(cs[0].latitude)
                let p = t.polys[pi], c = interior(cs)
                var ch = EatChunk(key: key(c, p.hab), lat: c.latitude, lon: c.longitude, hab: p.hab, name: p.name, kind: p.kind,
                                  rank: wm > 400 ? 1 : 3, coords: cs, area: true, rect: rect)
                ch.poly = r
                chs.append(ch)
            }
            var groups: [CGFloat: [MKPolyline]] = [:]
            for (li, l) in t.lines.enumerated() {
                let ip = l.ip ?? -1
                let cs = l.g.map { CLLocationCoordinate2D(latitude: $0[0], longitude: $0[1]) }
                let mp = cs.map { MKMapPoint($0) }
                let pw: Double? = ip >= 0 && ip < t.polys.count ? t.polys[ip].w : nil
                geo.lines.append(EatGrad.Line(lat: cs.map(\.latitude), lon: cs.map(\.longitude), w: EatGrad.width(ww: l.ww, name: l.name, ip: ip, polyW: pw), j0: l.j0, j1: l.j1))
                geo.pts.append(mp); geo.ip.append(ip); geo.ww.append(l.ww)
                guard cs.count > 1 else { geo.rects.append(.null); continue }
                var cc = cs
                let pl = MKPolyline(coordinates: &cc, count: cc.count)
                geo.rects.append(pl.boundingMapRect)
                // đường tim nằm trong mặt nước (sông lớn đã tô mặt nước): không vẽ thành nét mảnh chồng lên
                if ip < 0 {
                    let base: CGFloat = l.ww == "river" ? 5 : l.ww == "canal" ? 4 : l.ww == "stream" ? 3 : 2.5
                    groups[max(1.5, base * k), default: []].append(pl)
                }
                feats.append(WaterFeature(name: l.name, kind: l.kind, hab: l.hab, pts: mp, holes: [], rect: pl.boundingMapRect, area: false))
                let rank = l.ww == "river" ? 0 : l.ww == "canal" ? 1 : l.ww == "stream" ? 2 : 3
                for (i0, i1) in pieces(cs) {
                    var pc = Array(cs[i0...i1])
                    let c = cs[i0 + (i1 - i0 + 1) / 2]
                    var ch = EatChunk(key: key(c, l.hab), lat: c.latitude, lon: c.longitude, hab: l.hab, name: l.name, kind: l.kind,
                                      rank: rank, coords: pc, area: false, rect: MKPolyline(coordinates: &pc, count: pc.count).boundingMapRect)
                    ch.line = li; ch.i0 = i0; ch.i1 = i1
                    chs.append(ch)
                }
            }
            var ovs: [MKOverlay] = []
            if !polys.isEmpty { ovs.append(WaterAreas(polys)) }
            for (w, ls) in groups.sorted(by: { $0.key < $1.key }) { let o = WaterLines(ls); o.width = w; ovs.append(o) }
            return (ovs, feats, chs, geo)
        }

        /// Cắt đường sông/kênh thành đoạn ~1,2 km (mỗi đoạn 1 điểm mẫu) – trả khoảng đỉnh [i0, i1], 2 đoạn kề chung 1 đỉnh
        nonisolated static func pieces(_ cs: [CLLocationCoordinate2D], maxM: Double = 1200) -> [(Int, Int)] {
            guard cs.count > 1 else { return [] }
            var out: [(Int, Int)] = [], s = 0, acc = 0.0
            for i in 1..<cs.count {
                acc += MKMapPoint(cs[i - 1]).distance(to: MKMapPoint(cs[i]))
                if acc >= maxM && i < cs.count - 1 { out.append((s, i)); s = i; acc = 0 }
            }
            if s < cs.count - 1 { out.append((s, cs.count - 1)) }
            return out
        }

        /// Điểm nằm trong hồ/ao (trọng tâm nếu nằm trong, không thì điểm giữa 2 đỉnh đối diện)
        nonisolated static func interior(_ cs: [CLLocationCoordinate2D]) -> CLLocationCoordinate2D {
            func ins(_ p: CLLocationCoordinate2D) -> Bool {
                var c = false, j = cs.count - 1
                for i in 0..<cs.count {
                    let a = cs[i], b = cs[j]
                    if (a.latitude > p.latitude) != (b.latitude > p.latitude),
                       p.longitude < (b.longitude - a.longitude) * (p.latitude - a.latitude) / (b.latitude - a.latitude) + a.longitude { c.toggle() }
                    j = i
                }
                return c
            }
            let n = Double(cs.count)
            let g = CLLocationCoordinate2D(latitude: cs.reduce(0) { $0 + $1.latitude } / n, longitude: cs.reduce(0) { $0 + $1.longitude } / n)
            if ins(g) { return g }
            for k in [2, 3, 4] {
                let a = cs[0], b = cs[cs.count * (k - 1) / k]
                let m = CLLocationCoordinate2D(latitude: (a.latitude + b.latitude) / 2, longitude: (a.longitude + b.longitude) / 2)
                if ins(m) { return m }
            }
            return cs[0]
        }

        // MARK: chế độ An toàn ăn cá – tính dần các đoạn trong khung nhìn (4 luồng), ưu tiên sông lớn & gần giữa màn hình
        func eatSchedule() {
            guard let m = map, parent.layers.eat, parent.layers.water, !chunks.isEmpty else { return }
            let z = zoom
            guard z >= 11 else { status("🍽️ Phóng to thêm để tô màu an toàn ăn cá cho từng đoạn sông, kênh"); return }
            let v = m.visibleMapRect, c = MKMapPoint(m.centerCoordinate)
            // z ≥ 12: tính cả rạch, mương (trước chỉ từ z13 → ở z12 còn nhiều đoạn xám "chưa tính")
            let maxRank = z >= 12 ? 3 : 2
            var seen = Set<String>()
            eatQueue = chunks.filter { $0.rank <= maxRank && $0.rect.intersects(v) && eatRes[$0.key] == nil && !eatBusy.contains($0.key) && seen.insert($0.key).inserted }
                .sorted { a, b in a.rank != b.rank ? a.rank < b.rank : c.distance(to: MKMapPoint(CLLocationCoordinate2D(latitude: a.lat, longitude: a.lon))) < c.distance(to: MKMapPoint(CLLocationCoordinate2D(latitude: b.lat, longitude: b.lon))) }
            if eatQueue.count > 150 { eatQueue = Array(eatQueue.prefix(150)) }
            while eatWorkers < 4 && !eatQueue.isEmpty { eatWorkers += 1; Task { await eatWorker() } }
            eatStatus()
        }

        private func eatWorker() async {
            while parent.layers.eat, let c = nextEat() {
                eatBusy.insert(c.key)
                var lv = await eatTimed(c)
                // lỗi mạng / quá 45 s: thử lại 1 lần trước khi đánh dấu "chưa tính được"
                if lv < 0 { lv = await eatTimed(c) }
                eatBusy.remove(c.key)
                eatRes[c.key] = lv
                eatStatus()
                eatRedrawSoon()
            }
            eatWorkers -= 1
            // hàng đợi giới hạn 150 đoạn/lượt: hết lượt thì xếp tiếp các đoạn còn lại trong khung nhìn (không bắt người dùng kéo bản đồ)
            if eatWorkers == 0 && parent.layers.eat { eatSchedule() } else { eatStatus() }
        }

        /// 1 đoạn tối đa 45 s: máy chủ / mạng không trả lời thì đánh dấu "chưa tính được" (-1) để thanh tiến độ không kẹt (vd 720/721)
        private func eatTimed(_ c: EatChunk) async -> Int {
            let once = EatOnce()
            return await withCheckedContinuation { (cont: CheckedContinuation<Int, Never>) in
                Task { let r = await Engine.shared.eatAt(lat: c.lat, lon: c.lon, hab: c.hab, name: c.name, kind: c.kind); if once.fire() { cont.resume(returning: r?.lv ?? -1) } }
                Task { try? await Task.sleep(for: .seconds(45)); if once.fire() { cont.resume(returning: -1) } }
            }
        }

        private func nextEat() -> EatChunk? {
            while !eatQueue.isEmpty {
                let c = eatQueue.removeFirst()
                if eatRes[c.key] == nil && !eatBusy.contains(c.key) { return c }
            }
            return nil
        }

        private func eatStatus() {
            guard parent.layers.eat, let m = map, zoom >= 11 else { return }
            let v = m.visibleMapRect
            var keys = Set<String>()
            for c in chunks where c.rect.intersects(v) { keys.insert(c.key) }
            let done = keys.filter { eatRes[$0] != nil }.count, left = eatQueue.count + eatBusy.count
            var n = [0, 0, 0]
            for k in keys { if let lv = eatRes[k], lv >= 0, lv < 3 { n[lv] += 1 } }
            if left > 0 { status("🍽️ Đang đánh giá \(done)/\(done + left) đoạn nước… (kết quả lưu 3 ngày)") }
            else { status("🍽️ \(n[0]) ít rủi ro · \(n[1]) hạn chế · \(n[2]) không nên ăn – chạm vào đoạn nước để xem lý do") }
        }

        private func eatRedrawSoon() {
            guard eatRedraw == nil else { return }
            eatRedraw = Task { try? await Task.sleep(for: .milliseconds(400)); eatRedraw = nil; eatRedrawNow() }
        }

        func eatRedrawNow() {
            guard let m = map else { return }
            m.removeOverlays(eatOverlays); eatOverlays = []
            guard parent.layers.eat else { return }
            // giá trị gốc từng đỉnh = kết quả đoạn mẫu chứa đỉnh đó; rồi tính dải màu pha loãng (EatGrad, giống src/osmtiles.js eatGrad)
            var base: [[Double?]] = geo.lines.map { Array(repeating: nil, count: $0.lat.count) }
            var polyVal: [Int: Double] = [:]
            for c in chunks {
                guard let lv = eatRes[c.key], lv >= 0 else { continue }
                if c.line >= 0, c.line < base.count, c.i0 <= c.i1, c.i1 < base[c.line].count { for i in c.i0...c.i1 { base[c.line][i] = Double(lv) } }
                else if c.poly >= 0 { polyVal[c.poly] = Double(lv) }
            }
            let val = EatGrad.field(geo.lines, base: base)
            func run(_ li: Int, _ wMP: Double) -> EatField.Run { EatField.Run(pts: geo.pts[li], val: val[li], rect: geo.rects[li], wMP: wMP) }
            var lines: [EatField.Run] = []
            for li in geo.lines.indices where geo.ip[li] < 0 && val[li].contains(where: { $0 != nil }) { lines.append(run(li, 0)) }
            var areas: [EatField.Area] = []
            for pi in geo.polys.indices where !geo.polyRect[pi].isNull {
                let r = geo.root[pi]
                let lat = geo.polys[pi].first?.first?.coordinate.latitude ?? 10
                let mpm = 1 / MKMetersPerMapPointAtLatitude(lat)
                guard let grp = geo.groupRuns[r] else {
                    // hồ, ao: 1 màu cho cả nhóm
                    if let v = polyVal[r] { areas.append(EatField.Area(rings: geo.polys[pi], rect: geo.polyRect[pi], fill: v, runs: [])) }
                    continue
                }
                // đường tim của cả con sông chạy gần mảnh này (kể cả đoạn nằm ở mảnh bên cạnh) → màu liền qua mép ô
                let reach = geo.polyRect[pi].insetBy(dx: -3000 * mpm, dy: -3000 * mpm)
                // rộng trước, hẹp sau: kênh nhỏ nằm cạnh sông lớn không bị nét của sông lớn phủ mất
                let ins = grp.filter { geo.rects[$0].intersects(reach) && val[$0].contains(where: { $0 != nil }) }
                    .sorted { geo.lines[$0].w > geo.lines[$1].w }
                guard !ins.isEmpty else { continue }
                let mains = ins.filter { geo.ww[$0] == "river" && geo.lines[$0].w >= 100 }
                let main = mains.isEmpty ? [ins.max { geo.pts[$0].count < geo.pts[$1].count }!] : mains
                var runs: [EatField.Run] = []
                // 2 lượt: nét rất rộng phủ kín vịnh, chỗ phình; rồi nét ~2,4 lần bề rộng → mỗi điểm lấy màu đường tim gần nó
                for li in main { runs.append(run(li, max(geo.lines[li].w * 6, 1500) * mpm)) }
                for li in main { runs.append(run(li, max(geo.lines[li].w, 20) * 2.4 * mpm)) }
                // đường tim dài nhất của chính mảnh này (vd kênh rạch dạng mặt nước nằm cạnh sông lớn cùng nhóm): phủ kín mảnh bằng màu của nó
                let own = geo.inside[pi].filter { val[$0].contains(where: { $0 != nil }) }
                let center = own.max { geo.pts[$0].count < geo.pts[$1].count }
                if let ci = center, !main.contains(ci) { runs.append(run(ci, max(geo.polyW[pi], 20) * 2.4 * mpm)) }
                // nhánh đổ vào: vệt hẹp hơn vẽ đè lên
                for li in ins where !main.contains(li) && li != center { runs.append(run(li, max(60, geo.lines[li].w * 4) * mpm)) }
                areas.append(EatField.Area(rings: geo.polys[pi], rect: geo.polyRect[pi], fill: nil, runs: runs))
            }
            let z = zoom, w: CGFloat = z >= 14 ? 6 : z >= 13 ? 5 : 4
            let f = EatField(lines: lines, areas: areas, lineW: w)
            if !f.isEmpty { eatOverlays = [f]; m.addOverlay(f, level: .aboveRoads) }
            eatStatus()
        }

        // ghi nhận cá: chỉ tải lại khi ra khỏi vùng đã tải (hoặc đổi mức zoom gom ô)
        private func loadOcc() async {
            guard let m = map else { return }
            guard parent.layers.occ, let bb = bbox else {
                if occRect != nil { m.removeAnnotations(m.annotations.filter { $0 is OccAnnotation }); occRect = nil }
                return
            }
            let z = zoom, zb = z < 8 ? 0 : z < 10 ? 1 : z < 12 ? 2 : 3
            if let r = occRect, r.contains(m.visibleMapRect), occZ == zb { return }
            occRect = padded(0.5); occZ = zb
            let dh = (bb.n - bb.s) * 0.5, dw = (bb.e - bb.w) * 0.5
            let ms = await Engine.shared.occIn(s: bb.s - dh, w: bb.w - dw, n: bb.n + dh, e: bb.e + dw, z: z)
            m.removeAnnotations(m.annotations.filter { $0 is OccAnnotation })
            m.addAnnotations(ms.map { OccAnnotation($0) })
        }

        // MARK: dòng chảy
        func showFlow(_ f: FlowInfo?, tick: Int) {
            guard let m = map else { return }
            let k = "\(tick)|" + (f.map { "\($0.name ?? "")|\($0.upKm ?? 0)|\($0.downKm ?? 0)|\($0.g?.first ?? [])" } ?? "")
            guard k != flowKey else { return }
            flowKey = k
            m.removeOverlays(m.overlays.filter { $0 is FlowOverlay })
            m.removeAnnotations(m.annotations.filter { $0 is FlowMarkAnnotation })
            guard let f else { return }
            // ghim nguồn thải góp vào chỉ số tại chỗ bấm + điểm tính trên đường tim kênh
            var pins: [FlowMarkAnnotation] = (f.marks ?? []).map {
                FlowMarkAnnotation(icon: $0.icon, pct: $0.pct, lat: $0.lat, lon: $0.lon, title: "\($0.pct)% · \($0.name)", subtitle: $0.dir)
            }
            if let s = f.snap, s.count == 2 {
                pins.append(FlowMarkAnnotation(icon: "◎", pct: -1, lat: s[0], lon: s[1], title: "Điểm tính", subtitle: f.name))
            }
            m.addAnnotations(pins)
            func line(_ pts: [[Double]], _ role: String) -> FlowOverlay? {
                guard pts.count > 1 else { return nil }
                var cs = pts.map { CLLocationCoordinate2D(latitude: $0[0], longitude: $0[1]) }
                let o = FlowOverlay(coordinates: &cs, count: cs.count); o.role = role; return o
            }
            var ovs: [MKOverlay] = []
            for e in f.up ?? [] { if let o = line(e, "up") { ovs.append(o) } }
            for e in f.down ?? [] { if let o = line(e, "down") { ovs.append(o) } }
            if let g = f.g, let o = line(g, "det") { ovs.append(o) }
            for s in f.sources ?? [] { if let o = line(s.path, s.side == "up" || f.tidal == true ? "src" : "srcdown") { ovs.append(o) } }
            m.addOverlays(ovs, level: .aboveLabels)
            let r = ovs.reduce(MKMapRect.null) { $0.union($1.boundingMapRect) }
            if !r.isNull { m.setVisibleMapRect(r, edgePadding: UIEdgeInsets(top: 120, left: 30, bottom: 120, right: 30), animated: true) }
        }

        // MARK: vẽ
        func mapView(_ m: MKMapView, rendererFor o: MKOverlay) -> MKOverlayRenderer {
            if let f = o as? FlowOverlay {
                let r = MKPolylineRenderer(polyline: f)
                switch f.role {
                case "up": r.strokeColor = UIColor(Theme.coral).withAlphaComponent(0.55); r.lineWidth = 3
                case "down": r.strokeColor = UIColor(Theme.teal).withAlphaComponent(0.55); r.lineWidth = 3; r.lineDashPattern = [5, 7]
                case "det": r.strokeColor = UIColor.white.withAlphaComponent(0.6); r.lineWidth = 7
                case "src": r.strokeColor = UIColor(Color(hex: "#E5534B")); r.lineWidth = 5
                default: r.strokeColor = UIColor(Theme.sun); r.lineWidth = 4; r.lineDashPattern = [10, 8]
                }
                r.lineCap = .round
                return r
            }
            if o is EatField { return EatFieldRenderer(overlay: o) }
            let dim = parent.layers.eat   // chế độ ăn cá: vùng nước chưa tính hiện xám
            if let l = o as? WaterLines {
                let r = MKMultiPolylineRenderer(multiPolyline: l)
                r.strokeColor = dim ? UIColor(Color(hex: "#8C97B2")).withAlphaComponent(0.55) : UIColor(Color(hex: "#5fb3ff")).withAlphaComponent(0.85)
                r.lineWidth = l.width
                r.lineCap = .round
                return r
            }
            if let p = o as? WaterAreas {
                let r = MKMultiPolygonRenderer(multiPolygon: p)
                let base = UIColor(Color(hex: dim ? "#8C97B2" : "#5fb3ff"))
                // không viền: mặt nước cắt theo mép ô vector, viền sẽ lộ thành đường kẻ ngang/dọc
                r.strokeColor = nil; r.lineWidth = 0
                r.fillColor = base.withAlphaComponent(dim ? 0.2 : 0.32)
                return r
            }
            return MKOverlayRenderer(overlay: o)
        }

        func mapView(_ m: MKMapView, viewFor a: MKAnnotation) -> MKAnnotationView? {
            if a is MKUserLocation { return nil }
            func marker(_ id: String) -> MKMarkerAnnotationView { m.dequeueReusableAnnotationView(withIdentifier: id, for: a) as! MKMarkerAnnotationView }
            if let cl = a as? MKClusterAnnotation {
                let v = marker(MKMapViewDefaultClusterAnnotationViewReuseIdentifier)
                let n = cl.memberAnnotations.count > 999 ? "1k+" : "\(cl.memberAnnotations.count)"
                // cụm tin ô nhiễm: đỏ + ⚠️ (khác cụm điểm câu màu ngọc) – ẩn theo lớp Ô nhiễm
                if cl.memberAnnotations.allSatisfy({ $0 is PolAnnotation }) {
                    v.markerTintColor = UIColor(Color(hex: "#E5534B")); v.glyphText = "⚠️\(n)"
                    v.isHidden = !parent.layers.wq
                } else {
                    v.markerTintColor = UIColor(Theme.teal); v.glyphText = n; v.isHidden = false
                }
                return v
            }
            if let s = a as? SpotAnnotation {
                let v = marker("spot")
                v.clusteringIdentifier = "spot"
                v.animatesWhenAdded = false
                v.markerTintColor = UIColor(parent.color(s.spot.water))
                v.glyphText = s.spot.protected ? "🛡" : nil
                v.glyphImage = s.spot.protected ? nil : UIImage(systemName: "fish.fill")
                v.displayPriority = s.spot.community ? .defaultLow : .defaultHigh
                v.titleVisibility = .adaptive
                return v
            }
            if let o = a as? OccAnnotation {
                let v = marker("occ"); v.clusteringIdentifier = nil
                v.markerTintColor = UIColor(o.m.fresh ? Theme.teal : Color(hex: "#8C97B2")); v.glyphImage = nil; v.glyphText = "\(o.m.n)"
                v.displayPriority = .defaultLow
                return v
            }
            if a is PolAnnotation {
                let v = marker("pol"); v.clusteringIdentifier = "pol"
                v.markerTintColor = UIColor(Color(hex: "#E5534B")); v.glyphImage = nil; v.glyphText = "⚠️"
                v.isHidden = !parent.layers.wq
                return v
            }
            if let s = a as? SalAnnotation {
                let v = marker("sal"); v.clusteringIdentifier = nil
                v.markerTintColor = UIColor(Color(hex: s.s.color)); v.glyphImage = nil; v.glyphText = s.s.gl.map { Fmt.num($0, 1) } ?? "–"
                v.isHidden = !parent.layers.wq
                return v
            }
            if let p = a as? FlowMarkAnnotation {
                let v = marker("fmark"); v.clusteringIdentifier = nil
                v.markerTintColor = p.pct < 0 ? .white : p.pct >= 20 ? UIColor(Color(hex: "#E5534B")) : p.pct >= 5 ? UIColor(Theme.coral) : UIColor(Theme.sun)
                v.glyphImage = nil; v.glyphText = p.icon
                v.titleVisibility = p.pct >= 5 ? .visible : .adaptive; v.subtitleVisibility = .adaptive
                v.displayPriority = .required
                return v
            }
            return nil
        }

        func mapView(_ m: MKMapView, didSelect a: MKAnnotation) {
            if a is FlowMarkAnnotation { return }   // giữ chọn để hiện tên & % của nguồn
            defer { m.deselectAnnotation(a, animated: false) }
            if let cl = a as? MKClusterAnnotation { m.showAnnotations(cl.memberAnnotations, animated: true); return }
            if let s = a as? SpotAnnotation { parent.onPick(.spot(s.spot)) }
            else if let o = a as? OccAnnotation { parent.onPick(.occ(o.m.id, "map")) }
            else if let p = a as? PolAnnotation {
                let hab = p.p.type == "sông" ? "song" : "hochua"
                parent.onPick(.water(WaterTarget(lat: p.p.lat, lon: p.p.lon, hab: hab, name: p.p.name.replacingOccurrences(of: #"^\S+\s+"#, with: "", options: .regularExpression), kind: p.p.name)))
            } else if let s = a as? SalAnnotation {
                parent.onPick(.water(WaterTarget(lat: s.s.lat, lon: s.s.lon, hab: "song", name: s.s.river, kind: "Trạm đo mặn \(s.s.station)")))
            }
        }

        // MARK: chạm vào vùng nước / bấm giữ
        func gestureRecognizer(_ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith o: UIGestureRecognizer) -> Bool { true }

        /// Đoạn sông/kênh (hoặc hồ, ao) dưới điểm chạm trên màn hình
        func featureAt(_ pt: CGPoint, radius: CGFloat = 18) -> WaterFeature? {
            guard let m = map, !features.isEmpty else { return nil }
            let mp = MKMapPoint(m.convert(pt, toCoordinateFrom: m))
            let c2 = m.convert(CGPoint(x: pt.x + radius, y: pt.y + radius), toCoordinateFrom: m)
            let pad = max(abs(MKMapPoint(c2).x - mp.x), abs(MKMapPoint(c2).y - mp.y))
            let hitRect = MKMapRect(x: mp.x - pad, y: mp.y - pad, width: pad * 2, height: pad * 2)
            var best: (WaterFeature, CGFloat)?
            for f in features where !f.area && f.rect.intersects(hitRect) {
                var prev = m.convert(f.pts[0].coordinate, toPointTo: m)
                for i in 1..<f.pts.count {
                    let cur = m.convert(f.pts[i].coordinate, toPointTo: m)
                    let d = segDist(pt, prev, cur)
                    if d < radius, best == nil || d < best!.1 { best = (f, d) }
                    prev = cur
                }
            }
            if let b = best { return b.0 }
            return features.first { $0.area && $0.rect.contains(mp) && inside(mp, $0.pts) && !$0.holes.contains(where: { inside(mp, $0) }) }
        }

        @objc func tapped(_ g: UITapGestureRecognizer) {
            guard let m = map, g.state == .ended, parent.layers.water, !features.isEmpty else { return }
            let pt = g.location(in: m)
            // chạm trúng chú thích thì để MapKit xử lý
            if let hit = m.hitTest(pt, with: nil), hit is MKAnnotationView || hit.superview is MKAnnotationView { return }
            guard let f = featureAt(pt) else { return }
            let c = m.convert(pt, toCoordinateFrom: m)
            parent.onPick(.water(WaterTarget(lat: c.latitude, lon: c.longitude, hab: f.hab, name: f.name, kind: f.kind)))
        }

        private func inside(_ p: MKMapPoint, _ pts: [MKMapPoint]) -> Bool {
            let n = pts.count
            guard n > 2 else { return false }
            var c = false, j = n - 1
            for i in 0..<n {
                let a = pts[i], b = pts[j]
                if (a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x { c.toggle() }
                j = i
            }
            return c
        }

        @objc func pressed(_ g: UILongPressGestureRecognizer) {
            guard let m = map, g.state == .began else { return }
            let pt = g.location(in: m)
            let c = m.convert(pt, toCoordinateFrom: m)
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
            parent.onLongPress(c.latitude, c.longitude, featureAt(pt, radius: 26))
        }

        private func segDist(_ p: CGPoint, _ a: CGPoint, _ b: CGPoint) -> CGFloat {
            let dx = b.x - a.x, dy = b.y - a.y
            let l2 = dx * dx + dy * dy
            var t = l2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0
            t = max(0, min(1, t))
            let x = a.x + t * dx - p.x, y = a.y + t * dy - p.y
            return sqrt(x * x + y * y)
        }
    }
}

/// chỉ cho tiếp tục 1 lần (kết quả thật hoặc hết giờ, cái nào tới trước)
final class EatOnce: @unchecked Sendable {
    private var done = false
    private let lock = NSLock()
    func fire() -> Bool { lock.lock(); defer { lock.unlock() }; if done { return false }; done = true; return true }
}
