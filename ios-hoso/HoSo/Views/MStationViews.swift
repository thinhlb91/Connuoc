// Trạm quan trắc CÔNG KHAI (KTTV, OpenStreetMap, MRC, cổng tỉnh…): danh sách, chi tiết, trạm gần nhất trong thẻ điểm.
// Số liệu do nguồn công bố – Con Nước không đo; luôn ghi thực đo / bản tin / dự báo, tuổi dữ liệu, toạ độ chính xác hay xấp xỉ.
import SwiftUI
import Charts

struct MStationRow: View {
    let s: MStation
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack {
                Text(s.name).font(.subheadline.weight(.medium)).lineLimit(2)
                Spacer()
                if let k = s.km { Text(Fmt.km(k)).font(.caption).foregroundStyle(.secondary) }
            }
            Text(verbatim: (s.kindText ?? Labels.of(Labels.mstationKind, s.kind)) + " · " + (s.operator ?? s.source))
                .font(.caption).foregroundStyle(.secondary)
            LatestLine(s: s)
            if let q = s.quality { QualityLine(q: q) }
        }
    }
}

/// giá trị mới nhất nguồn công bố (gọn trên 1–2 dòng)
struct LatestLine: View {
    let s: MStation
    var text: String {
        guard let l = s.latest, !l.isEmpty else { return "Chưa có số liệu công bố" }
        let parts: [String] = l.keys.sorted().prefix(3).map { k in
            let v = l[k]!
            return k.uppercased() + " " + Fmt.num(v.value) + " " + (v.unit ?? "") + " (" + Labels.of(Labels.valueKind, v.kind) + ")"
        }
        return parts.joined(separator: " · ")
    }
    var body: some View {
        HStack(spacing: 6) {
            Text(verbatim: text).font(.caption2).foregroundStyle(.primary).lineLimit(2)
            if let a = s.ageDays { Text(verbatim: "· " + Fmt.num(a, digits: 0) + " ngày").font(.caption2).foregroundStyle(a > 15 ? Theme.mid : Color.secondary) }
        }
    }
}

struct MStationsView: View {
    @EnvironmentObject var app: AppModel
    @State private var page: MStationsPage?
    @State private var summary: MStationSummary?
    @State private var error: String?
    @State private var loading = false
    @State private var search = ""
    @State private var kind = ""
    @State private var nearMe = true

    var body: some View {
        List {
            if let sm = summary {
                Section {
                    KV(k: "Tổng số trạm đã gom", v: "\(sm.total)")
                    ForEach(sm.sources) { src in
                        KV(k: src.id, v: "\(src.n) trạm" + (src.lastSeen.map { " · " + Fmt.day($0) } ?? ""))
                    }
                } header: {
                    Text("Nguồn")
                } footer: {
                    Text("Mỗi nguồn ghi rõ giấy phép ở Thêm → Minh bạch. Số liệu do nguồn công bố, Con Nước không đo.")
                }
            }
            Section {
                Picker("Loại trạm", selection: $kind) {
                    Text("Mọi loại").tag("")
                    ForEach(Labels.mstationKind.keys.sorted(), id: \.self) { k in Text(Labels.mstationKind[k] ?? k).tag(k) }
                }
                .onChange(of: kind) { _, _ in Task { await load() } }
                Toggle("Quanh tôi (100 km)", isOn: $nearMe)
                    .disabled(app.location.current == nil)
                    .onChange(of: nearMe) { _, _ in Task { await load() } }
            }
            if page == nil { LoadStatus(loading: loading, error: error) { Task { await load() } } }
            if let p = page {
                Section(p.total > 0 ? "\(p.total) trạm" : "") {
                    if p.stations.isEmpty { Text("Không có trạm khớp bộ lọc.").foregroundStyle(.secondary) }
                    ForEach(p.stations) { s in
                        NavigationLink { MStationDetailView(stationId: s.id, title: s.name) } label: { MStationRow(s: s) }
                    }
                }
            }
        }
        .navigationTitle("Trạm quan trắc")
        .searchable(text: $search, prompt: "Tên trạm, sông, tỉnh…")
        .onSubmit(of: .search) { Task { await load() } }
        .refreshable { await load() }
        .task { if page == nil { await load() } }
    }

