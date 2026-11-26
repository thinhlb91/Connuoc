// Theo dõi theo điểm (1–5 điểm: điểm lấy nước, ao nuôi, nhà máy…) + cảnh báo (ngưỡng kéo dài, thiếu dữ liệu, sự kiện mới, mặn).
// Không kết luận "nước tại điểm bị ô nhiễm" – chỉ nêu điều cần chú ý và nên kiểm tra gì.
import SwiftUI

struct WatchesView: View {
    @EnvironmentObject var app: AppModel
    @State private var watches: [WatchItem] = []
    @State private var error: String?
    @State private var loading = false
    @State private var showAdd = false

    var body: some View {
        List {
            if watches.isEmpty { LoadStatus(loading: loading, error: error) { Task { await load() } } }
            Section {
                ForEach(watches) { w in
                    NavigationLink { WatchDetailView(watchId: w.id, title: w.label) } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(w.label).font(.body.weight(.medium))
                            Text(verbatim: Labels.of(Labels.watchKind, w.kind) + " · bán kính " + Fmt.num(w.radiusKm ?? 10) + " km").font(.caption).foregroundStyle(.secondary)
                        }
                    }
                }
                .onDelete { idx in Task { await remove(idx) } }
                if watches.isEmpty && !loading && error == nil {
                    Text("Chưa có điểm theo dõi.").foregroundStyle(.secondary)
                }
            } footer: {
                Text("Tối đa 5 điểm. Bản tin gồm: sự kiện mới quanh / thượng lưu, số đo mới, mặn trạm gần nhất (kèm khoảng cách và tuổi dữ liệu).")
            }
        }
        .navigationTitle("Theo dõi theo điểm")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { showAdd = true } label: { Image(systemName: "plus") }.disabled(watches.count >= 5)
            }
        }
        .sheet(isPresented: $showAdd) { NavigationStack { WatchFormView(initial: app.location.current) { _ in Task { await load() } } } }
        .refreshable { await load() }
        .task { await load() }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do { watches = try await app.api.watches().watches; error = nil } catch { self.error = error.localizedDescription }
    }

    func remove(_ idx: IndexSet) async {
        for i in idx {
            let w = watches[i]
            _ = try? await app.api.deleteWatch(w.id)
        }
        await load()
    }
}

struct WatchFormView: View {
    let initial: GeoPoint?
    var onDone: (WatchItem) -> Void
    @EnvironmentObject var app: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var label = ""
    @State private var kind = "water_intake"
    @State private var lat = ""
    @State private var lon = ""
    @State private var radius: Double = 10
    @State private var notify = ""
    @State private var saving = false
    @State private var error: String?

