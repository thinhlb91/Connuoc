// Tab "Bản đồ": lớp bật/tắt (sự kiện, đoạn sông đánh giá v2, nguồn nghi ngờ, điểm lấy nước/vùng nuôi, đập/cống, số đo, mặn,
// quan sát, điểm theo dõi, trạm của tôi) + 4 chế độ chạm: Xem · Thẻ điểm · Bán kính · Vẽ vùng.
// Đoạn sông: đỏ = Cao, cam = Trung bình, vàng nét đứt = "Cao" chỉ do khu dân cư → cần xác minh. Không màu = không đủ dữ liệu, KHÔNG phải an toàn.
import SwiftUI
import MapKit

enum MapMode: String, CaseIterable, Identifiable {
    case view = "Xem", brief = "Thẻ điểm", radius = "Bán kính", draw = "Vẽ vùng"
    var id: String { rawValue }
}

enum MapLayer: String, CaseIterable, Identifiable {
    case pollution, events, segments, mstations, sources, receptors, structures, measurements, salinity, observations, watches, stations
    var id: String { rawValue }
    var title: String {
        switch self {
        case .events: return "Sự kiện (tin đã định vị)"
        case .pollution: return "Ô nhiễm sông kênh – số đo + mô hình"
        case .segments: return "Đoạn sông – đánh giá v2"
        case .mstations: return "Trạm quan trắc công khai"
        case .sources: return "Nguồn có khả năng liên quan"
        case .receptors: return "Điểm lấy nước, vùng nuôi"
        case .structures: return "Đập, cống, trạm bơm"
        case .measurements: return "Số đo (phân loại QCVN)"
        case .salinity: return "Trạm mặn"
        case .observations: return "Quan sát có đồng ý (30 ngày)"
        case .watches: return "Điểm tôi theo dõi"
        case .stations: return "Trạm của tôi"
        }
    }
    var icon: String {
        switch self {
        case .events: return "exclamationmark.triangle.fill"
        case .pollution: return "aqi.high"
        case .segments: return "water.waves"
        case .mstations: return "antenna.radiowaves.left.and.right"
        case .sources: return "building.2.fill"
        case .receptors: return "drop.fill"
        case .structures: return "rectangle.split.3x1.fill"
        case .measurements: return "testtube.2"
        case .salinity: return "aqi.medium"
        case .observations: return "eye.fill"
        case .watches: return "star.fill"
        case .stations: return "sensor.fill"
        }
    }
}

/// 1 ghim trên bản đồ (gom mọi loại đối tượng về 1 kiểu cho MapContentBuilder đơn giản)
struct MapPin: Identifiable {
    let id: String
    let layer: MapLayer
    let lat: Double
    let lon: Double
    let title: String
    let subtitle: String
    let color: Color
    let eventId: String?
    var mstationId: String? = nil
    var badge: String? = nil
    var coordinate: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: lat, longitude: lon) }
}

/// 1 đoạn sông/kênh của bản đồ ô nhiễm (số đo + mô hình)
struct PolSeg: Identifiable {
    let id: String
    let coords: [CLLocationCoordinate2D]
    let color: Color
    let width: CGFloat
    let dash: [CGFloat]
    let line: PolLine
}

struct PolArea: Identifiable {
    let id: String
    let coords: [CLLocationCoordinate2D]
    let color: Color
    let poly: PolPoly
}

/// đoạn sông / mặt nước được chọn (chạm → tóm tắt, bấm giữ → chi tiết đầy đủ) – chung cho đường tim và mặt nước
struct PolPick: Identifiable {
    let id: String
    let name: String
    let kind: String
    let level: Int?
    let label: String
    let state: String
    let needsEvidence: Bool
    let basis: PolBasis?
    let lat: Double
    let lon: Double
    var title: String { name.isEmpty ? (kind.isEmpty ? "Đoạn sông kênh" : kind) : name }
    var isLake: Bool {
        let k = kind.lowercased()
        return k.contains("hồ") || k.contains("ao") || k.contains("đầm")
    }
    var point: GeoPoint { GeoPoint(lat: lat, lon: lon, name: title) }

    static func of(_ l: PolLine, at c: CLLocationCoordinate2D) -> PolPick {
        PolPick(id: l.id, name: l.name ?? "", kind: l.kind ?? "", level: l.level, label: l.label, state: l.state,
                needsEvidence: l.needsEvidence ?? false, basis: l.basis, lat: c.latitude, lon: c.longitude)
    }
    static func of(_ p: PolPoly, at c: CLLocationCoordinate2D) -> PolPick {
        PolPick(id: p.id, name: p.name ?? "", kind: p.kind ?? "", level: p.level, label: p.label, state: p.state,
                needsEvidence: false, basis: p.basis, lat: c.latitude, lon: c.longitude)
    }
}

enum PolStyle {
    static func color(_ l: PolLine) -> Color {
        if l.level == nil { return Color.gray.opacity(0.45) }
        let base = Theme.level(l.level, needsEvidence: l.needsEvidence ?? false)
        switch l.state {
        case "estimated": return base.opacity(0.55 + 0.45 * min(1, l.basis?.confidence ?? 0.5))
        case "measured_old": return base.opacity(0.65)
        case "inferred": return base.opacity(0.85)
        default: return base
        }
    }
    static func width(_ l: PolLine) -> CGFloat {
        switch l.state {
        case "verified": return 5.5
        case "estimated": return 4.5
        case "inferred": return 3.5
        case "measured_old": return 3
        default: return 1.5
        }
    }
    static func dash(_ l: PolLine) -> [CGFloat] {
        if l.state == "measured_old" { return [2, 4] }
        if l.needsEvidence ?? false { return [6, 5] }
        return []
    }
}

