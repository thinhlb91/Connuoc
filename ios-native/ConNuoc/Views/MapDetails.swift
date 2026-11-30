import SwiftUI
import MapKit

// MARK: - Ảnh vệ tinh của 1 điểm (MapKit snapshot)

struct SatelliteThumb: View {
    let lat: Double
    let lon: Double
    var height: CGFloat = 150
    @State private var img: UIImage?

    var body: some View {
        ZStack {
            if let img { Image(uiImage: img).resizable().scaledToFill() } else { Theme.card2.shimmering() }
            Circle().fill(Theme.coral).frame(width: 12, height: 12).overlay(Circle().stroke(.white, lineWidth: 2))
        }
        .frame(height: height).frame(maxWidth: .infinity)
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .task(id: "\(lat),\(lon)") { await load() }
    }

    private func load() async {
        let o = MKMapSnapshotter.Options()
        o.region = MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: lat, longitude: lon), latitudinalMeters: 900, longitudinalMeters: 1400)
        o.size = CGSize(width: 600, height: 300)
        o.mapType = .satellite
        o.pointOfInterestFilter = .excludingAll
        if let s = try? await MKMapSnapshotter(options: o).start() { img = s.image }
    }
}

// MARK: - Điểm câu

struct SpotDetailView: View {
    @Environment(AppState.self) private var app
    @Environment(\.dismiss) private var dismiss
    let spot: Spot
    @Binding var tab: Int
    @State private var comm: [CommunityCatch] = []
    @State private var fishInfo: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    SatelliteThumb(lat: spot.lat, lon: spot.lon)
                    Text("Ảnh vệ tinh khu vực điểm câu · Apple Maps").font(.caption2).foregroundStyle(Theme.mute)
                    Text("\(app.waterIcon(spot.water)) \(app.waterByKey[spot.water]?.name ?? "") · \(spot.kind) · \(String(format: "%.4f, %.4f", spot.lat, spot.lon))")
                        .font(.caption).foregroundStyle(Theme.mute)
                    if spot.protected { Warn(text: "🛡 Khu bảo tồn / có vùng cấm khai thác. Hỏi ban quản lý, tuân thủ biển báo.") }
                    if !spot.note.isEmpty { Text(spot.note).font(.subheadline).foregroundStyle(Theme.text) }
                    if !spot.season.isEmpty { Text("🗓️ Mùa đẹp: \(spot.season)").font(.subheadline).foregroundStyle(Theme.sun) }
                    if !spot.fish.isEmpty {
                        Text("Loài thường gặp").font(.headline)
                        FlowLayout { ForEach(spot.fish, id: \.self) { k in FishChip(key: k, name: app.fishName(k)) { fishInfo = k } } }
                    }
                    if !comm.isEmpty {
                        Text("Pha bắt gần nhất (dữ liệu)").font(.headline)
                        ForEach(comm) { c in
                            HStack(spacing: 10) {
                                if let k = c.fish { FishThumb(key: k, size: 38) }
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(c.name).font(.subheadline.bold())
                                    Text("\(Fmt.dateTime(c.t))\(c.method.map { " · 🎣 \($0)" } ?? "")").font(.caption).foregroundStyle(Theme.mute)
                                }
                            }
                        }
                        Text("Số liệu do người câu tự ghi, chỉ để tham khảo.").font(.caption2).foregroundStyle(Theme.mute)
                    }
                    PrimaryButton(title: "📈 Xem dự báo tại đây") {
                        dismiss()
                        Task {
                            if app.water != spot.water { app.setWater(spot.water) }
                            tab = 0
                            await app.setPlace(Place(lat: spot.lat, lon: spot.lon, name: spot.name, src: spot.kind))
                        }
                    }
                    HStack {
                        PrimaryButton(title: "🧭 Chỉ đường", ghost: true) { openMaps(spot.lat, spot.lon, spot.name) }
                    }
                    Text("Toạ độ là khu vực tham khảo – kiểm tra đường đi, quy định địa phương trước khi đến.").font(.caption2).foregroundStyle(Theme.mute)
                }
                .padding(16)
            }
            .background(Theme.bg.ignoresSafeArea())
            .navigationTitle(spot.name)
            .navigationBarTitleDisplayMode(.inline)
            .closeButton()
            .task { if spot.catches > 0 { comm = await Engine.shared.spotCatches(spot.id) } }
            .sheet(item: $fishInfo) { k in NavigationStack { FishDetailView(key: k).closeButton() } }
        }
    }
}