    var body: some View {
        Form {
            Section("Điểm") {
                TextField("Tên (vd. Điểm lấy nước HTX An Phú)", text: $label)
                Picker("Loại", selection: $kind) {
                    ForEach(Labels.watchKind.keys.sorted(), id: \.self) { k in Text(Labels.watchKind[k] ?? k).tag(k) }
                }
                TextField("Vĩ độ", text: $lat).keyboardType(.decimalPad)
                TextField("Kinh độ", text: $lon).keyboardType(.decimalPad)
                if let p = app.location.current {
                    Button("Dùng vị trí hiện tại") { lat = Fmt.coord(p.lat); lon = Fmt.coord(p.lon) }
                }
                VStack(alignment: .leading) {
                    Text("Bán kính theo dõi: \(Int(radius)) km")
                    Slider(value: $radius, in: 1...30, step: 1)
                }
            }
            Section {
                TextField("https://ntfy.sh/chu-de-rieng (tuỳ chọn)", text: $notify).keyboardType(.URL).textInputAutocapitalization(.never)
            } header: {
                Text("Nhận bản tin qua")
            } footer: {
                Text("Để trống: xem bản tin trong app. Có đường dẫn ntfy / webhook https: máy chủ gửi khi có điều cần chú ý.")
            }
            if let e = error { Section { Text(e).foregroundStyle(Theme.high) } }
        }
        .navigationTitle("Thêm điểm theo dõi")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                Button(saving ? "Đang lưu…" : "Lưu") { Task { await save() } }.disabled(saving || label.isEmpty || lat.isEmpty || lon.isEmpty)
            }
        }
        .onAppear {
            if let p = initial, lat.isEmpty {
                lat = Fmt.coord(p.lat); lon = Fmt.coord(p.lon)
                if label.isEmpty && !p.name.isEmpty && p.name != "Vị trí của tôi" { label = p.name }
            }
        }
    }

    func save() async {
        saving = true
        defer { saving = false }
        var b: [String: Any] = ["label": label, "kind": kind, "radius_km": radius,
                                "lat": Double(lat.replacingOccurrences(of: ",", with: ".")) ?? 0,
                                "lon": Double(lon.replacingOccurrences(of: ",", with: ".")) ?? 0]
        if !notify.isEmpty { b["notify_url"] = notify }
        do {
            let w = try await app.api.addWatch(b)
            onDone(w)
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct WatchDetailView: View {
    let watchId: Int
    let title: String
    @EnvironmentObject var app: AppModel
    @State private var wb: WatchBrief?
    @State private var rules: [AlertRule] = []
    @State private var error: String?
    @State private var loading = false
    @State private var addRule = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                LoadStatus(loading: loading && wb == nil, error: wb == nil ? error : nil) { Task { await load() } }
                if let wb = wb {
                    Card("Bản tin từ " + Fmt.day(wb.digest.since)) {
                        Text(wb.digest.summary).font(.headline)
                        ForEach(wb.digest.items, id: \.self) { i in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(verbatim: (i.pri >= 2 ? "⚠️ " : "• ") + i.t).font(.subheadline)
                                if let w = i.where, !w.isEmpty { Text(w).font(.caption).foregroundStyle(.secondary) }
                                if let c = i.check { Text(verbatim: "→ " + c).font(.caption).foregroundStyle(Theme.accent) }
                            }
                        }
                        if let n = wb.digest.note { Text(n).font(.caption).foregroundStyle(.secondary) }
                    }
                    Card("Cảnh báo của điểm này") {
                        ForEach(rules) { r in RuleRow(rule: r) { on in Task { await toggle(r, on) } } }
                        if rules.isEmpty { Text("Chưa có luật cảnh báo.").font(.subheadline).foregroundStyle(.secondary) }
                        Button { addRule = true } label: { Label("Thêm cảnh báo", systemImage: "bell.badge") }
                    }
                    BriefContent(b: wb.brief)
                    Button("Mở trên bản đồ") { app.showOnMap(GeoPoint(lat: wb.watch.lat, lon: wb.watch.lon, name: wb.watch.label)) }
                }
            }
            .padding()
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { if wb == nil { await load() } }
        .sheet(isPresented: $addRule) { NavigationStack { RuleFormView(watchId: watchId, stationId: nil) { Task { await load() } } } }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do {
            wb = try await app.api.watchBrief(watchId)
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
        if let a = try? await app.api.alerts(run: false) { rules = a.rules.filter { $0.watchId == watchId } }
    }

    func toggle(_ r: AlertRule, _ on: Bool) async {
        _ = try? await app.api.setRule(r.id, active: on)
        await load()
    }
}

struct RuleRow: View {
    let rule: AlertRule
    var onToggle: (Bool) -> Void

