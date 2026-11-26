// Số đo (học CEWAFO / VAST): danh sách quanh 1 điểm, biểu đồ theo thời gian có đường ngưỡng QCVN 08:2023 (đọc từ máy chủ,
// không viết cứng), phân biệt thực đo / chờ duyệt / bản tin; nhập CSV (chờ duyệt); xuất CSV.
// Trạm (học SITECH / NAWAPI): khai báo trạm, đẩy số đo, tình trạng (lần cuối gửi, trễ, mất kết nối, khoảng thiếu dữ liệu, hiệu chuẩn, pin).
import SwiftUI
import Charts
import UniformTypeIdentifiers

struct MeasurementsView: View {
    @EnvironmentObject var app: AppModel
    @State private var page: MeasurementsPage?
    @State private var error: String?
    @State private var loading = false
    @State private var km: Double = 5
    @State private var showImport = false
    @State private var share: SharePayload?

    var body: some View {
        List {
            Section {
                KV(k: "Quanh", v: app.here.name)
                VStack(alignment: .leading) {
                    Text("Bán kính \(Int(km)) km").font(.subheadline)
                    Slider(value: $km, in: 1...30, step: 1, onEditingChanged: { editing in if !editing { Task { await load() } } })
                }
            }
            if page == nil { LoadStatus(loading: loading, error: error) { Task { await load() } } }
            if let p = page {
                if !p.params.isEmpty {
                    Section("Biểu đồ theo thông số") {
                        ForEach(p.params) { pc in
                            NavigationLink { SeriesView(title: pc.name, query: seriesQuery(pc.code)) } label: {
                                HStack { Text(pc.name); Spacer(); Text("\(pc.n) số đo").foregroundStyle(.secondary) }
                            }
                        }
                    }
                }
                Section("\(p.total) số đo") {
                    if p.measurements.isEmpty { Text("Không có số đo trong bán kính này.").foregroundStyle(.secondary) }
                    ForEach(p.measurements) { m in MeasurementRow(m: m) }
                }
            }
            Section {
                NavigationLink("Chuẩn QCVN 08:2023") { StandardsView() }
                NavigationLink("Trạm của tôi") { StationsView() }
            }
        }
        .navigationTitle("Số đo")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Button { showImport = true } label: { Label("Nhập CSV", systemImage: "square.and.arrow.down") }
                    Button { Task { await exportCSV() } } label: { Label("Xuất CSV", systemImage: "square.and.arrow.up") }
                } label: { Image(systemName: "ellipsis.circle") }
            }
        }
        .sheet(isPresented: $showImport) { NavigationStack { ImportCSVView(stationId: nil) { Task { await load() } } } }
        .shareSheet($share)
        .refreshable { await load() }
        .task { await load() }
    }

    func seriesQuery(_ code: String) -> [String: String] {
        let p = app.here
        return ["lat": Fmt.coord(p.lat), "lon": Fmt.coord(p.lon), "km": String(Int(km)), "param": code]
    }

    func load() async {
        loading = true
        defer { loading = false }
        let p = app.here
        do {
            page = try await app.api.measurements(query: ["lat": Fmt.coord(p.lat), "lon": Fmt.coord(p.lon), "km": String(Int(km))])
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }

    func exportCSV() async {
        let p = app.here
        do {
            let url = try await app.api.download("/v2/measurements.csv", ["lat": Fmt.coord(p.lat), "lon": Fmt.coord(p.lon), "km": String(Int(km))], fileName: "so-do-con-nuoc.csv")
            share = SharePayload(items: [url])
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct MeasurementRow: View {
    let m: Measurement
    var body: some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(m.name ?? m.param).font(.subheadline.weight(.medium))
                Text(verbatim: Fmt.day(m.at, time: true) + " · " + (m.lab ?? m.method ?? "")).font(.caption).foregroundStyle(.secondary)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 2) {
                Text(verbatim: Fmt.num(m.value) + " " + m.unit).font(.subheadline)
                Badge(text: Labels.of(Labels.measKind, m.kind), color: m.kind == "cho_duyet" ? Theme.mid : m.kind == "ban_tin" ? .blue : Theme.low)
            }
        }
    }
}

