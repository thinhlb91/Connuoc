// Tab "Thêm": theo dõi, cảnh báo, số đo, trạm, duyệt (cần khoá người duyệt), minh bạch (thẻ mô hình, giấy phép, việc không làm),
// nhật ký thao tác của máy này, cài đặt (máy chủ, mã thiết bị, khoá người duyệt).
import SwiftUI

struct MoreView: View {
    @EnvironmentObject var app: AppModel

    var body: some View {
        List {
            Section("Theo dõi") {
                NavigationLink { WatchesView() } label: { Label("Theo dõi theo điểm", systemImage: "star") }
                NavigationLink { AlertsView() } label: {
                    HStack {
                        Label("Cảnh báo", systemImage: "bell")
                        Spacer()
                        if app.unreadAlerts > 0 { Badge(text: "\(app.unreadAlerts)", color: Theme.high, filled: true) }
                    }
                }
            }
            Section("Dữ liệu đo") {
                NavigationLink { MStationsView() } label: { Label("Trạm quan trắc công khai", systemImage: "antenna.radiowaves.left.and.right") }
                NavigationLink { MeasurementsView() } label: { Label("Số đo & biểu đồ", systemImage: "chart.xyaxis.line") }
                NavigationLink { StationsView() } label: { Label("Trạm của tôi", systemImage: "sensor") }
                NavigationLink { StandardsView() } label: { Label("Chuẩn QCVN 08:2023", systemImage: "list.bullet.rectangle") }
            }
            Section("Duyệt") {
                NavigationLink { ReviewView() } label: { Label("Duyệt vị trí tin & số đo", systemImage: "checkmark.seal") }
            }
            Section("Minh bạch") {
                NavigationLink { TransparencyView() } label: { Label("Thẻ mô hình, giới hạn, giấy phép", systemImage: "info.circle") }
                NavigationLink { AuditView() } label: { Label("Nhật ký thao tác của tôi", systemImage: "clock.arrow.circlepath") }
            }
            Section {
                NavigationLink { SettingsView() } label: { Label("Cài đặt", systemImage: "gear") }
            }
        }
        .navigationTitle("Thêm")
    }
}

// MARK: - Duyệt

struct ReviewView: View {
    @EnvironmentObject var app: AppModel
    @State private var tab = 0
    @State private var events: [ReviewEvent] = []
    @State private var meas: [Measurement] = []
    @State private var error: String?
    @State private var loading = false
    @State private var manual: ReviewEvent?
    @State private var manualLat = ""
    @State private var manualLon = ""
    @State private var rejecting: Measurement?
    @State private var rejectNote = ""

    var body: some View {
        List {
            if !app.api.isReviewer {
                Section {
                    Text("Cần khoá người duyệt (quyền review). Nhập ở Cài đặt → Khoá người duyệt.").foregroundStyle(.secondary)
                    NavigationLink("Mở Cài đặt") { SettingsView() }
                }
            } else {
                Picker("Mục", selection: $tab) {
                    Text("Vị trí tin (\(events.count))").tag(0)
                    Text("Số đo (\(meas.count))").tag(1)
                }
                .pickerStyle(.segmented)
                if let e = error { Text(e).foregroundStyle(Theme.high) }
                if loading { ProgressView() }
                if tab == 0 { locationSection } else { measurementSection }
            }
        }
        .navigationTitle("Duyệt")
        .refreshable { await load() }
        .task { await load() }
        .alert("Nhập toạ độ", isPresented: Binding(get: { manual != nil }, set: { if !$0 { manual = nil } })) {
            TextField("Vĩ độ", text: $manualLat).keyboardType(.decimalPad)
            TextField("Kinh độ", text: $manualLon).keyboardType(.decimalPad)
            Button("Lưu") {
                if let e = manual {
                    let la = Double(manualLat.replacingOccurrences(of: ",", with: ".")) ?? 0
                    let lo = Double(manualLon.replacingOccurrences(of: ",", with: ".")) ?? 0
                    Task { await act(e.id, ["lat": la, "lon": lo]) }
                }
            }
            Button("Huỷ", role: .cancel) {}
        }
        .alert("Lý do từ chối", isPresented: Binding(get: { rejecting != nil }, set: { if !$0 { rejecting = nil } })) {
            TextField("Lý do", text: $rejectNote)
            Button("Từ chối", role: .destructive) { if let m = rejecting { Task { await reviewMeas(m, "rejected", rejectNote) } } }
            Button("Huỷ", role: .cancel) {}
        }
    }