func openMaps(_ lat: Double, _ lon: Double, _ name: String) {
    let item = MKMapItem(placemark: MKPlacemark(coordinate: CLLocationCoordinate2D(latitude: lat, longitude: lon)))
    item.name = name
    item.openInMaps(launchOptions: [MKLaunchOptionsDirectionsModeKey: MKLaunchOptionsDirectionsModeDriving])
}

// MARK: - Vùng nước: có cá gì, chất lượng nước, có nên ăn, dòng chảy

struct WaterInfoView: View {
    @Environment(AppState.self) private var app
    @Environment(\.dismiss) private var dismiss
    let target: WaterTarget
    @Binding var tab: Int
    /// bấm giữ: lần dòng chảy ngay trong bảng, xong thì báo bản đồ vẽ đường nước
    var onFlow: ((FlowInfo?) -> Void)? = nil
    @State private var fish: WaterFishInfo?
    @State private var news: WaterNewsInfo?
    @State private var risk: WaterRiskInfo?
    @State private var flow: FlowInfo?
    @State private var flowDone = false
    @State private var fishDone = false
    @State private var newsDone = false
    @State private var riskDone = false
    @State private var fishInfo: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Text("\(app.habByKey[target.hab]?.icon ?? "💧") \(app.habByKey[target.hab]?.name ?? "")\(target.kind.isEmpty ? "" : " · \(target.kind)") · \(String(format: "%.4f, %.4f", target.lat, target.lon))")
                        .font(.caption).foregroundStyle(Theme.mute)
                    if target.flow {
                        if let f = flow, let d = f.snapD, d >= 40 {
                            Text("📍 Chỗ bấm cách đường nước \(d >= 1000 ? Fmt.num(d / 1000, 1) + " km" : "\(Int(d)) m") – đã tính tại điểm gần nhất trên \(f.name?.isEmpty == false ? f.name! : (f.kind ?? "kênh").lowercased()) (chấm trắng trên bản đồ).")
                                .font(.caption).foregroundStyle(Theme.mute)
                        }
                        if let f = flow, f.line == true { FlowCard(f: f) }
                        else if !flowDone { Loading(text: "Đang lần dòng chảy: tải bản đồ sông, kênh ~5 km, nối mạng lưới, dò nguồn ô nhiễm dọc dòng…") }
                        else if let e = flow?.error { Warn(text: e) }
                        else if flow?.none == true { Warn(text: "Chỗ bấm không phải sông, kênh, rạch, hồ, ao (không có đường nước nào trong 300 m) nên không đánh giá ô nhiễm & có nên ăn. Bấm giữ đúng lên đường nước màu xanh.") }
                    }
                    if !notWater {
                        quality
                        eat
                    }
                    species
                    HStack {
                        PrimaryButton(title: "📈 Dự báo tại đây") {
                            dismiss()
                            let w = app.habByKey[target.hab]?.water ?? app.water
                            Task {
                                if w != app.water { app.setWater(w) }
                                tab = 0
                                await app.setPlace(Place(lat: target.lat, lon: target.lon, name: title, src: target.kind))
                            }
                        }
                    }
                }
                .padding(16)
            }
            .background(Theme.bg.ignoresSafeArea())
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .closeButton()
            // 3–4 phần tải song song, phần nào xong hiện trước
            .task { fish = await Engine.shared.waterFish(lat: target.lat, lon: target.lon, hab: target.hab, name: target.name); fishDone = true }
            .task { news = await Engine.shared.waterNews(lat: target.lat, lon: target.lon, hab: target.hab, name: target.name); newsDone = true }
            .task { risk = await Engine.shared.waterRisk(lat: target.lat, lon: target.lon, hab: target.hab, name: target.name, kind: target.kind, onWater: target.onWater); riskDone = true }
            .task {
                guard target.flow else { return }
                flow = await Engine.shared.flowAt(lat: target.lat, lon: target.lon, onWater: target.onWater)
                flowDone = true
                onFlow?(flow?.line == true ? flow : nil)
            }
            .sheet(item: $fishInfo) { k in NavigationStack { FishDetailView(key: k).closeButton() } }
        }
    }

    /// bấm giữ ngoài vùng nước: không có kênh nào để lần → không đưa kết luận ô nhiễm (tránh lấy nhầm con mương xa)
    private var notWater: Bool { target.flow && flow?.none == true }

    private var title: String {
        if !target.name.isEmpty { return target.name }
        if let n = flow?.name, !n.isEmpty { return n }
        return target.kind.isEmpty ? "Vùng nước" : target.kind
    }

    private var quality: some View {
        Card(title: "💧 Chất lượng nước") {
            // tin theo dòng chảy (khi đã lần xong) thay cho tin theo tên/vị trí
            let items = risk?.news ?? news?.news
            if let items {
                if items.isEmpty {
                    Text("Chưa thấy tin cá chết / ô nhiễm \(risk?.flow == true ? "về vùng nước này hay dọc dòng chảy tới đây" : "về vùng nước này") từ 5/2026 tới nay (\(news?.db == true ? "tra CSDL tin ô nhiễm báo chí, cập nhật 2 lần/ngày" : "bản lưu trên máy")).")
                        .font(.caption).foregroundStyle(Theme.mute)
                } else {
                    Text(risk == nil && !riskDone ? "⚠️ Tin báo chí quanh đây – đang lọc theo dòng chảy…" : risk?.flow == true ? "⚠️ Tin báo chí dọc dòng chảy tới đây (từ 5/2026)" : "⚠️ Tin báo chí (từ 5/2026)")
                        .font(.subheadline.bold()).foregroundStyle(Theme.coral)
                    ForEach(items, id: \.self) { n in
                        VStack(alignment: .leading, spacing: 2) {
                            Text("\(n.date.map { Fmt.date($0) } ?? "") · \(n.kinds.isEmpty ? "ô nhiễm" : n.kinds.joined(separator: ", "))").font(.caption.bold())
                            if let u = n.url.flatMap(URL.init(string:)) { Link(n.title, destination: u).font(.caption) } else { Text(n.title).font(.caption) }
                            Text("\(n.source ?? "")\(n.where.isEmpty ? "" : " " + n.where)").font(.caption2).foregroundStyle(Theme.mute)
                        }
                    }
                }
            } else if !newsDone { Loading(text: "Tra CSDL tin cá chết, ô nhiễm nguồn nước…") }
            if let s = news?.salinity {
                (Text("🧂 Độ mặn – trạm \(s.station) (sông \(s.river), cách ~\(Fmt.num(s.km)) km): ") + Text("\(s.gl.map { Fmt.num($0, 1) } ?? "–") g/l · \(s.label)").bold().foregroundColor(Color(hex: s.color)))
                    .font(.caption)
            }
            if let r = risk?.risk {
                (Text(r.flow ? "🌊 Nguy cơ ô nhiễm theo dòng chảy: " : "🏭 Nguy cơ ô nhiễm (ước tính): ") + Text(r.label).bold().foregroundColor(Color(hex: r.color)))
                    .font(.caption)
                if let m = r.model, r.flow {
                    ModelBreakdown(m: m)
                } else {
                    Text(r.why.isEmpty ? "Không thấy khu công nghiệp, bãi rác, điểm xả lớn gần đây." : r.why.joined(separator: " · ")).font(.caption2).foregroundStyle(Theme.mute)
                }
            } else if !riskDone {
                Loading(text: "Lần dòng chảy & dò khu công nghiệp, bãi rác, điểm xả quanh đây…")
            }
        }
    }

    @ViewBuilder private var eat: some View {
        if let e = risk?.eat {
            Card {
                HStack(alignment: .firstTextBaseline) {
                    Text("🍽️ Có nên ăn cá câu ở đây?").font(.headline)
                    Spacer()
                    Text(e.label).font(.subheadline.weight(.heavy)).foregroundStyle(Color(hex: e.color))
                }
                Text(e.text).font(.caption)
                if !e.reasons.isEmpty { Text("Lý do: " + e.reasons.joined(separator: " · ")).font(.caption2).foregroundStyle(Theme.mute) }
                DisclosureGroup("Cách giảm rủi ro") {
                    Text("• Ưu tiên cá nhỏ, ăn thịt phi-lê, bỏ da, mỡ, nội tạng, đầu.\n• Nướng/hấp để mỡ chảy ra; không dùng nước luộc, mỡ cá.\n• Phụ nữ mang thai, trẻ nhỏ nên hạn chế cá câu ở sông, kênh đô thị.\n• Không ăn cá có mùi lạ, mắt đục, thân dị dạng, hoặc câu sau đợt cá chết.\nNguồn: US EPA, NY State Department of Health.")
                        .font(.caption2).foregroundStyle(Theme.mute)
                }.font(.caption).tint(Theme.teal)
            }
        } else if !riskDone {
            Card(title: "🍽️ Có nên ăn cá câu ở đây?") { Loading(text: "Đang đánh giá theo tin ô nhiễm & nguồn thải quanh đây…") }
        }
    }

    private var species: some View {
        Card(title: "🐟 Có cá gì ở đây?") {
            if let i = fish {
                if let wf = i.wf, !wf.rows.isEmpty {
                    Text("Ghi nhận ngay tại vùng nước này (\(wf.n) bản ghi iNaturalist/GBIF):").font(.caption.bold())
                    FlowLayout {
                        ForEach(wf.rows) { r in FishChip(key: r.key, name: r.name, badge: "×\(r.count)\(r.predicted ? " ✓" : "")") { fishInfo = r.key } }
                    }
                }
                if i.list.isEmpty {
                    Text("Chưa có nguồn nào ghi nhận loài phù hợp loại nước này quanh đây – chưa đủ dữ liệu, không có nghĩa là không có cá.").font(.caption).foregroundStyle(Theme.mute)
                } else {
                    Text("**\(i.fresh)**/\(i.list.count) loài có ghi nhận trong 6 tháng · \(i.occ.records) bản ghi cá trong \(Fmt.num(i.R)) km").font(.caption).foregroundStyle(Theme.mute)
                    ForEach(i.list) { e in EvidenceRow(e: e) { fishInfo = e.key } }
                }
                Text("Suy luận cho đúng loại nước từ: ghi nhận iNaturalist/GBIF, khảo sát khoa học, lưu vực, tin thả cá, pha bắt cộng đồng, điểm câu, nhật ký của bạn. Loài không hợp loại nước bị loại.")
                    .font(.caption2).foregroundStyle(Theme.mute)
            } else if !fishDone {
                Loading(text: "Đọc ghi nhận iNaturalist, GBIF, khảo sát, lưu vực, pha bắt quanh đây…")
            } else {
                Warn(text: "Không tải được danh sách loài – kiểm tra mạng rồi thử lại.")
            }
        }
    }
}

