// Tab "Hôm nay": tóm tắt điều cần chú ý – cảnh báo chưa đọc, điểm theo dõi, sự kiện mới (toàn quốc + quanh tôi),
// hồ sơ đang mở, việc chờ duyệt (khi có khoá người duyệt), độ mới của dữ liệu, thống kê đỏ hoá toàn quốc (minh bạch).
import SwiftUI

struct OverviewView: View {
    @EnvironmentObject var app: AppModel
    @State private var data: Overview?
    @State private var loading = false
    @State private var error: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                LoadStatus(loading: loading && data == nil, error: data == nil ? error : nil) { Task { await load() } }
                if let d = data {
                    alertsCard(d)
                    watchesCard(d)
                    eventsCard(d)
                    if let near = d.near, !near.isEmpty { nearCard(near) }
                    casesCard(d)
                    if let r = d.review { reviewCard(r) }
                    if let n = d.national { nationalCard(n) }
                    freshnessCard(d)
                    Note(text: "Hồ Sơ Con Nước tổng hợp tin báo, mô hình và số đo công khai để giúp bạn quyết định nơi cần xác minh. Không phải kết quả quan trắc, không kết luận ai chịu trách nhiệm.")
                }
            }
            .padding()
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Hôm nay")
        .refreshable { await load() }
        .task { if data == nil { await load() } }
        .onChange(of: app.location.current) { _, _ in Task { await load() } }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do {
            let p = app.location.current
            let d = try await app.api.overview(lat: p?.lat, lon: p?.lon)
            data = d
            error = nil
            app.unreadAlerts = d.alerts.unread
        } catch {
            self.error = error.localizedDescription
        }
    }

    @ViewBuilder func alertsCard(_ d: Overview) -> some View {
        if d.alerts.unread > 0 || !d.alerts.recent.isEmpty {
            Card("Cảnh báo") {
                NavigationLink { AlertsView() } label: {
                    HStack {
                        Image(systemName: d.alerts.unread > 0 ? "bell.badge.fill" : "bell")
                            .foregroundStyle(d.alerts.unread > 0 ? Theme.high : Color.secondary)
                        Text(d.alerts.unread > 0 ? "\(d.alerts.unread) cảnh báo chưa đọc" : "Không có cảnh báo mới")
                        Spacer()
                        Image(systemName: "chevron.right").foregroundStyle(.tertiary)
                    }
                }
                ForEach(d.alerts.recent) { a in
                    Bullet(text: a.title, color: a.level >= 2 ? Theme.high : Theme.mid)
                }
            }
        }
    }

    @ViewBuilder func watchesCard(_ d: Overview) -> some View {
        Card("Điểm tôi theo dõi") {
            if d.watches.isEmpty {
                Text("Chưa có điểm nào. Thêm điểm lấy nước, ao nuôi hay nhà máy để nhận bản tin và cảnh báo.")
                    .font(.subheadline).foregroundStyle(.secondary)
                NavigationLink("Thêm điểm theo dõi") { WatchesView() }
            } else {
                ForEach(d.watches) { w in
                    NavigationLink { WatchDetailView(watchId: w.id, title: w.label) } label: {
                        HStack {
                            Image(systemName: w.attention ? "exclamationmark.circle.fill" : "checkmark.circle")
                                .foregroundStyle(w.attention ? Theme.high : Theme.low)
                            VStack(alignment: .leading) {
                                Text(w.label).font(.subheadline.weight(.medium))
                                Text(w.summary).font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                        }
                    }
                }
            }
        }
    }

    func eventsCard(_ d: Overview) -> some View {
        Card("Sự kiện") {
            HStack(spacing: 12) {
                StatBox(value: "\(d.events.d7)", label: "7 ngày")
                StatBox(value: "\(d.events.d30)", label: "30 ngày")
                StatBox(value: "\(d.events.seriousD30 ?? 0)", label: "nghiêm trọng")
                StatBox(value: "\(Int(d.events.locatedPct ?? 0))%", label: "có vị trí")
            }
            ForEach(d.events.recent.prefix(5)) { e in
                NavigationLink { EventDetailView(eventId: e.id) } label: { EventRow(e: e) }
            }
            Button("Xem tất cả sự kiện") { app.tab = .events }.font(.subheadline)
        }
    }

    func nearCard(_ near: [EventItem]) -> some View {
        Card("Quanh tôi (≤ 20 km)") {
            ForEach(near) { e in
                NavigationLink { EventDetailView(eventId: e.id) } label: { EventRow(e: e) }
            }
        }
    }

    func casesCard(_ d: Overview) -> some View {
        Card("Hồ sơ của tôi") {
            if d.cases.total == 0 {
                Text("Chưa có hồ sơ. Mở một sự kiện → \"Tạo hồ sơ\" để có dòng thời gian, nguồn phía trên, đối tượng phía dưới và việc cần xác minh.")
                    .font(.subheadline).foregroundStyle(.secondary)
            } else {
                Text("\(d.cases.open) đang mở / \(d.cases.total) hồ sơ").font(.subheadline)
                ForEach(d.cases.recent) { c in
                    NavigationLink { CaseDetailView(caseId: c.id) } label: {
                        HStack {
                            Badge(text: Labels.of(Labels.caseState, c.state), color: Theme.caseState(c.state))
                            Text(c.title).font(.subheadline).lineLimit(2)
                            Spacer()
                        }
                    }
                }
            }
        }
    }

    func reviewCard(_ r: ReviewCounts) -> some View {
        Card("Chờ duyệt") {
            NavigationLink { ReviewView() } label: {
                HStack {
                    Image(systemName: "checkmark.seal")
                    Text("\(r.locations) vị trí tin · \(r.measurements) số đo")
                    Spacer()
                }
            }
        }
    }

    func nationalCard(_ n: NationalStats) -> some View {
        Card("Bản đồ toàn quốc (đánh giá v2)") {
            KV(k: "Đoạn \"Cao\" theo mô hình", v: "\(n.high ?? 0)")
            KV(k: "…chỉ do khu dân cư", v: "\(n.highResOnly ?? 0) (\(Fmt.num(n.highResOnlyPct ?? 0, digits: 1))%)")
            Text("Các đoạn \"Cao\" chỉ do khu dân cư được hiển thị là \"Trung bình – cần xác minh\" vì chưa có tin báo hay số đo.")
                .font(.caption).foregroundStyle(.secondary)
            NavigationLink("Thẻ mô hình & giới hạn") { TransparencyView() }.font(.subheadline)
        }
    }

    func freshnessCard(_ d: Overview) -> some View {
        Card("Độ mới dữ liệu") {
            KV(k: "Tin mới nhất", v: Fmt.day(d.freshness?.eventsLast))
            KV(k: "Bản tin mặn KTTV", v: Fmt.day(d.freshness?.salinityIssued))
            KV(k: "Bản đồ tính sẵn", v: Fmt.ago(d.freshness?.mapUpdated))
        }
    }
}

struct StatBox: View {
    let value: String
    let label: String
    var body: some View {
        VStack(spacing: 2) {
            Text(value).font(.title3.weight(.semibold))
            Text(label).font(.caption2).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
    }
}

struct EventRow: View {
    let e: EventItem
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(e.title).font(.subheadline.weight(.medium)).lineLimit(2).foregroundStyle(.primary)
            HStack(spacing: 6) {
                Text(Fmt.day(e.date)).font(.caption).foregroundStyle(.secondary)
                if !e.kindsText.isEmpty { Badge(text: e.kindsText, color: e.serious ? Theme.high : Theme.mid) }
                Badge(text: Labels.of(Labels.locStatus, e.locStatus), color: e.located ? Theme.low : Theme.unknown)
                if let k = e.km { Text(Fmt.km(k)).font(.caption).foregroundStyle(.secondary) }
            }
        }
        .padding(.vertical, 2)
    }
}