    var body: some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(rule.name).font(.subheadline.weight(.medium))
                Text(ruleText).font(.caption).foregroundStyle(.secondary)
            }
            Spacer()
            Toggle("", isOn: Binding(get: { rule.active }, set: { onToggle($0) })).labelsHidden()
        }
    }

    var ruleText: String {
        var t = rule.kindText ?? Labels.of(Labels.ruleKind, rule.kind)
        if rule.kind == "nguong", let p = rule.param, let v = rule.value {
            t += ": " + p.uppercased() + (rule.op == "lt" ? " < " : " > ") + Fmt.num(v) + " · ≥ \(rule.minCount ?? 2) lần"
            if let w = rule.windowMin, w > 0 { t += " trong ≥ \(w) phút" }
        } else if rule.kind == "man", let v = rule.value {
            t += " > " + Fmt.num(v) + " g/L"
        } else if rule.kind == "su_kien" {
            t += " · " + Fmt.num(rule.radiusKm ?? 10) + " km"
        } else if rule.kind == "thieu_du_lieu" {
            t += (rule.windowMin ?? 0) > 0 ? " > \(rule.windowMin ?? 0) phút" : " > 3 × chu kỳ trạm"
        }
        if rule.lastState == true { t += " · đang vi phạm" }
        return t
    }
}

struct RuleFormView: View {
    let watchId: Int?
    let stationId: Int?
    var onDone: () -> Void
    @EnvironmentObject var app: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var kind = "nguong"
    @State private var name = ""
    @State private var param = "do"
    @State private var op = "lt"
    @State private var value = "4"
    @State private var minCount = 2
    @State private var windowMin = 30
    @State private var radius: Double = 10
    @State private var channel = "app"
    @State private var target = ""
    @State private var saving = false
    @State private var error: String?

    var kinds: [String] {
        var k: [String] = ["nguong"]
        if stationId != nil { k.append("thieu_du_lieu") }
        if watchId != nil { k.append(contentsOf: ["su_kien", "man"]) }
        return k
    }