/// Phần đóng góp của từng nguồn & lưu lượng pha loãng (mô hình cân bằng khối lượng)
struct ModelBreakdown: View {
    let m: RiskModel
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("Lưu lượng tại đây ~\(m.Q < 10 ? Fmt.num(m.Q, 1) : Fmt.num(m.Q)) m³/s · \(m.qsrc). Chất bẩn được pha loãng theo lưu lượng này; chất hữu cơ phân huỷ dần theo thời gian nước chảy, kim loại / chất độc thì không.")
                .font(.caption2).foregroundStyle(Theme.mute)
            ForEach(m.parts, id: \.self) { p in
                HStack(alignment: .top, spacing: 6) {
                    Text(p.ic)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(p.name).font(.caption.bold()).lineLimit(2)
                        Text("\(p.dir)\(p.tt)").font(.caption2).foregroundStyle(Theme.mute)
                    }
                    Spacer()
                    Text("\(p.pct)%").font(.caption.weight(.heavy)).foregroundStyle(Theme.coral)
                }
            }
        }
    }
}


struct FlowCard: View {
    let f: FlowInfo
    var body: some View {
        Card {
            HStack(alignment: .firstTextBaseline) {
                Text("🌊 Ảnh hưởng theo dòng chảy").font(.headline)
                Spacer()
                if let v = f.verdict { Text(v.label).font(.subheadline.weight(.heavy)).foregroundStyle(Color(hex: v.color)) }
            }
            (Text("\(f.name?.isEmpty == false ? f.name! : (f.kind ?? "")): đã lần ")
             + Text("\(Fmt.num(f.upKm, 1)) km ngược dòng").bold().foregroundColor(Theme.coral)
             + Text(" (nước chảy tới chỗ bạn) và ")
             + Text("\(Fmt.num(f.downKm, 1)) km xuôi dòng").bold().foregroundColor(Theme.teal)
             + Text((f.tribs ?? []).isEmpty ? "." : " · nhận nước từ: \((f.tribs ?? []).prefix(4).joined(separator: ", ")).")).font(.caption)
            if f.tidal == true {
                Text("Vùng chịu ảnh hưởng thủy triều: nước chảy ngược khi triều lên – nguồn ô nhiễm ở cả hai phía đều có thể tới chỗ bạn.")
                    .font(.caption2).padding(8).background(Theme.sky.opacity(0.12), in: RoundedRectangle(cornerRadius: 10))
            }
            if let h = f.here, !h.isEmpty {
                Text("Tin ô nhiễm về chính kênh này:").font(.caption.bold())
                ForEach(h, id: \.self) { n in Text("⚠️ \(n.name)").font(.caption) }
            }
            let up = (f.sources ?? []).filter { $0.side == "up" }, dn = (f.sources ?? []).filter { $0.side != "up" }
            if up.isEmpty {
                Text("Không thấy khu công nghiệp, bãi rác, điểm xả hay tin ô nhiễm trong 300 m dọc đoạn ngược dòng.").font(.caption).foregroundStyle(Theme.mute)
            } else {
                Text("Thượng nguồn (ảnh hưởng trực tiếp):").font(.caption.bold())
                ForEach(up, id: \.self) { s in src(s) }
            }
            if !dn.isEmpty {
                Text(f.tidal == true ? "Hạ nguồn (ảnh hưởng khi triều lên):" : "Hạ nguồn (ít ảnh hưởng):").font(.caption.bold())
                ForEach(dn, id: \.self) { s in src(s) }
            }
            if let r = f.res, r.n > 0 { Text("🏘️ Khu dân cư dọc dòng: \(r.n) khu (~\(Int(r.ha)) ha) – nước thải sinh hoạt").font(.caption) }
            if let m = f.model { ModelBreakdown(m: m) }
            Text("Trên bản đồ: đỏ = đường nước từ nguồn ô nhiễm tới chỗ bạn · cam = thượng nguồn · xanh đứt = hạ nguồn. Hướng chảy theo OpenStreetMap.")
                .font(.caption2).foregroundStyle(Theme.mute)
        }
    }