    func load() async {
        loading = true
        defer { loading = false }
        var q: [String: String] = ["limit": "300"]
        if !kind.isEmpty { q["kind"] = kind }
        if !search.isEmpty { q["q"] = search }
        if nearMe, let p = app.location.current {
            q["lat"] = Fmt.coord(p.lat); q["lon"] = Fmt.coord(p.lon); q["km"] = "100"
        }
        do {
            page = try await app.api.mstations(query: q)
            summary = try? await app.api.mstationSummary()
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct MStationDetailView: View {
    let stationId: String
    let title: String
    @EnvironmentObject var app: AppModel
    @State private var d: MStationDetail?
    @State private var error: String?
    @State private var loading = false

    var body: some View {
        List {
            if d == nil { LoadStatus(loading: loading, error: error) { Task { await load() } } }
            if let d = d {
                let s = d.station
                Section("Trạm") {
                    KV(k: "Loại", v: s.kindText ?? Labels.of(Labels.mstationKind, s.kind))
                    if let o = s.operator { KV(k: "Đơn vị vận hành", v: o) }
                    if let w = s.waterBody { KV(k: "Vùng nước", v: w) }
                    if let p = s.province { KV(k: "Tỉnh / thành", v: p) }
                    KV(k: "Nguồn dữ liệu", v: s.source)
                    if let also = s.alsoIn, !also.isEmpty { KV(k: "Cũng có ở", v: also.joined(separator: ", ")) }
                    KV(k: "Toạ độ", v: s.locQuality == "xap_xi" ? "xấp xỉ (theo địa danh)" : "theo nguồn")
                    KV(k: "Lần cuối có số liệu", v: Fmt.day(s.lastSeen, time: true))
                    if let u = s.url, let url = URL(string: u) { Link("Mở trang nguồn", destination: url) }
                    Button("Mở trên bản đồ") { app.showOnMap(GeoPoint(lat: s.lat, lon: s.lon, name: s.name)) }
                }
                if let q = s.quality {
                    Section("Phân loại chất lượng nước") {
                        HStack {
                            LevelBadge(level: q.level, label: q.label)
                            if let c = q.cls { Badge(text: "QCVN mức " + c, color: Theme.level(q.level)) }
                            if !q.fresh { Badge(text: "số đo cũ", color: .gray) }
                        }
                        if let m = q.method { KV(k: "Cách tính", v: m) }
                        KV(k: "Lượt đo", v: Fmt.day(q.at) + (q.ageDays.map { " · " + String($0) + " ngày trước" } ?? ""))
                        ForEach(q.exceed ?? [], id: \.self) { e in Bullet(text: e, color: Theme.mid) }
                        Text("Mức A, B → Thấp · C → Trung bình · D hoặc vượt Bảng 1 (Amoni, Nitrit, E.coli, kim loại) → Cao. Trạm dùng để tô đoạn sông gần nhất trên bản đồ ô nhiễm.")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                }
                Section("Số liệu mới nhất do nguồn công bố") {
                    if (s.latest ?? [:]).isEmpty { Text("Nguồn chưa công bố số liệu cho trạm này (chỉ có vị trí).").foregroundStyle(.secondary) }
                    ForEach((s.latest ?? [:]).keys.sorted(), id: \.self) { k in
                        if let v = s.latest?[k] {
                            KV(k: k.uppercased() + " · " + Labels.of(Labels.valueKind, v.kind), v: Fmt.num(v.value) + " " + (v.unit ?? "") + " · " + Fmt.day(v.at, time: true))
                        }
                    }
                }
                Section("Diễn biến theo giai đoạn") {
                    if let pol = d.seriesPolicy {
                        Text(verbatim: "Nguồn không cho lưu chuỗi: " + pol + " – chỉ có giá trị mới nhất.").font(.caption).foregroundStyle(.secondary)
                    } else if d.params.isEmpty {
                        Text("Con Nước chưa lưu lượt đo nào của trạm này (job đồng bộ lưu mỗi giờ khi nguồn có số liệu).").font(.caption).foregroundStyle(.secondary)
                    } else {
                        NavigationLink { StationHistoryView(stationId: s.id, title: s.name) } label: {
                            Label("Biểu đồ diễn biến ô nhiễm", systemImage: "chart.xyaxis.line")
                        }
                        ForEach(d.params) { pc in
                            NavigationLink { StationHistoryView(stationId: s.id, title: s.name, initialParam: pc.code) } label: {
                                HStack { Text(pc.name); Spacer(); Text("\(pc.n) lượt đã lưu").foregroundStyle(.secondary) }
                            }
                        }
                    }
                }
                if !d.measurements.isEmpty {
                    Section("Số liệu đã lưu") {
                        ForEach(d.measurements) { m in MeasurementRow(m: m) }
                    }
                }
                if let n = d.note { Section { Text(n).font(.footnote).foregroundStyle(.secondary) } }
            }
        }
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { if d == nil { await load() } }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do { d = try await app.api.mstation(stationId); error = nil } catch { self.error = error.localizedDescription }
    }
}

/// thẻ "Trạm quan trắc gần nhất" trong thẻ điểm
struct NearStationsCard: View {
    let stations: [MStation]
    var body: some View {
        Card("Trạm quan trắc công khai gần nhất (≤ 30 km)") {
            if stations.isEmpty {
                Text("Không có trạm trong 30 km – đo tại chỗ nếu cần số liệu.").font(.subheadline).foregroundStyle(.secondary)
            }
            ForEach(stations) { s in
                NavigationLink { MStationDetailView(stationId: s.id, title: s.name) } label: { MStationRow(s: s) }
            }
            Text("Trạm xa hoặc số liệu cũ không đại diện cho điểm của bạn – không nội suy.").font(.caption2).foregroundStyle(.tertiary)
        }
    }
}

struct QualityLine: View {
    let q: StationQuality
    var body: some View {
        HStack(spacing: 6) {
            Circle().fill(Theme.level(q.level)).frame(width: 8, height: 8)
            Text(verbatim: q.label + (q.cls.map { " · QCVN " + $0 } ?? "") + (q.fresh ? "" : " · số đo cũ")).font(.caption2).foregroundStyle(.secondary)
        }
    }
}

/// Diễn biến 1 trạm theo giai đoạn: chuỗi số đo Con Nước tự lưu (trung bình + khoảng min–max mỗi khung, ngưỡng QCVN),
/// mức ô nhiễm từng lượt đo theo QCVN 08:2023 (đếm Thấp / Trung bình / Cao mỗi khung) và xu hướng.
struct StationHistoryView: View {
    let stationId: String
    let title: String
    var initialParam: String? = nil
    @EnvironmentObject var app: AppModel
    @State private var h: MStationHistory?
    @State private var error: String?
    @State private var loading = false
    @State private var range = ""
    @State private var param = ""

    static let ranges: [(String, String)] = [("7d", "7 ngày"), ("30d", "30 ngày"), ("1y", "1 năm"), ("5y", "5 năm"), ("all", "Tất cả")]
    static let bucketText: [String: String] = ["hour": "giờ", "day": "ngày", "week": "tuần", "month": "tháng", "quarter": "quý", "year": "năm"]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Picker("Khoảng thời gian", selection: $range) {
                    ForEach(Self.ranges, id: \.0) { r in Text(r.1).tag(r.0) }
                }
                .pickerStyle(.segmented)
                LoadStatus(loading: loading && h == nil, error: h == nil ? error : nil) { Task { await load() } }
                if let h = h { content(h) }
            }
            .padding()
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: range) { _, v in if v != h?.range { Task { await load() } } }
        .onChange(of: param) { _, v in if !v.isEmpty && v != h?.param { Task { await load() } } }
        .refreshable { await load() }
        .task { if h == nil { await load() } }
    }

    @ViewBuilder func content(_ h: MStationHistory) -> some View {
        if h.params.count > 1 {
            Picker("Thông số", selection: $param) {
                ForEach(h.params) { p in Text(verbatim: p.name + " (" + String(p.n) + ")").tag(p.code) }
            }
            .pickerStyle(.menu)
        }
        let unit = h.unit ?? ""
        Card((h.name ?? "Thông số") + (unit.isEmpty || unit == "-" ? "" : " (" + unit + ")")) {
            if h.param == "wqi" {
                // như cổng quan trắc TP.HCM: cột WQI mỗi khung, tô theo thang WQI Việt Nam
                WQIBarChart(series: h.series).frame(height: 240)
                WQILegend()
            } else {
                HistoryChart(series: h.series, thresholds: h.thresholds).frame(height: 240)
                Text(verbatim: "Đường: trung bình mỗi " + (Self.bucketText[h.bucket] ?? h.bucket) + " · vùng mờ: nhỏ nhất – lớn nhất").font(.caption2).foregroundStyle(.secondary)
            }
            if let t = h.trend {
                Bullet(text: t.text, color: t.assessment == "xau_di" ? Theme.high : (t.assessment == "tot_len" ? Theme.low : Color.secondary))
            }
        }
        if !h.levels.isEmpty {
            Card("Mức ô nhiễm theo giai đoạn (QCVN 08:2023)") {
                LevelHistoryChart(levels: h.levels).frame(height: 180)
                if let lt = h.levelTrend { Bullet(text: lt.text, color: lt.highShareTo > lt.highShareFrom + 0.1 ? Theme.high : Theme.low) }
                Text("Mỗi cột = số lượt đo trong khung, tô theo mức của từng lượt: A, B → Thấp · C → Trung bình · D / vượt Bảng 1 → Cao (cách tính như bản đồ).")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
        Card("Tóm tắt") {
            KV(k: "Lượt đo trong khoảng", v: String(h.total) + (h.rounds > 0 ? " (" + String(h.rounds) + " lượt phân loại được)" : ""))
            KV(k: "Từ – đến", v: Fmt.day(h.firstAt) + " – " + Fmt.day(h.lastAt))
            KV(k: "Con Nước lưu từ", v: Fmt.day(h.storedSince))
            if let th = h.thresholds {
                ThresholdRow(name: "Mức A", r: th.A, op: th.op)
                ThresholdRow(name: "Mức B", r: th.B, op: th.op)
                ThresholdRow(name: "Mức C", r: th.C, op: th.op)
                if let hl = th.health { KV(k: "Bảng 1 (sức khoẻ)", v: "≤ " + Fmt.num(hl)) }
            }
        }
        if let n = h.note { Text(n).font(.footnote).foregroundStyle(.secondary) }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do {
            let p = param.isEmpty ? initialParam : param
            let r = try await app.api.mstationHistory(stationId, range: range.isEmpty ? nil : range, param: p)
            h = r
            range = r.range
            param = r.param ?? ""
            error = nil
        } catch { self.error = error.localizedDescription }
    }
}

struct HistoryChartPoint: Identifiable {
    let id: Int
    let date: Date
    let avg: Double
    let min: Double
    let max: Double
}

struct HistoryChart: View {
    let series: [HistBucket]
    let thresholds: Thresholds?

    var points: [HistoryChartPoint] {
        var out: [HistoryChartPoint] = []
        for (i, b) in series.enumerated() {
            if let d = Fmt.date(b.t) { out.append(HistoryChartPoint(id: i, date: d, avg: b.avg, min: b.min, max: b.max)) }
        }
        return out
    }

    var lines: [ThresholdLine] {
        guard let t = thresholds else { return [] }
        var out: [ThresholdLine] = []
        if let v = t.B?.hi ?? t.B?.lo { out.append(ThresholdLine(name: "B", value: v, color: Theme.mid)) }
        if let v = t.C?.hi ?? t.C?.lo { out.append(ThresholdLine(name: "C", value: v, color: Theme.high)) }
        if let v = t.health { out.append(ThresholdLine(name: "Bảng 1", value: v, color: Color.purple)) }
        return out
    }

    var body: some View {
        if points.isEmpty {
            Text("Chưa có số liệu trong khoảng này.").font(.subheadline).foregroundStyle(.secondary)
        } else {
            Chart {
                ForEach(points) { p in
                    AreaMark(x: .value("Thời điểm", p.date), yStart: .value("Nhỏ nhất", p.min), yEnd: .value("Lớn nhất", p.max))
                        .foregroundStyle(Theme.accent.opacity(0.18))
                    LineMark(x: .value("Thời điểm", p.date), y: .value("Trung bình", p.avg))
                        .foregroundStyle(Theme.accent)
                    if points.count <= 40 {
                        PointMark(x: .value("Thời điểm", p.date), y: .value("Trung bình", p.avg))
                            .foregroundStyle(Theme.accent)
                            .symbolSize(18)
                    }
                }
                ForEach(lines) { l in
                    RuleMark(y: .value("Ngưỡng", l.value))
                        .foregroundStyle(l.color.opacity(0.7))
                        .lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 3]))
                        .annotation(position: .top, alignment: .leading) { Text(l.name).font(.caption2).foregroundStyle(l.color) }
                }
            }
        }
    }
}