    @ViewBuilder var locationSection: some View {
        if events.isEmpty && !loading { Text("Không còn tin chờ duyệt.").foregroundStyle(.secondary) }
        ForEach(events) { e in
            Section {
                VStack(alignment: .leading, spacing: 4) {
                    Text(e.title).font(.subheadline.weight(.medium))
                    Text(verbatim: Fmt.day(e.occurredOn) + " · " + (e.province ?? "") + " · " + (e.kinds ?? []).joined(separator: ", ")).font(.caption).foregroundStyle(.secondary)
                }
                ForEach(e.candidates) { c in
                    VStack(alignment: .leading, spacing: 4) {
                        Text(c.label ?? "Ứng viên").font(.subheadline)
                        Text(verbatim: "điểm " + Fmt.num(c.score ?? 0) + " · " + (c.why ?? []).joined(separator: ", ")).font(.caption).foregroundStyle(.secondary)
                        MiniMap(point: GeoPoint(lat: c.lat, lon: c.lon, name: c.label ?? ""))
                        Button("Chọn vị trí này") { Task { await act(e.id, ["pick": c.id]) } }.buttonStyle(.borderedProminent)
                    }
                }
                HStack {
                    Button("Nhập toạ độ") { manualLat = ""; manualLon = ""; manual = e }
                    Spacer()
                    Button("Không xác định được", role: .destructive) { Task { await act(e.id, ["reject": true, "note": "không xác định được"]) } }
                }
                .buttonStyle(.bordered)
            }
        }
    }

    @ViewBuilder var measurementSection: some View {
        if meas.isEmpty && !loading { Text("Không có số đo chờ duyệt.").foregroundStyle(.secondary) }
        ForEach(meas) { m in
            VStack(alignment: .leading, spacing: 6) {
                MeasurementRow(m: m)
                Text(verbatim: Fmt.coord(m.lat) + ", " + Fmt.coord(m.lon) + " · " + (m.sampleId ?? "")).font(.caption2.monospaced()).foregroundStyle(.tertiary)
                HStack {
                    Button("Duyệt") { Task { await reviewMeas(m, "approved", nil) } }.buttonStyle(.borderedProminent)
                    Button("Từ chối") { rejectNote = ""; rejecting = m }.buttonStyle(.bordered)
                }
            }
        }
    }

    func load() async {
        guard app.api.isReviewer else { return }
        loading = true
        defer { loading = false }
        do {
            events = try await app.api.review().pending
            meas = try await app.api.pendingMeasurements().measurements
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }

    func act(_ id: String, _ body: [String: Any]) async {
        do { _ = try await app.api.reviewPick(id, body: body); await load() } catch { self.error = error.localizedDescription }
    }

    func reviewMeas(_ m: Measurement, _ status: String, _ note: String?) async {
        do { _ = try await app.api.reviewMeasurement(m.id, status: status, note: note); await load() } catch { self.error = error.localizedDescription }
    }
}

// MARK: - Minh bạch

struct TransparencyView: View {
    @EnvironmentObject var app: AppModel
    @State private var card: ModelCard?
    @State private var datasets: [DatasetItem] = []
    @State private var error: String?
    @State private var loading = false