struct MapSeg: Identifiable {
    let id: String
    let coords: [CLLocationCoordinate2D]
    let color: Color
    let dashed: Bool
    let seg: Segment
}

@MainActor
final class MapVM: ObservableObject {
    @Published var pins: [MapPin] = []
    @Published var segs: [MapSeg] = []
    @Published var notes: [String] = []
    @Published var loading = false
    @Published var error: String?
    @Published var legend: MapLegend?
    @Published var polSegs: [PolSeg] = []
    @Published var polAreas: [PolArea] = []
    @Published var polPins: [MapPin] = []
    @Published var polNote: String?
    @Published var polLegend: PolLegend?
    private var task: Task<Void, Never>?
    private var polTask: Task<Void, Never>?

    func load(region: MKCoordinateRegion, layers: Set<MapLayer>, api: APIClient) {
        task?.cancel()
        let c = region.center, sp = region.span
        let s = c.latitude - sp.latitudeDelta / 2, n = c.latitude + sp.latitudeDelta / 2
        let w = c.longitude - sp.longitudeDelta / 2, e = c.longitude + sp.longitudeDelta / 2
        loadPollution(s: s, w: w, n: n, e: e, span: max(sp.latitudeDelta, sp.longitudeDelta), on: layers.contains(.pollution), api: api)
        if sp.latitudeDelta > 3 || sp.longitudeDelta > 3 {
            pins = []; segs = []
            notes = ["Phóng to để tải dữ liệu (khung ≤ 3°)."]
            return
        }
        let names = layers.map { $0.rawValue }
        task = Task {
            try? await Task.sleep(nanoseconds: 350_000_000)
            if Task.isCancelled { return }
            loading = true
            defer { loading = false }
            do {
                let d = try await api.map(s: s, w: w, n: n, e: e, layers: names)
                if Task.isCancelled { return }
                apply(d)
                error = nil
            } catch {
                if !Task.isCancelled { self.error = error.localizedDescription }
            }
        }
    }

    /// bản đồ ô nhiễm theo số đo: chỉ khi phóng đủ gần (khung ≤ 0,3°) – dùng lớp sông kênh như app câu cá
    func loadPollution(s: Double, w: Double, n: Double, e: Double, span: Double, on: Bool, api: APIClient) {
        polTask?.cancel()
        if !on { polSegs = []; polAreas = []; polPins = []; polNote = nil; return }
        if span > 1.2 {
            polSegs = []; polAreas = []; polPins = []
            polNote = "Phóng to để hiện sông, kênh, rạch và mức ô nhiễm – chạm để xem mức, bấm giữ để xem chi tiết."
            return
        }
        // như app câu cá: thu nhỏ chỉ lấy sông/kênh lớn, phóng to thêm rạch nhỏ, ao
        let z = span <= 0.05 ? 14 : (span <= 0.12 ? 13 : (span <= 0.3 ? 12 : (span <= 0.6 ? 11 : 10)))
        if polSegs.isEmpty { polNote = z >= 13 ? "Đang tải sông, kênh, rạch, ao…" : "Đang tải sông, kênh… (phóng to để thấy rạch nhỏ)" }
        polTask = Task {
            try? await Task.sleep(nanoseconds: 450_000_000)
            if Task.isCancelled { return }
            var lastErr: Error?
            for wait in [UInt64(0), 800_000_000, 2_000_000_000] {
                if wait > 0 { try? await Task.sleep(nanoseconds: wait) }
                if Task.isCancelled { return }
                do {
                    let m = try await api.pollutionMap(s: s, w: w, n: n, e: e, z: z)
                    if Task.isCancelled { return }
                    applyPollution(m)
                    return
                } catch { lastErr = error }
            }
            if !Task.isCancelled { polNote = "Không tải được sông kênh – kéo bản đồ để thử lại (" + (lastErr?.localizedDescription ?? "") + ")" }
        }
    }

    func applyPollution(_ m: PollutionMap) {
        polSegs = m.lines.map { (l: PolLine) -> PolSeg in
            let cs = l.pts.compactMap { a -> CLLocationCoordinate2D? in a.count >= 2 ? CLLocationCoordinate2D(latitude: a[0], longitude: a[1]) : nil }
            return PolSeg(id: l.id, coords: cs, color: PolStyle.color(l), width: PolStyle.width(l), dash: PolStyle.dash(l), line: l)
        }
        polAreas = m.polys.compactMap { (p: PolPoly) -> PolArea? in
            guard let ring = p.rings.first, ring.count >= 3 else { return nil }
            let cs = ring.compactMap { a -> CLLocationCoordinate2D? in a.count >= 2 ? CLLocationCoordinate2D(latitude: a[0], longitude: a[1]) : nil }
            return PolArea(id: p.id, coords: cs, color: Theme.level(p.level).opacity(p.state == "measured_old" ? 0.25 : 0.4), poly: p)
        }
        polPins = m.stations.map { (st: PolStation) -> MapPin in
            let sub = "QCVN mức " + (st.cls ?? "–") + " → " + st.label + " · đo " + Fmt.day(st.at) + (st.fresh ? "" : " (số đo cũ)")
            return MapPin(id: "q" + st.id, layer: .pollution, lat: st.lat, lon: st.lon, title: st.name, subtitle: sub,
                          color: Theme.level(st.level).opacity(st.fresh ? 1 : 0.6), eventId: nil, mstationId: st.id.hasPrefix("mau:") ? nil : st.id, badge: st.cls ?? "•")
        }
        let sm = m.summary ?? [:]
        let measured = (sm["verified"] ?? 0) + (sm["verified_nearby"] ?? 0)
        polNote = "\(m.lines.count) đoạn sông kênh · \(m.polys.count) mặt nước · \(m.stations.count) trạm có số đo (\(measured) đoạn đo trực tiếp, \(sm["estimated"] ?? 0) ước lượng theo trạm, còn lại theo mô hình)"
        polLegend = m.legend
    }