    var body: some View {
        Form {
            Section("Loại cảnh báo") {
                Picker("Loại", selection: $kind) {
                    ForEach(kinds, id: \.self) { k in Text(Labels.of(Labels.ruleKind, k)).tag(k) }
                }
                TextField("Tên (tuỳ chọn)", text: $name)
            }
            if kind == "nguong" {
                Section {
                    Picker("Thông số", selection: $param) {
                        ForEach(Labels.params, id: \.code) { p in Text(p.name).tag(p.code) }
                    }
                    Picker("Điều kiện", selection: $op) {
                        Text("thấp hơn").tag("lt")
                        Text("cao hơn").tag("gt")
                    }
                    .pickerStyle(.segmented)
                    TextField("Ngưỡng", text: $value).keyboardType(.decimalPad)
                    Stepper("Vượt ≥ \(minCount) lần liên tiếp", value: $minCount, in: 1...20)
                    Stepper("Kéo dài ≥ \(windowMin) phút", value: $windowMin, in: 0...1440, step: 15)
                } header: {
                    Text("Ngưỡng kéo dài")
                } footer: {
                    Text("Không báo vì 1 mẫu lẻ: chỉ báo khi vượt ngưỡng liên tiếp đủ số lần và đủ thời gian. Mỗi đợt vi phạm báo 1 lần.")
                }
            }
            if kind == "thieu_du_lieu" {
                Section("Thiếu dữ liệu") {
                    Stepper(windowMin == 0 ? "Sau 3 × chu kỳ trạm" : "Không gửi > \(windowMin) phút", value: $windowMin, in: 0...10080, step: 15)
                }
            }
            if kind == "su_kien" {
                Section("Sự kiện mới") {
                    VStack(alignment: .leading) {
                        Text("Trong bán kính \(Int(radius)) km")
                        Slider(value: $radius, in: 1...50, step: 1)
                    }
                }
            }
            if kind == "man" {
                Section {
                    TextField("Ngưỡng mặn (g/L)", text: $value).keyboardType(.decimalPad)
                } header: {
                    Text("Độ mặn")
                } footer: {
                    Text("Chỉ báo khi trạm ≤ 30 km và bản tin ≤ 15 ngày – không nội suy.")
                }
            }
            Section("Nhận qua") {
                Picker("Kênh", selection: $channel) {
                    Text("Trong app").tag("app")
                    Text("ntfy").tag("ntfy")
                    Text("Webhook").tag("webhook")
                }
                .pickerStyle(.segmented)
                if channel != "app" {
                    TextField("https://…", text: $target).keyboardType(.URL).textInputAutocapitalization(.never)
                }
            }
            if let e = error { Section { Text(e).foregroundStyle(Theme.high) } }
        }
        .navigationTitle("Thêm cảnh báo")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button(saving ? "Đang lưu…" : "Lưu") { Task { await save() } }.disabled(saving) }
        }
        .onAppear { if stationId != nil && watchId == nil { kind = "nguong" } }
    }

    func save() async {
        saving = true
        defer { saving = false }
        var b: [String: Any] = ["kind": kind, "channel": channel, "min_count": minCount, "window_min": windowMin, "radius_km": radius]
        if !name.isEmpty { b["name"] = name }
        if let w = watchId { b["watch_id"] = w }
        if let s = stationId { b["station_id"] = s }
        if kind == "nguong" { b["param"] = param; b["op"] = op }
        if kind == "nguong" || kind == "man" { b["value"] = Double(value.replacingOccurrences(of: ",", with: ".")) ?? 0 }
        if channel != "app" { b["target"] = target }
        do {
            _ = try await app.api.addRule(b)
            onDone()
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct AlertsView: View {
    @EnvironmentObject var app: AppModel
    @State private var page: AlertsPage?
    @State private var error: String?
    @State private var loading = false

    var body: some View {
        List {
            if page == nil { LoadStatus(loading: loading, error: error) { Task { await load() } } }
            if let p = page {
                Section("Cảnh báo (\(p.alerts.filter { !$0.read }.count) chưa đọc)") {
                    if p.alerts.isEmpty { Text("Chưa có cảnh báo nào.").foregroundStyle(.secondary) }
                    ForEach(p.alerts) { a in
                        Button { Task { await read(a) } } label: { AlertRow(a: a) }
                    }
                }
                Section {
                    ForEach(p.rules) { r in RuleRow(rule: r) { on in Task { await toggle(r, on) } } }
                    if p.rules.isEmpty { Text("Thêm luật ở Theo dõi → một điểm, hoặc Trạm → một trạm.").font(.subheadline).foregroundStyle(.secondary) }
                } header: {
                    Text("Luật cảnh báo")
                } footer: {
                    Text("Máy chủ kiểm tra luật mỗi 30 phút và mỗi lần bạn mở màn hình này.")
                }
            }
        }
        .navigationTitle("Cảnh báo")
        .refreshable { await load() }
        .task { await load() }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do {
            let p = try await app.api.alerts()
            page = p
            error = nil
            app.unreadAlerts = p.alerts.filter { !$0.read }.count
        } catch {
            self.error = error.localizedDescription
        }
    }

    func read(_ a: AlertItem) async {
        if a.read { return }
        _ = try? await app.api.markRead(a.id)
        await load()
    }

    func toggle(_ r: AlertRule, _ on: Bool) async {
        _ = try? await app.api.setRule(r.id, active: on)
        await load()
    }
}

struct AlertRow: View {
    let a: AlertItem
    var body: some View {
        HStack(alignment: .top) {
            Image(systemName: a.level >= 2 ? "exclamationmark.triangle.fill" : "bell.fill")
                .foregroundStyle(a.level >= 2 ? Theme.high : Theme.mid)
            VStack(alignment: .leading, spacing: 3) {
                Text(a.title).font(.subheadline.weight(a.read ? .regular : .semibold)).foregroundStyle(.primary)
                Text(verbatim: Fmt.day(a.at, time: true) + " · " + Fmt.ago(a.at)).font(.caption).foregroundStyle(.secondary)
                if let d = a.detail { Text(d.text).font(.caption2).foregroundStyle(.tertiary).lineLimit(3) }
            }
        }
    }
}