    var body: some View {
        List {
            if card == nil { LoadStatus(loading: loading, error: error) { Task { await load() } } }
            if let c = card {
                if let l = c.live {
                    Section("Số liệu thật của bản đồ") {
                        KV(k: "Đoạn \"Cao\" (mô hình)", v: "\(l.high ?? 0)")
                        KV(k: "…chỉ do khu dân cư", v: "\(l.highResOnly ?? 0) (\(Fmt.num(l.highResOnlyPct ?? 0, digits: 1))%)")
                        if let n = l.note { Text(n).font(.caption).foregroundStyle(.secondary) }
                    }
                }
                ForEach(c.cards) { m in
                    Section(m.name + " · " + m.version) {
                        Text(m.purpose).font(.subheadline)
                        DisclosureGroup("Đầu vào") { ForEach(m.inputs, id: \.self) { Bullet(text: $0) } }
                        DisclosureGroup("Quy tắc") { ForEach(m.rules, id: \.self) { Bullet(text: $0) } }
                        DisclosureGroup("Đã kiểm định") {
                            if m.validated.isEmpty { Text("Chưa có.").foregroundStyle(.secondary) }
                            ForEach(m.validated, id: \.self) { Bullet(text: $0, symbol: "checkmark.circle", color: Theme.low) }
                        }
                        DisclosureGroup("CHƯA kiểm định") { ForEach(m.notValidated, id: \.self) { Bullet(text: $0, symbol: "exclamationmark.circle", color: Theme.mid) } }
                        if let r = m.lastReview { Text(verbatim: "Rà soát " + Fmt.day(r)).font(.caption).foregroundStyle(.secondary) }
                    }
                }
                Section("Con Nước KHÔNG làm") {
                    ForEach(c.notDoing, id: \.self) { Bullet(text: $0, symbol: "xmark.circle", color: Theme.high) }
                }
            }
            if !datasets.isEmpty {
                Section("Nguồn dữ liệu & giấy phép") {
                    ForEach(datasets) { d in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(d.name).font(.subheadline.weight(.medium))
                            Text(verbatim: (d.license ?? "") + " · thương mại: " + (d.commercial ?? "?")).font(.caption).foregroundStyle(.secondary)
                            if let a = d.attribution { Text(a).font(.caption2).foregroundStyle(.tertiary) }
                        }
                    }
                }
            }
        }
        .navigationTitle("Minh bạch")
        .task { if card == nil { await load() } }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do {
            card = try await app.api.modelCard()
            datasets = (try? await app.api.datasets().datasets) ?? []
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct AuditView: View {
    @EnvironmentObject var app: AppModel
    @State private var log: [AuditEntry] = []
    @State private var error: String?
    @State private var loading = false

    var body: some View {
        List {
            if log.isEmpty { LoadStatus(loading: loading, error: error) { Task { await load() } } }
            ForEach(log) { a in
                VStack(alignment: .leading, spacing: 2) {
                    Text(a.action).font(.subheadline.monospaced())
                    Text(verbatim: Fmt.day(a.at, time: true) + " · " + (a.entity ?? "") + " " + (a.entityId ?? "")).font(.caption).foregroundStyle(.secondary)
                }
            }
            if log.isEmpty && !loading && error == nil { Text("Chưa có thao tác ghi nào từ máy này.").foregroundStyle(.secondary) }
        }
        .navigationTitle("Nhật ký thao tác")
        .refreshable { await load() }
        .task { await load() }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do { log = try await app.api.audit().log; error = nil } catch { self.error = error.localizedDescription }
    }
}

// MARK: - Cài đặt

struct SettingsView: View {
    @EnvironmentObject var app: AppModel
    @State private var base = ""
    @State private var key = ""
    @State private var health: String?
    @State private var showReset = false

    var body: some View {
        Form {
            Section {
                TextField("https://…", text: $base).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                Button("Lưu & kiểm tra") { app.api.baseURL = base; Task { await check() } }
                if let h = health { Text(h).font(.caption) }
            } header: {
                Text("Máy chủ")
            } footer: {
                Text(verbatim: "Mặc định: " + APIClient.defaultBase + " (dùng chung với app Con Nước).")
            }
            Section {
                Text(app.api.deviceId).font(.caption.monospaced()).textSelection(.enabled)
                Button("Tạo mã thiết bị mới", role: .destructive) { showReset = true }
            } header: {
                Text("Mã thiết bị")
            } footer: {
                Text("Chưa có đăng nhập: hồ sơ, điểm theo dõi, trạm và cảnh báo gắn với mã ngẫu nhiên này, không gắn danh tính. Đổi mã → không thấy dữ liệu cũ nữa.")
            }
            Section {
                SecureField("Khoá người duyệt (quyền review)", text: $key)
                Button("Lưu khoá") { app.api.reviewKey = key.isEmpty ? nil : key }
                if app.api.isReviewer { Label("Đang ở chế độ người duyệt", systemImage: "checkmark.seal").foregroundStyle(Theme.low) }
            } header: {
                Text("Người duyệt")
            } footer: {
                Text("Chỉ gửi kèm các lệnh duyệt vị trí / số đo. Khoá lưu trong máy này.")
            }
            Section("Về Hồ Sơ Con Nước") {
                Text("Biến tín hiệu môi trường rời rạc thành hồ sơ có nguồn gốc, bản đồ ngữ cảnh và danh sách việc cần xác minh – cho tổ chức cần hiểu rủi ro tại một địa điểm cụ thể.")
                    .font(.footnote)
                Text("Không phải kết quả quan trắc. Không kết luận ai chịu trách nhiệm. Bản đồ © OpenStreetMap contributors.").font(.footnote).foregroundStyle(.secondary)
                KV(k: "Phiên bản", v: (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "—")
            }
        }
        .navigationTitle("Cài đặt")
        .onAppear { base = app.api.baseURL; key = app.api.reviewKey ?? "" }
        .alert("Tạo mã thiết bị mới?", isPresented: $showReset) {
            Button("Tạo mã mới", role: .destructive) { app.api.resetDeviceId(); _ = app.api.deviceId }
            Button("Huỷ", role: .cancel) {}
        } message: {
            Text("Hồ sơ, điểm theo dõi, trạm, cảnh báo của mã cũ sẽ không còn hiện trong app.")
        }
    }

    func check() async {
        do {
            let h = try await app.api.health()
            health = h.ok ? "Kết nối được · API " + (h.version ?? "") + ((h.db ?? false) ? " · CSDL sẵn sàng" : " · CSDL chưa cấu hình") : "Máy chủ báo lỗi"
        } catch {
            health = error.localizedDescription
        }
    }
}