    /// đoạn gần chỗ chạm nhất (mét, chiếu phẳng cục bộ)
    func nearestLine(_ c: CLLocationCoordinate2D, maxM: Double) -> PolSeg? {
        let k = cos(c.latitude * .pi / 180) * 111320, m = 110540.0
        var best: PolSeg?
        var bd = maxM
        for sg in polSegs where sg.coords.count >= 2 {
            for i in 0..<(sg.coords.count - 1) {
                let ax = (sg.coords[i].longitude - c.longitude) * k, ay = (sg.coords[i].latitude - c.latitude) * m
                let bx = (sg.coords[i + 1].longitude - c.longitude) * k, by = (sg.coords[i + 1].latitude - c.latitude) * m
                let dx = bx - ax, dy = by - ay
                let len = dx * dx + dy * dy
                var t = len > 0 ? -(ax * dx + ay * dy) / len : 0
                t = max(0, min(1, t))
                let d = ((ax + t * dx) * (ax + t * dx) + (ay + t * dy) * (ay + t * dy)).squareRoot()
                if d < bd { bd = d; best = sg }
            }
        }
        return best
    }

    /// mặt nước (sông lớn, hồ, ao) chứa điểm chạm – lấy mặt nước nhỏ nhất nếu lồng nhau
    func areaAt(_ c: CLLocationCoordinate2D) -> PolArea? {
        var best: PolArea?
        var bestSize = Double.infinity
        for a in polAreas where a.coords.count >= 3 {
            var s0 = 90.0, n0 = -90.0, w0 = 180.0, e0 = -180.0
            for q in a.coords { s0 = min(s0, q.latitude); n0 = max(n0, q.latitude); w0 = min(w0, q.longitude); e0 = max(e0, q.longitude) }
            if c.latitude < s0 || c.latitude > n0 || c.longitude < w0 || c.longitude > e0 { continue }
            var inside = false
            var j = a.coords.count - 1
            for i in 0..<a.coords.count {
                let pi = a.coords[i], pj = a.coords[j]
                if (pi.latitude > c.latitude) != (pj.latitude > c.latitude) {
                    let x = (pj.longitude - pi.longitude) * (c.latitude - pi.latitude) / (pj.latitude - pi.latitude) + pi.longitude
                    if c.longitude < x { inside.toggle() }
                }
                j = i
            }
            let size = (n0 - s0) * (e0 - w0)
            if inside && size < bestSize { best = a; bestSize = size }
        }
        return best
    }

    /// chạm / bấm giữ: đoạn sông gần nhất (trong ngưỡng) trước, không có thì mặt nước chứa điểm
    func pick(at c: CLLocationCoordinate2D, maxM: Double) -> PolPick? {
        if let l = nearestLine(c, maxM: maxM) { return PolPick.of(l.line, at: c) }
        if let a = areaAt(c) { return PolPick.of(a.poly, at: c) }
        return nil
    }