    private func src(_ s: FlowSource) -> some View {
        let t = "\(s.icon) \(s.name) · cách \(s.along < 1000 ? "\(Int((s.along / 10).rounded()) * 10) m" : "\(Fmt.num(s.along / 1000, 1)) km")\((s.off ?? 0) > 50 ? " (lệch \(Int(s.off ?? 0)) m khỏi dòng)" : "")"
        return Group {
            if let u = s.url.flatMap(URL.init(string:)) { Link(t, destination: u) } else { Text(t) }
        }.font(.caption)
    }
}

// MARK: - Ô ghi nhận cá

struct OccInfoView: View {
    let id: Int
    var tag: String = "map"
    @State private var info: OccInfo?
    @State private var fishInfo: String?
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 10) {
                    if let i = info {
                        Text("\(i.cells > 1 ? "Gộp \(i.cells) ô ~2 km" : "Ô ~2 km") · \(i.inat) bản ghi iNaturalist · \(i.gbif) bản ghi GBIF\(i.other > 0 ? " · +\(i.other) loài khác ngoài danh sách app" : "")")
                            .font(.caption).foregroundStyle(Theme.mute)
                        ForEach(i.rows) { r in
                            Button { fishInfo = r.key } label: {
                                HStack(spacing: 10) {
                                    FishThumb(key: r.key, size: 44)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(r.name).font(.subheadline.bold()).foregroundStyle(Theme.text)
                                        Text("\(r.count) bản ghi").font(.caption2).foregroundStyle(Theme.mute)
                                        Text("🕒 \(r.last > 0 ? (r.year ? "năm \(Calendar.current.component(.year, from: Date(timeIntervalSince1970: r.last / 1000)))" : "gần nhất \(Fmt.date(r.last))") : "không rõ ngày")\(r.fresh ? "" : " · cũ hơn 6 tháng")")
                                            .font(.caption2).foregroundStyle(r.fresh ? Theme.teal : Color(hex: "#C9A86B"))
                                    }
                                    Spacer()
                                }.padding(8).background(Theme.card, in: RoundedRectangle(cornerRadius: 12))
                            }.buttonStyle(PressStyle())
                        }
                        Text("Nguồn: iNaturalist (ảnh người dân, cộng đồng định danh) · GBIF (mẫu bảo tàng, khảo sát…). Cập nhật hằng tuần.").font(.caption2).foregroundStyle(Theme.mute)
                    } else { Loading(text: "Đang đọc ghi nhận cá quanh đây…").padding(.top, 40) }
                }.padding(16)
            }
            .background(Theme.bg.ignoresSafeArea())
            .navigationTitle("Ghi nhận cá quanh đây").navigationBarTitleDisplayMode(.inline)
            .closeButton()
            .task { info = await Engine.shared.occInfo(id, tag: tag) }
            .sheet(item: $fishInfo) { k in NavigationStack { FishDetailView(key: k).closeButton() } }
        }
    }
}