struct LevelBarPoint: Identifiable {
    let id: String
    let date: Date
    let level: String
    let count: Int
}

struct LevelHistoryChart: View {
    let levels: [LevelBucket]

    var bars: [LevelBarPoint] {
        var out: [LevelBarPoint] = []
        for b in levels {
            guard let d = Fmt.date(b.t) else { continue }
            if b.low > 0 { out.append(LevelBarPoint(id: b.t + "0", date: d, level: "Thấp", count: b.low)) }
            if b.mid > 0 { out.append(LevelBarPoint(id: b.t + "1", date: d, level: "Trung bình", count: b.mid)) }
            if b.high > 0 { out.append(LevelBarPoint(id: b.t + "2", date: d, level: "Cao", count: b.high)) }
        }
        return out
    }

    var body: some View {
        Chart {
            ForEach(bars) { b in
                BarMark(x: .value("Giai đoạn", b.date), y: .value("Lượt đo", b.count))
                    .foregroundStyle(by: .value("Mức", b.level))
            }
        }
        .chartForegroundStyleScale(["Thấp": Theme.low, "Trung bình": Theme.mid, "Cao": Theme.high])
    }
}

/// thang WQI Việt Nam (QĐ 1460/QĐ-TCMT) – màu như cổng quan trắc
enum WQIScale {
    static let bands: [(Double, String, Color)] = [
        (91, "Rất tốt", Color(red: 0.0, green: 0.47, blue: 0.95)),
        (76, "Tốt", Color(red: 0.18, green: 0.80, blue: 0.44)),
        (51, "Trung bình", Color(red: 0.95, green: 0.77, blue: 0.06)),
        (26, "Xấu", Color(red: 0.93, green: 0.45, blue: 0.0)),
        (10, "Kém", Color(red: 0.85, green: 0.15, blue: 0.10)),
        (0, "Ô nhiễm nặng", Color(red: 0.45, green: 0.05, blue: 0.10))]
    static func band(_ v: Double) -> (String, Color) {
        for b in bands where v >= b.0 { return (b.1, b.2) }
        return (bands[bands.count - 1].1, bands[bands.count - 1].2)
    }
}

struct WQIBar: Identifiable {
    let id: Int
    let date: Date
    let value: Double
    let color: Color
}

struct WQIBarChart: View {
    let series: [HistBucket]

    var bars: [WQIBar] {
        var out: [WQIBar] = []
        for (i, b) in series.enumerated() {
            if let d = Fmt.date(b.t) { out.append(WQIBar(id: i, date: d, value: b.avg, color: WQIScale.band(b.avg).1)) }
        }
        return out
    }

    var body: some View {
        if bars.isEmpty {
            Text("Chưa có số liệu trong khoảng này.").font(.subheadline).foregroundStyle(.secondary)
        } else {
            Chart {
                ForEach(bars) { b in
                    BarMark(x: .value("Tháng", b.date), y: .value("WQI", b.value))
                        .foregroundStyle(b.color)
                }
            }
        }
    }
}

struct WQILegend: View {
    var body: some View {
        HStack(spacing: 6) {
            ForEach(Array(WQIScale.bands.enumerated()), id: \.offset) { _, b in
                HStack(spacing: 3) {
                    Circle().fill(b.2).frame(width: 8, height: 8)
                    Text(b.1).font(.caption2).foregroundStyle(.secondary)
                }
            }
        }
    }
}