    func apply(_ d: MapData) {
        var p: [MapPin] = []
        for e in d.events ?? [] {
            guard let la = e.lat, let lo = e.lon else { continue }
            p.append(MapPin(id: "e" + e.id, layer: .events, lat: la, lon: lo, title: e.title,
                            subtitle: Fmt.day(e.date) + " · " + e.kindsText + " · " + Labels.of(Labels.locStatus, e.locStatus),
                            color: e.serious ? Theme.high : Theme.mid, eventId: e.id))
        }
        for (i, s) in (d.sources ?? []).enumerated() {
            p.append(MapPin(id: "s\(i)", layer: .sources, lat: s.lat ?? 0, lon: s.lon ?? 0, title: s.name ?? "Nguồn",
                            subtitle: (s.kindVi ?? s.kind) + " · " + (s.label ?? "nguồn có khả năng liên quan"), color: .brown, eventId: nil))
        }
        for (i, f) in (d.receptors ?? []).enumerated() {
            p.append(MapPin(id: "r\(i)", layer: .receptors, lat: f.lat, lon: f.lon, title: f.name ?? Labels.of(Labels.featureKind, f.kind),
                            subtitle: Labels.of(Labels.featureKind, f.kind), color: .blue, eventId: nil))
        }
        for (i, f) in (d.structures ?? []).enumerated() {
            p.append(MapPin(id: "t\(i)", layer: .structures, lat: f.lat, lon: f.lon, title: f.name ?? Labels.of(Labels.featureKind, f.kind),
                            subtitle: Labels.of(Labels.featureKind, f.kind) + " – nước có thể bị chặn / điều tiết", color: .indigo, eventId: nil))
        }
        for (i, m) in (d.measurements ?? []).enumerated() {
            let cls = m.class ?? "?"
            let col: Color = cls == "D" ? Theme.high : cls == "C" ? Theme.mid : cls == "A" || cls == "B" ? Theme.low : .gray
            p.append(MapPin(id: "m\(i)", layer: .measurements, lat: m.lat, lon: m.lon, title: "Mẫu " + Fmt.day(m.at),
                            subtitle: "QCVN mức " + cls + ((m.healthOk ?? true) ? "" : " · vượt Bảng 1") + " · " + (m.lab ?? ""), color: col, eventId: nil))
        }
        for (i, s) in (d.salinity ?? []).enumerated() {
            let col: Color = s.value >= 4 ? Theme.high : s.value >= 1 ? Theme.mid : Theme.low
            p.append(MapPin(id: "a\(i)", layer: .salinity, lat: s.lat, lon: s.lon, title: "Mặn " + Fmt.num(s.value) + " g/L",
                            subtitle: (s.name ?? "Trạm") + " · " + Fmt.ago(s.at), color: col, eventId: nil))
        }
        for (i, o) in (d.observations ?? []).enumerated() {
            p.append(MapPin(id: "o\(i)", layer: .observations, lat: o.lat, lon: o.lon, title: "Quan sát mức \(o.level ?? 0)/4",
                            subtitle: Fmt.ago(o.at) + " · ảnh không lưu", color: .purple, eventId: nil))
        }
        for w in d.watches ?? [] {
            p.append(MapPin(id: "w\(w.id)", layer: .watches, lat: w.lat, lon: w.lon, title: w.label, subtitle: "Điểm theo dõi · bán kính \(Fmt.num(w.radiusKm ?? 10)) km",
                            color: .yellow, eventId: nil))
        }
        for m in d.mstations ?? [] {
            let col: Color = m.kind == "man" ? Color.cyan : m.kind == "trieu" ? Color.teal : m.kind.hasPrefix("chat_luong") ? Color.green : m.kind == "xa_thai" ? Color.brown : Color.blue
            p.append(MapPin(id: "ms" + m.id, layer: .mstations, lat: m.lat, lon: m.lon, title: m.name,
                            subtitle: (m.kindText ?? m.kind) + " · " + (m.operator ?? m.source) + (m.lastSeen.map { " · " + Fmt.ago($0) } ?? ""),
                            color: col, eventId: nil, mstationId: m.id))
        }
        for st in d.stations ?? [] {
            p.append(MapPin(id: "st\(st.id)", layer: .stations, lat: st.lat, lon: st.lon, title: st.name,
                            subtitle: Labels.of(Labels.stationStatus, st.health?.status), color: Theme.station(st.health?.status), eventId: nil))
        }
        pins = p
        segs = (d.segments ?? []).map { (s: Segment) -> MapSeg in
            let cs = s.pts.compactMap { a -> CLLocationCoordinate2D? in a.count >= 2 ? CLLocationCoordinate2D(latitude: a[0], longitude: a[1]) : nil }
            let ne = s.needsEvidence ?? false
            return MapSeg(id: s.id, coords: cs, color: Theme.level(s.level, needsEvidence: ne), dashed: ne, seg: s)
        }
        notes = d.notes ?? []
        legend = d.legend
    }
}

