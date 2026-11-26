// Thẻ điểm: "điểm này có gì cần chú ý hôm nay?" – đánh giá v2 tách 4 chiều, sự kiện quanh, số đo gần nhất (khoảng cách + tuổi),
// mặn trạm gần nhất (không nội suy), công trình / đối tượng gần, điều chưa biết, việc nên kiểm tra. Dùng ở Bản đồ và Theo dõi.
import SwiftUI

struct PointBriefView: View {
    let point: GeoPoint
    /// phần đầu tuỳ chọn (vd. mức của đoạn sông khi bấm giữ trên bản đồ)
    var header: AnyView?
    @EnvironmentObject var app: AppModel
    @State private var b: PointBrief?
    @State private var error: String?
    @State private var loading = false
    @State private var water: String
    @State private var addWatch = false

    init(point: GeoPoint, initialWater: String = "song", header: AnyView? = nil) {
        self.point = point
        self.header = header
        _water = State(initialValue: initialWater)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let h = header { Card { h } }
                Picker("Loại nước", selection: $water) {
                    Text("Sông, kênh, rạch").tag("song")
                    Text("Hồ, ao, đầm").tag("ho")
                }
                .pickerStyle(.segmented)
                .onChange(of: water) { _, _ in Task { await load() } }
                LoadStatus(loading: loading && b == nil, error: b == nil ? error : nil) { Task { await load() } }
                if let b = b { BriefContent(b: b) }
                Button { addWatch = true } label: { Label("Theo dõi điểm này", systemImage: "star") }
                    .buttonStyle(.bordered)
            }
            .padding()
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle(point.name.isEmpty ? "Thẻ điểm" : point.name)
        .navigationBarTitleDisplayMode(.inline)
        .task { if b == nil { await load() } }
        .sheet(isPresented: $addWatch) { NavigationStack { WatchFormView(initial: point) { _ in } } }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do {
            b = try await app.api.brief(lat: point.lat, lon: point.lon, name: point.name, water: water)
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct BriefContent: View {
    let b: PointBrief

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Card {
                HStack {
                    Image(systemName: b.attention.isEmpty ? "checkmark.circle" : "exclamationmark.circle.fill")
                        .foregroundStyle(b.attention.isEmpty ? Theme.low : Theme.high)
                    Text(b.summary).font(.headline)
                }
                ForEach(b.attention, id: \.self) { a in Bullet(text: a, color: Theme.high) }
                if let n = b.note { Text(n).font(.caption).foregroundStyle(.secondary) }
            }
            if let a = b.assessment { AssessmentCard(a: a) }
            if let s = b.salinity { SalinityCard(s: s) }
            if let st = b.stations { NearStationsCard(stations: st) }
            if !b.events.isEmpty {
                Card("Sự kiện quanh đây (≤ 10 km)") {
                    ForEach(b.events, id: \.self) { e in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(e.title).font(.subheadline).lineLimit(2)
                            Text(verbatim: Fmt.day(e.date) + " · " + (e.kinds ?? []).joined(separator: ", ") + (e.km.map { " · " + Fmt.km($0) } ?? " · chưa định vị"))
                                .font(.caption).foregroundStyle(.secondary)
                        }
                    }
                }
            }
            Card("Số đo gần nhất (đã duyệt, ≤ 5 km)") {
                if b.measurements.isEmpty {
                    Text("Không có số đo – mọi mức ô nhiễm ở đây là suy luận.").font(.subheadline).foregroundStyle(.secondary)
                }
                ForEach(b.measurements, id: \.self) { m in
                    KV(k: m.param.uppercased() + " · " + Fmt.km(m.km) + " · " + Fmt.num(m.ageDays ?? 0, digits: 0) + " ngày trước",
                       v: Fmt.num(m.value) + " " + (m.unit ?? ""))
                }
            }
            if !b.features.isEmpty {
                Card("Công trình & đối tượng gần (≤ 3 km)") {
                    ForEach(b.features, id: \.self) { f in
                        KV(k: Labels.of(Labels.featureKind, f.kind) + (f.name.map { " – " + $0 } ?? ""), v: Fmt.km(f.km))
                    }
                }
            }
            Card("Nên kiểm tra") {
                ForEach(b.checks, id: \.self) { c in Bullet(text: c, symbol: "checkmark.circle", color: Theme.accent) }
            }
            Card("Điều chưa biết") {
                ForEach(b.unknowns, id: \.self) { u in Bullet(text: u, symbol: "questionmark.circle", color: .secondary) }
            }
            if let id = b.assessmentId {
                Text(verbatim: "Mã đánh giá " + id + " – dùng chung cho bản đồ, thẻ điểm và hồ sơ.").font(.caption2.monospaced()).foregroundStyle(.tertiary)
            }
        }
    }
}

struct AssessmentCard: View {
    let a: Assessment

    var body: some View {
        Card("Đánh giá v2") {
            HStack {
                LevelBadge(level: a.level, label: a.label, needsEvidence: a.needsEvidence ?? false)
                EvidenceBadge(state: a.state)
            }
            if let d = a.dims {
                DimRow(title: "Áp lực nguồn thải (mô hình)", d: d.pressure)
                DimRow(title: "Sự kiện báo chí", d: d.events)
                DimRow(title: "Quan sát hiện trường", d: d.observed)
                DimRow(title: "Số đo đã duyệt", d: d.measured)
            }
            ForEach(a.notes ?? [], id: \.self) { n in Bullet(text: n, color: Theme.mid) }
            if let c = a.caveat { Text(c).font(.caption).foregroundStyle(.secondary) }
        }
    }
}

struct DimRow: View {
    let title: String
    let d: Dimension?

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack {
                Text(title).font(.subheadline)
                Spacer()
                if let d = d, d.state != "unknown" {
                    LevelBadge(level: d.level)
                } else {
                    Badge(text: "Không đủ dữ liệu", color: .gray)
                }
            }
            if let d = d {
                ForEach(d.why ?? [], id: \.self) { w in Text(w).font(.caption).foregroundStyle(.secondary) }
            }
        }
        .padding(.vertical, 2)
    }
}

struct SalinityCard: View {
    let s: SalinityBrief

    var body: some View {
        Card("Độ mặn – trạm gần nhất") {
            if !s.available {
                Text(s.why ?? "Không đủ dữ liệu.").font(.subheadline)
                if let c = s.check { Text(c).font(.caption).foregroundStyle(.secondary) }
            } else {
                if let l = s.latest {
                    HStack {
                        Text(verbatim: Fmt.num(l.value) + " g/L").font(.title3.weight(.semibold))
                        if let lb = s.label { Badge(text: lb, color: Theme.level(s.level)) }
                    }
                    KV(k: "Trạm", v: (s.station ?? "—") + " · cách " + Fmt.km(s.km))
                    KV(k: "Số liệu", v: Fmt.day(l.at) + " (" + Fmt.num(s.ageDays ?? 0, digits: 0) + " ngày trước)")
                }
                if let t = s.trend { KV(k: "Xu hướng \(t.days) ngày", v: t.text + " (" + Fmt.num(t.delta) + " g/L)") }
                if let c = s.coverage { KV(k: "Số bản tin 30 ngày", v: "\(c.pointsMonth)") }
                ForEach(s.warnings ?? [], id: \.self) { w in Bullet(text: w, color: Theme.mid) }
                if let c = s.check { Text(c).font(.subheadline) }
                Text(s.note ?? "Không nội suy về điểm của bạn.").font(.caption).foregroundStyle(.secondary)
            }
        }
    }
}