// MARK: - Ảnh vệ tinh thu nhỏ (ô ảnh Esri World Imagery quanh toạ độ – như danh sách điểm câu trên web)

struct TileXY: Hashable { let x: Int; let y: Int }

struct EsriThumb: View {
    let lat: Double
    let lon: Double
    var w: CGFloat = 72
    var h: CGFloat = 72
    var z: Int = 15

    var body: some View {
        let Z = z + 1, T: Double = 128                       // ô 256px ở mức z+1 vẽ thành 128pt → nét trên màn retina
        let n = pow(2.0, Double(Z)) * T
        let px = (lon + 180) / 360 * n
        let la = lat * .pi / 180
        let py = (1 - log(tan(la) + 1 / cos(la)) / .pi) / 2 * n
        let x0 = Int(floor((px - Double(w) / 2) / T)), x1 = Int(floor((px + Double(w) / 2) / T))
        let y0 = Int(floor((py - Double(h) / 2) / T)), y1 = Int(floor((py + Double(h) / 2) / T))
        let tiles = (x0...max(x0, x1)).flatMap { x in (y0...max(y0, y1)).map { TileXY(x: x, y: $0) } }
        return ZStack(alignment: .topLeading) {
            Theme.card2
            ForEach(tiles, id: \.self) { t in
                AsyncImage(url: URL(string: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/\(Z)/\(t.y)/\(t.x)")) { img in
                    img.resizable()
                } placeholder: { Color.clear }
                .frame(width: T, height: T)
                .offset(x: CGFloat(Double(t.x) * T - px + Double(w) / 2), y: CGFloat(Double(t.y) * T - py + Double(h) / 2))
            }
            Circle().fill(Theme.coral).frame(width: 8, height: 8).overlay(Circle().stroke(.white, lineWidth: 1.5))
                .offset(x: w / 2 - 4, y: h / 2 - 4)
        }
        .frame(width: w, height: h, alignment: .topLeading)
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

// MARK: - Chế độ danh sách của tab Bản đồ

struct MapListView: View {
    @Environment(AppState.self) private var app
    let filter: String
    let hab: String?
    let shown: MapSpotList?
    let ref: CLLocationCoordinate2D
    let onPick: (MapPick) -> Void
    @State private var waters: [NearWater] = []
    @State private var watersLoading = false
    @State private var occ: [OccMarker] = []

    var body: some View {
        List {
            switch filter {
            case "occ":
                Section("Ghi nhận cá quanh \(placeName)") {
                    if occ.isEmpty { Loading(text: "Đang tải ghi nhận…").listRowBackground(Theme.card) }
                    ForEach(occ) { o in
                        Button { onPick(.occ(o.id, "list")) } label: {
                            HStack {
                                Text("🐟").font(.title2)
                                VStack(alignment: .leading) {
                                    Text("\(o.n) loài ghi nhận").font(.subheadline.bold()).foregroundStyle(Theme.text)
                                    Text("cách \(km(o.lat, o.lon))\(o.fresh ? " · có ghi nhận ≤ 6 tháng" : " · dữ liệu cũ")").font(.caption).foregroundStyle(o.fresh ? Theme.teal : Theme.mute)
                                }
                            }
                        }.listRowBackground(Theme.card)
                    }
                }
            default:
                Section {
                    if watersLoading && waters.isEmpty { HStack { Loading(text: "Đang dò sông, kênh, hồ quanh đây…") }.listRowBackground(Theme.card) }
                    else if waters.isEmpty { Text("Không thấy sông, kênh, hồ nào trong ~2 km (hoặc mất mạng).").font(.caption).foregroundStyle(Theme.mute).listRowBackground(Theme.card) }
                    ForEach(waters) { w in
                        Button { onPick(.water(WaterTarget(lat: w.lat, lon: w.lon, hab: w.hab, name: w.name, kind: w.kind))) } label: {
                            HStack(spacing: 10) {
                                EsriThumb(lat: w.lat, lon: w.lon, w: 64, h: 64, z: 15)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(w.name.isEmpty ? w.kind : w.name).font(.subheadline.bold()).foregroundStyle(Theme.text)
                                    Text("\(app.habByKey[w.hab]?.icon ?? "💧") \(w.kind) · cách \(w.km < 1 ? "\(Int(w.km * 1000)) m" : "\(Fmt.num(w.km, 1)) km")").font(.caption).foregroundStyle(Theme.mute)
                                    Text("Chạm để xem có cá gì, chất lượng nước").font(.caption2).foregroundStyle(Theme.teal)
                                }
                            }
                        }.listRowBackground(Theme.card)
                    }
                } header: { Text("💧 Vùng nước gần \(placeName)") }
                Section {
                    ForEach(shown?.near ?? [], id: \.self) { n in
                        if n.id < app.spots.count {
                            let s = app.spots[n.id]
                            Button { onPick(.spot(s)) } label: { SpotRow(s: s, km: n.km) }.listRowBackground(Theme.card)
                        }
                    }
                } header: { Text("📍 Điểm câu gần nhất (\(min(60, shown?.near.count ?? 0))/\((shown?.total ?? 0).formatted()))") } footer: { Text("Ảnh vệ tinh © Esri World Imagery – ảnh chụp từ trên cao của khu vực điểm câu.").font(.caption2) }
            }
        }
        .scrollContentBackground(.hidden)
        .background(Theme.bg.ignoresSafeArea())
        .task(id: "\(filter)|\(ref.latitude),\(ref.longitude)") { await load() }
    }

    private var placeName: String { app.place?.name ?? "đây" }
    private func km(_ lat: Double, _ lon: Double) -> String {
        let d = distKm(ref.latitude, ref.longitude, lat, lon)
        return d < 10 ? "\(Fmt.num(d, 1)) km" : "\(Fmt.num(d)) km"
    }

    private func load() async {
        let la = ref.latitude, lo = ref.longitude
        switch filter {
        case "occ":
            occ = (await Engine.shared.occIn(s: la - 0.3, w: lo - 0.3, n: la + 0.3, e: lo + 0.3, z: 11, tag: "list"))
                .sorted { distKm(la, lo, $0.lat, $0.lon) < distKm(la, lo, $1.lat, $1.lon) }
        default:
            watersLoading = true
            waters = await Engine.shared.watersNear(lat: la, lon: lo, km: 2)
            watersLoading = false
        }
    }
}

struct SpotRow: View {
    @Environment(AppState.self) private var app
    let s: Spot
    let km: Double
    var body: some View {
        HStack(spacing: 10) {
            EsriThumb(lat: s.lat, lon: s.lon, w: 64, h: 64, z: 14)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    if let k = s.fish.first { FishThumb(key: k, size: 22) }
                    Text(s.name).font(.subheadline.bold()).foregroundStyle(Theme.text).lineLimit(1)
                }
                Text("\(app.waterIcon(s.water)) \(s.kind) · cách \(km < 10 ? Fmt.num(km, 1) : Fmt.num(km)) km").font(.caption).foregroundStyle(Theme.mute).lineLimit(1)
                if s.catches > 0 { Text("🎣 \(s.catches) lần câu\(s.last > 0 ? ", gần nhất \(Fmt.date(s.last))" : "")").font(.caption2).foregroundStyle(Theme.teal) }
                else if !s.fish.isEmpty { Text(s.fish.prefix(4).map { app.fishName($0) }.joined(separator: ", ")).font(.caption2).foregroundStyle(Theme.mute).lineLimit(1) }
            }
        }
    }
}