struct MapScreen: View {
    @EnvironmentObject var app: AppModel
    @StateObject private var vm = MapVM()
    @State private var position: MapCameraPosition = .region(MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: 10.7769, longitude: 106.7009),
                                                                                  span: MKCoordinateSpan(latitudeDelta: 0.12, longitudeDelta: 0.12)))
    @State private var region: MKCoordinateRegion?
    @State private var mode: MapMode = .view
    @AppStorage("hoso.map.layers3") private var layerStore = "pollution,events,segments,mstations,sources,receptors,structures,measurements,salinity,watches,stations"
    @AppStorage("hoso.map.grey") private var showGrey = false
    @State private var selectedLine: PolPick?
    @State private var detail: PolDetailRequest?
    @State private var lastLongPress = Date.distantPast
    @State private var pressTick = 0
    @State private var showLayers = false
    @State private var selected: MapPin?
    @State private var selectedSeg: MapSeg?
    @State private var briefPoint: GeoPoint?
    @State private var radiusCenter: GeoPoint?
    @State private var radiusKm: Double = 2
    @State private var drawPts: [GeoPoint] = []
    @State private var area: AreaRequest?
    @State private var openEvent: EventRoute?
    @State private var openStation: EventRoute?

    var visiblePol: [PolSeg] { showGrey ? vm.polSegs : vm.polSegs.filter { $0.line.level != nil } }

    var layers: Set<MapLayer> {
        Set(layerStore.split(separator: ",").compactMap { MapLayer(rawValue: String($0)) })
    }

    var body: some View {
        ZStack(alignment: .top) {
            MapReader { proxy in
                Map(position: $position) {
                    UserAnnotation()
                    ForEach(vm.polAreas) { a in
                        MapPolygon(coordinates: a.coords).foregroundStyle(a.color)
                    }
                    ForEach(visiblePol) { s in
                        MapPolyline(coordinates: s.coords)
                            .stroke(s.color, style: StrokeStyle(lineWidth: s.width, lineCap: .round, dash: s.dash))
                    }
                    ForEach(vm.polPins) { p in
                        Annotation(p.title, coordinate: p.coordinate) {
                            QualityDot(pin: p).onTapGesture { selected = p }
                        }
                        .annotationTitles(.hidden)
                    }
                    ForEach(vm.polSegs.isEmpty ? vm.segs : []) { s in
                        MapPolyline(coordinates: s.coords)
                            .stroke(s.color, style: StrokeStyle(lineWidth: s.seg.level >= 2 ? 5 : 4, lineCap: .round, dash: s.dashed ? [6, 5] : []))
                    }
                    ForEach(vm.pins) { p in
                        Annotation(p.title, coordinate: p.coordinate) {
                            PinView(pin: p)
                                .onTapGesture { selected = p }
                        }
                        .annotationTitles(.hidden)
                    }
                    if let c = radiusCenter {
                        // .stroke (riêng của MapCircle, trả về MapCircle) trước, .foregroundStyle (chung MapContent) sau
                        MapCircle(center: c.coordinate, radius: radiusKm * 1000)
                            .stroke(Theme.accent, lineWidth: 2)
                            .foregroundStyle(Theme.accent.opacity(0.15))
                    }
                    if drawPts.count >= 3 {
                        MapPolygon(coordinates: drawPts.map { $0.coordinate })
                            .stroke(Theme.accent, lineWidth: 2)
                            .foregroundStyle(Theme.accent.opacity(0.15))
                    } else if drawPts.count == 2 {
                        MapPolyline(coordinates: drawPts.map { $0.coordinate }).stroke(Theme.accent, lineWidth: 2)
                    }
                    ForEach(drawPts) { p in
                        Annotation("", coordinate: p.coordinate) {
                            Circle().fill(Theme.accent).frame(width: 10, height: 10)
                        }
                    }
                }
                .mapControls {
                    MapUserLocationButton()
                    MapCompass()
                    MapScaleView()
                }
                .onMapCameraChange(frequency: .onEnd) { ctx in
                    region = ctx.region
                    vm.load(region: ctx.region, layers: layers, api: app.api)
                }
                .onTapGesture { pt in
                    if let c = proxy.convert(pt, from: .local) { tapped(c) }
                }
                // bấm giữ (như app Con Nước): giữ 0,5 s không kéo → mở chi tiết ngay (chưa cần nhấc tay).
                // Kéo trước 0,5 s thì bấm giữ thất bại → bản đồ kéo bình thường; Drag chỉ bắt đầu SAU khi giữ đủ lâu để lấy toạ độ ngón tay.
                .simultaneousGesture(
                    LongPressGesture(minimumDuration: 0.5)
                        .sequenced(before: DragGesture(minimumDistance: 0))
                        .onChanged { v in
                            if case .second(true, let d?) = v, Date().timeIntervalSince(lastLongPress) > 1.2,
                               let c = proxy.convert(d.location, from: .local) { longPressed(c) }
                        }
                )
                .sensoryFeedback(.impact, trigger: pressTick)
            }
            .ignoresSafeArea(edges: .bottom)
            topBar
        }
        .navigationTitle("Bản đồ")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { showLayers = true } label: { Image(systemName: "square.3.layers.3d") }
            }
        }
        .sheet(isPresented: $showLayers) { LayerSheet(store: $layerStore, showGrey: $showGrey, legend: vm.legend, polLegend: vm.polLegend).presentationDetents([.medium, .large]) }
        .sheet(item: $selected) { p in pinSheet(p) }
        .sheet(item: $selectedLine) { l in
            PolLineSheet(pick: l, onStation: { id in DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { openStation = EventRoute(id: id) } },
                         onDetail: { DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { detail = PolDetailRequest(pick: l, point: l.point) } })
            .presentationDetents([.height(340), .medium, .large]) }
        .sheet(item: $detail) { d in
            NavigationStack {
                PointBriefView(point: d.point, initialWater: (d.pick?.isLake ?? false) ? "ho" : "song",
                               header: d.pick.map { p in AnyView(PolPickSummary(pick: p, onStation: { id in
                                   detail = nil
                                   DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { openStation = EventRoute(id: id) } })) })
            }
            .presentationDetents([.medium, .large]) }
        .sheet(item: $briefPoint) { p in NavigationStack { PointBriefView(point: p) }.presentationDetents([.medium, .large]) }
        .sheet(item: $area) { a in NavigationStack { AreaResultView(request: a) }.presentationDetents([.medium, .large]) }
        .navigationDestination(item: $openEvent) { r in EventDetailView(eventId: r.id) }
        .navigationDestination(item: $openStation) { r in MStationDetailView(stationId: r.id, title: "Trạm quan trắc") }
        .onChange(of: layerStore) { _, _ in if let r = region { vm.load(region: r, layers: layers, api: app.api) } }
        .onChange(of: app.mapFocus) { _, p in focus(p) }
        .onAppear {
            if let p = app.mapFocus { focus(p) }
            else if let p = app.location.current {
                position = .region(MKCoordinateRegion(center: p.coordinate, span: MKCoordinateSpan(latitudeDelta: 0.12, longitudeDelta: 0.12)))
            }
        }
    }

    var topBar: some View {
        VStack(spacing: 6) {
            Picker("Chế độ", selection: $mode) {
                ForEach(MapMode.allCases) { m in Text(m.rawValue).tag(m) }
            }
            .pickerStyle(.segmented)
            .onChange(of: mode) { _, _ in radiusCenter = nil; drawPts = [] }
            modeHint
            if vm.loading { ProgressView().controlSize(.small) }
            if let e = vm.error { Text(e).font(.caption).foregroundStyle(Theme.high) }
            if let pn = vm.polNote { Text(pn).font(.caption).foregroundStyle(.secondary) }
            ForEach(vm.notes, id: \.self) { n in Text(n).font(.caption).foregroundStyle(.secondary) }
        }
        .padding(10)
        .background(.regularMaterial)
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .padding(.horizontal, 10)
        .padding(.top, 6)
    }

    @ViewBuilder var modeHint: some View {
        switch mode {
        case .view:
            Text("Chạm sông, kênh, ao để xem mức; bấm giữ để xem chi tiết. Vàng nét đứt = cần xác minh; không màu ≠ an toàn.").font(.caption).foregroundStyle(.secondary)
        case .brief:
            Text("Chạm 1 điểm trên sông/kênh để xem \"điểm này có gì cần chú ý\".").font(.caption).foregroundStyle(.secondary)
        case .radius:
            VStack(spacing: 4) {
                HStack {
                    Text("Bán kính \(Fmt.num(radiusKm, digits: 1)) km").font(.caption)
                    Slider(value: $radiusKm, in: 0.5...20, step: 0.5)
                }
                HStack {
                    Text(radiusCenter == nil ? "Chạm bản đồ để chọn tâm." : "Tâm đã chọn.").font(.caption).foregroundStyle(.secondary)
                    Spacer()
                    Button("Tra") { if let c = radiusCenter { area = AreaRequest(center: c, km: radiusKm, polygon: nil) } }
                        .buttonStyle(.borderedProminent).controlSize(.small).disabled(radiusCenter == nil)
                }
            }
        case .draw:
            HStack {
                Text("\(drawPts.count) đỉnh – chạm để thêm (≥ 3).").font(.caption).foregroundStyle(.secondary)
                Spacer()
                Button("Xoá") { drawPts = [] }.controlSize(.small).disabled(drawPts.isEmpty)
                Button("Bỏ đỉnh cuối") { if !drawPts.isEmpty { drawPts.removeLast() } }.controlSize(.small).disabled(drawPts.isEmpty)
                Button("Tra vùng") { area = AreaRequest(center: nil, km: 0, polygon: drawPts) }
                    .buttonStyle(.borderedProminent).controlSize(.small).disabled(drawPts.count < 3)
            }
        }
    }

    func pinSheet(_ p: MapPin) -> some View {
        let point = GeoPoint(lat: p.lat, lon: p.lon, name: p.title)
        return PinSheet(pin: p, onEvent: { id in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { openEvent = EventRoute(id: id) }
        }, onStation: { id in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { openStation = EventRoute(id: id) }
        }, onBrief: {
            // chờ sheet ghim đóng hẳn rồi mới mở sheet thẻ điểm
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { briefPoint = point }
        })
        .presentationDetents([.height(260), .medium])
    }

    func tapped(_ c: CLLocationCoordinate2D) {
        let p = GeoPoint(lat: c.latitude, lon: c.longitude, name: "")
        switch mode {
        case .view:
            if Date().timeIntervalSince(lastLongPress) < 1 { return }   // vừa bấm giữ – không mở thêm bảng tóm tắt
            if let pk = vm.pick(at: c, maxM: hitMeters) { selectedLine = pk }
        case .brief: briefPoint = GeoPoint(lat: p.lat, lon: p.lon, name: "Điểm đã chọn")
        case .radius: radiusCenter = p
        case .draw: if drawPts.count < 60 { drawPts.append(p) }
        }
    }

    /// ngưỡng chạm trúng đoạn sông theo mức thu phóng (~2,5% chiều cao khung, ≥ 30 m)
    var hitMeters: Double { max(30, (region?.span.latitudeDelta ?? 0.1) * 111000 * 0.025) }

    /// bấm giữ: mở NGAY bảng chi tiết – mức của đoạn / mặt nước (nếu có) + thẻ điểm đầy đủ (4 chiều, sự kiện, số đo, nguồn phía trên…)
    func longPressed(_ c: CLLocationCoordinate2D) {
        guard mode == .view || mode == .brief else { return }
        lastLongPress = Date()
        pressTick += 1
        selectedLine = nil
        let pk = vm.pick(at: c, maxM: hitMeters)
        detail = PolDetailRequest(pick: pk, point: pk?.point ?? GeoPoint(lat: c.latitude, lon: c.longitude, name: "Điểm đã chọn"))
    }

    func focus(_ p: GeoPoint?) {
        guard let p = p else { return }
        position = .region(MKCoordinateRegion(center: p.coordinate, span: MKCoordinateSpan(latitudeDelta: 0.04, longitudeDelta: 0.04)))
    }
}