struct ChartPoint: Identifiable {
    let id: Int
    let date: Date
    let value: Double
    let kind: String
}

struct SeriesView: View {
    let title: String
    let query: [String: String]
    @EnvironmentObject var app: AppModel
    @State private var s: Series?
    @State private var error: String?
    @State private var loading = false

    var points: [ChartPoint] {
        guard let s = s else { return [] }
        var out: [ChartPoint] = []
        for (i, p) in s.points.enumerated() {
            if let d = Fmt.date(p.at) { out.append(ChartPoint(id: i, date: d, value: p.value, kind: Labels.of(Labels.measKind, p.kind))) }
        }
        return out
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                LoadStatus(loading: loading && s == nil, error: s == nil ? error : nil) { Task { await load() } }
                if let s = s {
                    Card(s.name + " (" + s.unit + ")") {
                        SeriesChart(points: points, thresholds: s.thresholds)
                            .frame(height: 240)
                        if let n = s.note { Text(n).font(.caption).foregroundStyle(.secondary) }
                        KV(k: "Cập nhật lần cuối", v: Fmt.day(s.lastUpdated, time: true))
                    }
                    Card("Ngưỡng (" + (s.thresholds.ref ?? "QCVN 08:2023/BTNMT") + ")") {
                        ThresholdRow(name: "Mức A", r: s.thresholds.A, op: s.thresholds.op)
                        ThresholdRow(name: "Mức B", r: s.thresholds.B, op: s.thresholds.op)
                        ThresholdRow(name: "Mức C", r: s.thresholds.C, op: s.thresholds.op)
                        if let h = s.thresholds.health { KV(k: "Bảng 1 (sức khoẻ)", v: "≤ " + Fmt.num(h)) }
                        if s.thresholds.op == nil && s.thresholds.health == nil { Text("Thông số này không có ngưỡng trong QCVN 08:2023.").font(.caption).foregroundStyle(.secondary) }
                    }
                    Card("Số liệu (\(s.points.count))") {
                        ForEach(Array(s.points.suffix(50).reversed().enumerated()), id: \.offset) { _, p in
                            KV(k: Fmt.day(p.at, time: true) + " · " + Labels.of(Labels.measKind, p.kind), v: Fmt.num(p.value))
                        }
                    }
                }
            }
            .padding()
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .task { if s == nil { await load() } }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do { s = try await app.api.series(query: query); error = nil } catch { self.error = error.localizedDescription }
    }
}

struct ThresholdRow: View {
    let name: String
    let r: LimitRange?
    let op: String?
    var body: some View {
        if let r = r {
            KV(k: name, v: text(r))
        }
    }
    func text(_ r: LimitRange) -> String {
        if let lo = r.lo, let hi = r.hi { return Fmt.num(lo) + " – " + Fmt.num(hi) }
        if let hi = r.hi { return "≤ " + Fmt.num(hi) }
        if let lo = r.lo { return "≥ " + Fmt.num(lo) }
        return "—"
    }
}

struct SeriesChart: View {
    let points: [ChartPoint]
    let thresholds: Thresholds

    var lines: [ThresholdLine] {
        var out: [ThresholdLine] = []
        if let v = thresholds.B?.hi ?? thresholds.B?.lo { out.append(ThresholdLine(name: "B", value: v, color: Theme.mid)) }
        if let v = thresholds.C?.hi ?? thresholds.C?.lo { out.append(ThresholdLine(name: "C", value: v, color: Theme.high)) }
        if let v = thresholds.health { out.append(ThresholdLine(name: "Bảng 1", value: v, color: Color.purple)) }
        return out
    }