// MARK: - Chú thích ký hiệu bản đồ (như nút ⓘ Chú thích của web)

struct LegendView: View {
    var body: some View {
        NavigationStack {
            List {
                row("📍", "Điểm câu biên soạn – màu theo loại nước (xanh dương: ngọt, xanh lá: lợ, ngọc: mặn); 🛡 = khu bảo tồn. Tắt ở nút lớp → 📍")
                row("🔢", "Vòng tròn có số = cụm nhiều ghim gần nhau (chạm để phóng to): màu ngọc = điểm câu · đỏ ⚠️ = tin ô nhiễm")
                row("🐠", "Điểm câu & pha bắt từ dữ liệu cộng đồng – bật ở nút lớp (mặc định tắt để thấy rõ sông, kênh)")
                row("〰️", "Sông, kênh, rạch, hồ, ao (OpenFreeMap/OpenStreetMap) – chạm để xem có cá gì, chất lượng nước; bấm giữ để lần dòng chảy")
                row("🐟", "Ô ghi nhận cá iNaturalist/GBIF (số = số loài; xanh = có ghi nhận ≤ 6 tháng)")
                row("⚠️", "Tin ô nhiễm, cá chết có vị trí (báo chí)")
                row("🧂", "Trạm đo mặn KTTV – số là độ mặn cao nhất (g/l), màu theo mức mặn")
                row("🍽️", "Chế độ An toàn ăn cá: tô màu từng đoạn sông/kênh (~1,2 km), hồ, ao theo kết luận \"Có nên ăn\" – xanh: rủi ro thấp hơn · vàng: hạn chế ăn · đỏ: không nên ăn · xám: đang tính / chưa đủ dữ liệu. Cùng mô hình với bảng vùng nước (nguồn thải dọc dòng chảy, pha loãng, tin báo chí)")
                row("━", "Dòng chảy (bấm giữ): ghim = nguồn thải góp vào ô nhiễm tại chỗ bấm (số % = phần đóng góp; đỏ ≥ 20%, cam ≥ 5%) · ◎ trắng = điểm tính trên đường tim kênh · đỏ = đường nước từ nguồn ô nhiễm tới chỗ bạn · cam = thượng nguồn · xanh đứt = hạ nguồn · trắng = đoạn bạn bấm")
            }
            .scrollContentBackground(.hidden).background(Theme.bg.ignoresSafeArea())
            .navigationTitle("Chú thích").navigationBarTitleDisplayMode(.inline)
            .closeButton()
        }
    }
    private func row(_ ic: String, _ t: String) -> some View {
        HStack(alignment: .top, spacing: 10) { Text(ic).frame(width: 28); Text(t).font(.subheadline) }.listRowBackground(Theme.card)
    }
}