struct EventRoute: Identifiable, Hashable {
    let id: String
}

struct AreaRequest: Identifiable {
    let id = UUID()
    let center: GeoPoint?
    let km: Double
    let polygon: [GeoPoint]?
}

struct PinView: View {
    let pin: MapPin
    var body: some View {
        ZStack {
            Circle().fill(pin.color).frame(width: 24, height: 24)
            Image(systemName: pin.layer.icon).font(.system(size: 11, weight: .bold)).foregroundStyle(.white)
        }
        .overlay(Circle().stroke(.white, lineWidth: 1.5))
        .shadow(radius: 2)
    }
}

struct PinSheet: View {
    let pin: MapPin
    var onEvent: (String) -> Void
    var onStation: (String) -> Void
    var onBrief: () -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                PinView(pin: pin)
                Text(pin.layer.title).font(.caption).foregroundStyle(.secondary)
            }
            Text(pin.title).font(.headline)
            Text(pin.subtitle).font(.subheadline).foregroundStyle(.secondary)
            HStack {
                if let id = pin.eventId {
                    Button("Mở sự kiện") { dismiss(); onEvent(id) }.buttonStyle(.borderedProminent)
                }
                if let id = pin.mstationId {
                    Button("Xem trạm") { dismiss(); onStation(id) }.buttonStyle(.borderedProminent)
                }
                Button("Thẻ điểm tại đây") { dismiss(); onBrief() }.buttonStyle(.bordered)
            }
            Spacer()
        }
        .padding()
    }
}