    var body: some View {
        if points.isEmpty {
            Text("Chưa có số liệu để vẽ.").font(.subheadline).foregroundStyle(.secondary)
        } else {
            Chart {
                ForEach(points) { p in
                    LineMark(x: .value("Thời điểm", p.date), y: .value("Giá trị", p.value))
                        .foregroundStyle(Theme.accent)
                    PointMark(x: .value("Thời điểm", p.date), y: .value("Giá trị", p.value))
                        .foregroundStyle(by: .value("Loại", p.kind))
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

struct ThresholdLine: Identifiable {
    let name: String
    let value: Double
    let color: Color
    var id: String { name }
}

struct ImportCSVView: View {
    let stationId: Int?
    var onDone: () -> Void
    @EnvironmentObject var app: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @State private var result: ImportResult?
    @State private var error: String?
    @State private var saving = false
    @State private var picking = false

    var template: String {
        if stationId != nil { return "at,param,value,unit\n2026-11-26T08:00:00+07:00,DO,5.2,mg/L" }
        return "sample_id,at,lat,lon,water,param,value,unit,method,lab\nM1,2026-11-26T08:00:00+07:00,10.8264,106.6292,song,BOD5,12.5,mg/L,TCVN 6001-2:2008,Lab A"
    }

    var body: some View {
        Form {
            Section {
                TextEditor(text: $text).font(.caption.monospaced()).frame(minHeight: 180)
                Button("Dán mẫu cột") { text = template }
                Button("Chọn tệp .csv") { picking = true }
            } header: {
                Text("Dữ liệu CSV")
            } footer: {
                Text("Số đo vào trạng thái CHỜ DUYỆT, không bao giờ tự duyệt. µg/L tự đổi sang mg/L. Phân loại theo QCVN 08:2023.")
            }
            if let r = result {
                Section("Kết quả") {
                    Text("Đã thêm \(r.added) số đo").font(.subheadline)
                    ForEach(r.errors, id: \.self) { e in Text(e).font(.caption).foregroundStyle(Theme.high) }
                    Button("Xong") { onDone(); dismiss() }
                }
            }
            if let e = error { Section { Text(e).foregroundStyle(Theme.high) } }
        }
        .navigationTitle(stationId == nil ? "Nhập số đo" : "Đẩy số đo trạm")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Đóng") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button(saving ? "Đang gửi…" : "Gửi") { Task { await send() } }.disabled(saving || text.isEmpty) }
        }
        .fileImporter(isPresented: $picking, allowedContentTypes: [UTType.commaSeparatedText, UTType.plainText]) { res in
            if case .success(let url) = res {
                let ok = url.startAccessingSecurityScopedResource()
                defer { if ok { url.stopAccessingSecurityScopedResource() } }
                if let s = try? String(contentsOf: url, encoding: .utf8) { text = s }
            }
        }
    }

    func send() async {
        saving = true
        defer { saving = false }
        do {
            if let sid = stationId { result = try await app.api.pushReadings(sid, csv: text) } else { result = try await app.api.importCSV(text) }
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct StandardsView: View {
    @EnvironmentObject var app: AppModel
    @State private var list: StandardsList?
    @State private var error: String?
    @State private var loading = false

    var body: some View {
        List {
            if list == nil { LoadStatus(loading: loading, error: error) { Task { await load() } } }
            if let l = list {
                Section { Text(verbatim: (l.note ?? "") + " Hiệu lực từ " + Fmt.day(l.effective) + ".").font(.footnote) }
                ForEach(["song", "ho", "bang1"], id: \.self) { tab in
                    let rows = l.rows.filter { $0.table == tab }
                    Section(rows.first?.tableText ?? tab) {
                        ForEach(rows) { r in StandardRowView(r: r) }
                    }
                }
            }
        }
        .navigationTitle(list?.ref ?? "Chuẩn")
        .task { if list == nil { await load() } }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do { list = try await app.api.standards(); error = nil } catch { self.error = error.localizedDescription }
    }
}

struct StandardRowView: View {
    let r: StandardRow
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(verbatim: r.name + " (" + r.unit + ")").font(.subheadline.weight(.medium))
            if let h = r.health {
                Text(verbatim: "Giới hạn: " + h).font(.caption).foregroundStyle(.secondary)
            } else {
                Text(levels).font(.caption).foregroundStyle(.secondary)
            }
        }
    }

    /// tách khỏi Text(...): chuỗi nối dài có ?? làm trình kiểm kiểu Swift quá thời gian
    var levels: String {
        let a: String = r.A ?? "—", b: String = r.B ?? "—", c: String = r.C ?? "—"
        return "A " + a + " · B " + b + " · C " + c
    }
}

// MARK: - Trạm

struct StationsView: View {
    @EnvironmentObject var app: AppModel
    @State private var stations: [Station] = []
    @State private var error: String?
    @State private var loading = false
    @State private var showAdd = false

    var body: some View {
        List {
            if stations.isEmpty { LoadStatus(loading: loading, error: error) { Task { await load() } } }
            Section {
                ForEach(stations) { st in
                    NavigationLink { StationDetailView(stationId: st.id, title: st.name) } label: { StationRow(st: st) }
                }
                if stations.isEmpty && !loading && error == nil { Text("Chưa khai báo trạm nào.").foregroundStyle(.secondary) }
            } footer: {
                Text("Con Nước không bán / lắp thiết bị. Khai báo trạm hoặc cảm biến bạn có để gom số đo, theo dõi tình trạng và đặt cảnh báo.")
            }
        }
        .navigationTitle("Trạm của tôi")
        .toolbar { ToolbarItem(placement: .topBarTrailing) { Button { showAdd = true } label: { Image(systemName: "plus") } } }
        .sheet(isPresented: $showAdd) { NavigationStack { StationFormView { Task { await load() } } } }
        .refreshable { await load() }
        .task { await load() }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do { stations = try await app.api.stations().stations; error = nil } catch { self.error = error.localizedDescription }
    }
}

struct StationRow: View {
    let st: Station
    var body: some View {
        HStack {
            Circle().fill(Theme.station(st.health?.status)).frame(width: 10, height: 10)
            VStack(alignment: .leading, spacing: 2) {
                Text(st.name).font(.subheadline.weight(.medium))
                Text(verbatim: Labels.of(Labels.stationStatus, st.health?.status) + " · lần cuối " + Fmt.ago(st.health?.lastSeen ?? st.lastSeen))
                    .font(.caption).foregroundStyle(.secondary)
            }
            Spacer()
            if !(st.health?.warnings ?? []).isEmpty { Image(systemName: "exclamationmark.triangle").foregroundStyle(Theme.mid) }
        }
    }
}

struct StationDetailView: View {
    let stationId: Int
    let title: String
    @EnvironmentObject var app: AppModel
    @State private var d: StationDetail?
    @State private var error: String?
    @State private var loading = false
    @State private var push = false
    @State private var addRule = false
    @State private var calib = Date()
    @State private var editCalib = false

    var body: some View {
        List {
            if d == nil { LoadStatus(loading: loading, error: error) { Task { await load() } } }
            if let d = d {
                let st = d.station
                Section("Tình trạng") {
                    HStack {
                        Circle().fill(Theme.station(st.health?.status)).frame(width: 12, height: 12)
                        Text(Labels.of(Labels.stationStatus, st.health?.status)).font(.headline)
                    }
                    if let h = st.health {
                        KV(k: "Lần cuối gửi", v: Fmt.day(h.lastSeen, time: true))
                        KV(k: "Chu kỳ kỳ vọng", v: "\(st.intervalMin ?? 60) phút")
                        KV(k: "Số lần gửi 7 ngày", v: "\(h.readingsWeek ?? 0)" + (h.coverageWeek.map { " (" + Fmt.num($0 * 100, digits: 0) + "%)" } ?? ""))
                        KV(k: "Khoảng thiếu dữ liệu 7 ngày", v: "\(h.gapsWeek ?? 0)" + ((h.longestGapH ?? 0) > 0 ? " · dài nhất " + Fmt.num(h.longestGapH ?? 0, digits: 1) + " giờ" : ""))
                        KV(k: "Hiệu chuẩn", v: calibText(h.calibration) + (st.calibrationDue.map { " · " + Fmt.day($0) } ?? ""))
                        if let b = h.battery { KV(k: "Pin", v: Fmt.num(b, digits: 0) + "%") }
                        if let s = h.signal { KV(k: "Sóng", v: Fmt.num(s)) }
                        ForEach(h.warnings, id: \.self) { w in Bullet(text: w, color: Theme.mid) }
                    }
                }
                Section("Thao tác") {
                    Button { push = true } label: { Label("Đẩy số đo (CSV)", systemImage: "arrow.up.doc") }
                    Button { addRule = true } label: { Label("Thêm cảnh báo cho trạm", systemImage: "bell.badge") }
                    Button { editCalib = true } label: { Label("Đặt hạn hiệu chuẩn", systemImage: "calendar") }
                    Button("Mở trên bản đồ") { app.showOnMap(GeoPoint(lat: st.lat, lon: st.lon, name: st.name)) }
                }
                ForEach(paramsOf(d), id: \.self) { p in
                    NavigationLink("Biểu đồ " + p.uppercased()) { SeriesView(title: st.name + " – " + p.uppercased(), query: ["station_id": String(st.id), "param": p]) }
                }
                Section("Số đo gần nhất") {
                    ForEach(d.latest) { m in MeasurementRow(m: m) }
                    if d.latest.isEmpty { Text("Chưa có số đo.").foregroundStyle(.secondary) }
                }
            }
        }
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { if d == nil { await load() } }
        .sheet(isPresented: $push) { NavigationStack { ImportCSVView(stationId: stationId) { Task { await load() } } } }
        .sheet(isPresented: $addRule) { NavigationStack { RuleFormView(watchId: nil, stationId: stationId) {} } }
        .sheet(isPresented: $editCalib) {
            NavigationStack {
                Form { DatePicker("Hạn hiệu chuẩn", selection: $calib, displayedComponents: .date) }
                    .navigationTitle("Hiệu chuẩn")
                    .toolbar {
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Lưu") { Task { _ = try? await app.api.updateStation(stationId, ["calibration_due": Fmt.ymd(calib)]); editCalib = false; await load() } }
                        }
                    }
            }
            .presentationDetents([.medium])
        }
    }

    func paramsOf(_ d: StationDetail) -> [String] {
        var seen: [String] = []
        for m in d.latest where !seen.contains(m.param) { seen.append(m.param) }
        return seen
    }

    func calibText(_ c: String?) -> String {
        switch c ?? "" {
        case "qua_han": return "Quá hạn"
        case "sap_den_han": return "Sắp đến hạn"
        case "con_han": return "Còn hạn"
        default: return "Chưa khai báo"
        }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do { d = try await app.api.station(stationId); error = nil } catch { self.error = error.localizedDescription }
    }
}

struct StationFormView: View {
    var onDone: () -> Void
    @EnvironmentObject var app: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var kind = "cam_bien"
    @State private var lat = ""
    @State private var lon = ""
    @State private var interval = 60
    @State private var params: Set<String> = ["do", "ph"]
    @State private var error: String?
    @State private var saving = false

    var body: some View {
        Form {
            Section("Trạm") {
                TextField("Tên trạm", text: $name)
                Picker("Loại", selection: $kind) {
                    ForEach(Labels.stationKind.keys.sorted(), id: \.self) { k in Text(Labels.stationKind[k] ?? k).tag(k) }
                }
                TextField("Vĩ độ", text: $lat).keyboardType(.decimalPad)
                TextField("Kinh độ", text: $lon).keyboardType(.decimalPad)
                if let p = app.location.current { Button("Dùng vị trí hiện tại") { lat = Fmt.coord(p.lat); lon = Fmt.coord(p.lon) } }
                Stepper("Gửi mỗi \(interval) phút", value: $interval, in: 5...1440, step: 5)
            }
            Section("Thông số đo") {
                ForEach(Labels.params, id: \.code) { p in
                    Button {
                        if params.contains(p.code) { params.remove(p.code) } else { params.insert(p.code) }
                    } label: {
                        HStack { Text(p.name).foregroundStyle(.primary); Spacer(); if params.contains(p.code) { Image(systemName: "checkmark") } }
                    }
                }
            }
            if let e = error { Section { Text(e).foregroundStyle(Theme.high) } }
        }
        .navigationTitle("Khai báo trạm")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button("Lưu") { Task { await save() } }.disabled(saving || name.isEmpty || lat.isEmpty || lon.isEmpty) }
        }
    }

    func save() async {
        saving = true
        defer { saving = false }
        let b: [String: Any] = ["name": name, "kind": kind, "interval_min": interval, "params": Array(params),
                                "lat": Double(lat.replacingOccurrences(of: ",", with: ".")) ?? 0,
                                "lon": Double(lon.replacingOccurrences(of: ",", with: ".")) ?? 0]
        do {
            _ = try await app.api.addStation(b)
            onDone()
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }
}