struct LayerSheet: View {
    @Binding var store: String
    @Binding var showGrey: Bool
    let legend: MapLegend?
    let polLegend: PolLegend?

    func isOn(_ l: MapLayer) -> Binding<Bool> {
        Binding(get: { store.split(separator: ",").contains(Substring(l.rawValue)) },
                set: { on in
                    var s = Set(store.split(separator: ",").map { String($0) })
                    if on { s.insert(l.rawValue) } else { s.remove(l.rawValue) }
                    store = MapLayer.allCases.map { $0.rawValue }.filter { s.contains($0) }.joined(separator: ",")
                })
    }

    var body: some View {
        NavigationStack {
            List {
                Section("Lớp dữ liệu") {
                    ForEach(MapLayer.allCases) { l in
                        Toggle(isOn: isOn(l)) { Label(l.title, systemImage: l.icon) }
                    }
                }
                Section("Ô nhiễm sông kênh – số đo + mô hình") {
                    LegendRow(color: Theme.high, dashed: false, text: "Đo trực tiếp – nét đậm (trạm sát đoạn, ≤ 12 tháng)")
                    LegendRow(color: Theme.high.opacity(0.8), dashed: false, text: "Ước lượng: mô hình + số đo trạm gần – nét vừa (càng đậm càng tin cậy)")
                    LegendRow(color: Theme.low, dashed: false, text: "Theo mô hình (chưa có số đo gần) – nét mảnh")
                    LegendRow(color: Theme.mid.opacity(0.65), dashed: true, text: "Số đo cũ (> 12 tháng) – nét chấm")
                    Toggle("Hiện đoạn chưa có dữ liệu (xám)", isOn: $showGrey)
                    if let m = polLegend?.method { Text(m).font(.caption).foregroundStyle(.secondary) }
                    Text("Đỏ = Cao (QCVN mức D / vượt Bảng 1) · cam = Trung bình (mức C) · xanh = Thấp (A, B). Chạm 1 đoạn để xem căn cứ.").font(.caption).foregroundStyle(.secondary)
                }
                Section("Chú giải đoạn sông (khi phóng xa)") {
                    LegendRow(color: Theme.high, dashed: false, text: "Cao – có nguồn công nghiệp / tin / quan sát")
                    LegendRow(color: Theme.mid, dashed: false, text: "Trung bình")
                    LegendRow(color: Theme.verify, dashed: true, text: "\"Cao\" chỉ do khu dân cư → cần xác minh")
                    Text("Không có màu = không đủ dữ liệu, KHÔNG có nghĩa là an toàn.").font(.caption).foregroundStyle(.secondary)
                    if let l = legend?.attribution { Text(l).font(.caption2).foregroundStyle(.tertiary) }
                }
            }
            .navigationTitle("Lớp bản đồ")
            .navigationBarTitleDisplayMode(.inline)
        }
    }
}

struct LegendRow: View {
    let color: Color
    let dashed: Bool
    let text: String
    var body: some View {
        HStack {
            Path { p in p.move(to: CGPoint(x: 0, y: 6)); p.addLine(to: CGPoint(x: 34, y: 6)) }
                .stroke(color, style: StrokeStyle(lineWidth: 5, lineCap: .round, dash: dashed ? [6, 5] : []))
                .frame(width: 34, height: 12)
            Text(text).font(.subheadline)
        }
    }
}

/// Kết quả tra theo bán kính / vùng vẽ
struct AreaResultView: View {
    let request: AreaRequest
    @EnvironmentObject var app: AppModel
    @State private var r: AreaResult?
    @State private var error: String?
    @State private var loading = false

    var body: some View {
        List {
            if r == nil { LoadStatus(loading: loading, error: error) { Task { await load() } } }
            if let r = r {
                Section {
                    KV(k: r.mode == "radius" ? "Vòng tròn" : "Vùng vẽ", v: Fmt.num(r.areaKm2, digits: 1) + " km²")
                    KV(k: "Đoạn sông Cao / Trung bình", v: "\(r.segments.high) / \(r.segments.mid)")
                    if r.segments.needsEvidence > 0 { KV(k: "…cần xác minh (chỉ do dân cư)", v: "\(r.segments.needsEvidence)") }
                    if !r.segments.names.isEmpty { Text(r.segments.names.joined(separator: ", ")).font(.caption).foregroundStyle(.secondary) }
                }
                Section("Sự kiện (\(r.events.count))") {
                    ForEach(r.events) { e in NavigationLink { EventDetailView(eventId: e.id) } label: { EventRow(e: e) } }
                }
                if !r.measurements.isEmpty {
                    Section("Mẫu đo (\(r.measurements.count))") {
                        ForEach(r.measurements, id: \.key) { m in
                            KV(k: Fmt.day(m.at) + " · " + (m.lab ?? ""), v: "QCVN " + (m.class ?? "?") + ((m.healthOk ?? true) ? "" : " · vượt Bảng 1"))
                        }
                    }
                }
                if let ms = r.mstations, !ms.isEmpty {
                    Section("Trạm quan trắc công khai (\(ms.count))") {
                        ForEach(ms) { s in NavigationLink { MStationDetailView(stationId: s.id, title: s.name) } label: { MStationRow(s: s) } }
                    }
                }
                if !r.sources.isEmpty {
                    Section("Nguồn có khả năng liên quan (\(r.sources.count))") {
                        ForEach(r.sources, id: \.self) { s in Text(verbatim: (s.name ?? "Nguồn") + " – " + (s.kindVi ?? s.kind)).font(.subheadline) }
                    }
                }
                if !r.receptors.isEmpty || !r.structures.isEmpty {
                    Section("Đối tượng & công trình") {
                        ForEach(r.receptors + r.structures, id: \.self) { f in
                            Text(verbatim: Labels.of(Labels.featureKind, f.kind) + (f.name.map { " – " + $0 } ?? "")).font(.subheadline)
                        }
                    }
                }
                Section("Phương pháp & giới hạn") {
                    Text(r.method).font(.subheadline)
                    ForEach(r.limits, id: \.self) { l in Bullet(text: l) }
                }
            }
        }
        .navigationTitle("Tra vùng")
        .navigationBarTitleDisplayMode(.inline)
        .task { if r == nil { await load() } }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do {
            if let poly = request.polygon {
                r = try await app.api.area(polygon: poly.map { [$0.lat, $0.lon] })
            } else if let c = request.center {
                r = try await app.api.area(lat: c.lat, lon: c.lon, km: request.km)
            }
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// chấm trạm có số đo, ghi mức QCVN
struct QualityDot: View {
    let pin: MapPin
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 5).fill(pin.color).frame(width: 22, height: 22)
            Text(verbatim: pin.badge ?? "").font(.system(size: 12, weight: .heavy)).foregroundStyle(.white)
        }
        .overlay(RoundedRectangle(cornerRadius: 5).stroke(.white, lineWidth: 1.5))
        .shadow(radius: 2)
    }
}

/// căn cứ tô màu 1 đoạn sông
struct PolDetailRequest: Identifiable {
    let pick: PolPick?
    let point: GeoPoint
    var id: String { (pick?.id ?? "pt") + "@" + point.id }
}

/// bảng tóm tắt khi chạm 1 đoạn sông / mặt nước
struct PolLineSheet: View {
    let pick: PolPick
    var onStation: (String) -> Void
    var onDetail: () -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                PolPickSummary(pick: pick, onStation: { id in dismiss(); onStation(id) })
                Button { dismiss(); onDetail() } label: { Label("Xem chi tiết điểm này", systemImage: "doc.text.magnifyingglass") }
                    .buttonStyle(.borderedProminent)
                Text("Mẹo: bấm giữ trên bản đồ để mở thẳng chi tiết.").font(.caption2).foregroundStyle(.secondary)
            }
            .padding()
        }
    }
}

/// mức + căn cứ của 1 đoạn / mặt nước (mô hình, sau hiệu chỉnh, trạm dùng, độ tin cậy…)
struct PolPickSummary: View {
    let pick: PolPick
    var onStation: (String) -> Void

    var body: some View {
        let l = pick
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                LevelBadge(level: l.level, label: l.label, needsEvidence: l.needsEvidence)
                Spacer()
            }
            Text(verbatim: l.title).font(.headline)
            if !l.name.isEmpty && !l.kind.isEmpty { Text(verbatim: l.kind).font(.caption).foregroundStyle(.secondary) }
            Text(Labels.of(Labels.polState, l.state)).font(.subheadline).foregroundStyle(.secondary)
            if let b = l.basis {
                if l.state == "estimated" || l.state == "inferred" {
                    KV(k: "Mô hình", v: Labels.level(b.model))
                    if let e = b.estimate, l.state == "estimated" { KV(k: "Sau hiệu chỉnh", v: Fmt.num(e, digits: 2) + " (0 Thấp – 2 Cao)") }
                    if let c = b.confidence, l.state == "estimated" { KV(k: "Độ tin cậy số đo", v: Fmt.num(c * 100, digits: 0) + "%") }
                }
                if let refs = b.stations, refs.count > 1 {
                    ForEach(refs, id: \.self) { r in
                        KV(k: r.station ?? "Trạm", v: "mức " + (r.cls ?? "–") + " · " + Fmt.km(r.km) + ((r.fresh ?? true) ? "" : " · cũ"))
                    }
                } else if let st = b.station { KV(k: "Trạm / mẫu", v: st) }
                if let km = b.km { KV(k: "Cách đoạn", v: Fmt.km(km)) }
                if let at = b.at { KV(k: "Ngày đo", v: Fmt.day(at) + (b.ageDays.map { " (" + String($0) + " ngày trước)" } ?? "")) }
                if let c = b.cls { KV(k: "QCVN 08:2023", v: "mức " + c) }
                if let w = b.wqi { KV(k: "WQI", v: Fmt.num(w, digits: 0)) }
                if let n = b.note { Text(n).font(.caption) }
                ForEach(b.exceed ?? [], id: \.self) { e in Bullet(text: e, color: Theme.mid) }
                if l.state == "inferred" && (b.resOnly ?? false) { Text("Mức mô hình chỉ do khu dân cư – cần xác minh.").font(.caption).foregroundStyle(.secondary) }
                if let sid = b.stationId, !sid.hasPrefix("mau:") {
                    Button("Xem trạm") { onStation(sid) }.buttonStyle(.bordered)
                }
            }
            if l.level == nil { Text("Chưa có số đo hay mô hình cho đoạn này – không có nghĩa là sạch.").font(.caption).foregroundStyle(.secondary) }
        }
    }
}
