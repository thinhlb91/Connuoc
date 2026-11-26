// Tab "Hồ sơ": hồ sơ sự cố theo vòng đời (Mới → Sàng lọc → Đang định vị → Cần xác minh → Theo dõi → Đóng → Lưu trữ).
// Chi tiết: tổng quan (vị trí, đánh giá v2, dòng chảy + cờ topology, nguồn phía trên – có đánh dấu sau đập, đối tượng phía dưới,
// điểm lấy mẫu, điều chưa biết) · giả thuyết cạnh tranh · việc cần làm · bằng chứng (dòng thời gian, đính kèm) · nhật ký.
// Xuất PDF / CSV, link chia sẻ có hạn. Ngôn ngữ trung tính: "nguồn có khả năng liên quan", không kết luận trách nhiệm.
import SwiftUI
import MapKit

struct CasesView: View {
    @EnvironmentObject var app: AppModel
    @State private var cases: [CaseSummary] = []
    @State private var error: String?
    @State private var loading = false
    @State private var showClosed = false

    var groups: [CaseGroup] {
        var out: [CaseGroup] = []
        for st in Labels.caseOrder {
            let list = cases.filter { $0.state == st }
            if list.isEmpty { continue }
            if !showClosed && (st == "dong" || st == "luu_tru") { continue }
            out.append(CaseGroup(state: st, cases: list))
        }
        return out
    }

    var body: some View {
        List {
            if cases.isEmpty { LoadStatus(loading: loading, error: error) { Task { await load() } } }
            if cases.isEmpty && !loading && error == nil {
                Section {
                    Text("Chưa có hồ sơ. Vào tab Sự kiện → chọn 1 sự kiện → \"Tạo hồ sơ từ sự kiện này\".").foregroundStyle(.secondary)
                    Button("Mở tab Sự kiện") { app.tab = .events }
                }
            }
            ForEach(groups) { g in
                Section(Labels.of(Labels.caseState, g.state) + " (\(g.cases.count))") {
                    ForEach(g.cases) { c in
                        NavigationLink { CaseDetailView(caseId: c.id) } label: {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(c.title).font(.subheadline.weight(.medium)).lineLimit(2)
                                Text(verbatim: "Cập nhật " + Fmt.ago(c.updatedAt)).font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    }
                }
            }
            Section { Toggle("Hiện hồ sơ đã đóng / lưu trữ", isOn: $showClosed) }
        }
        .navigationTitle("Hồ sơ")
        .refreshable { await load() }
        .task { await load() }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do { cases = try await app.api.cases().cases; error = nil } catch { self.error = error.localizedDescription }
    }
}

struct CaseGroup: Identifiable {
    let state: String
    let cases: [CaseSummary]
    var id: String { state }
}

enum CaseTab: String, CaseIterable, Identifiable {
    case overview = "Tổng quan", hypotheses = "Giả thuyết", tasks = "Việc", evidence = "Bằng chứng", log = "Nhật ký"
    var id: String { rawValue }
}

struct CaseDetailView: View {
    let caseId: String
    @EnvironmentObject var app: AppModel
    @State private var d: CaseDetail?
    @State private var error: String?
    @State private var actionError: String?
    @State private var loading = false
    @State private var tab: CaseTab = .overview
    @State private var share: SharePayload?
    @State private var pendingState: NextState?
    @State private var stateNote = ""
    @State private var showStateNote = false
    @State private var editHyp: Hypothesis?
    @State private var addHyp = false
    @State private var editTask: CaseTask?
    @State private var addTask = false
    @State private var addItem = false
    @State private var busy = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                LoadStatus(loading: loading && d == nil, error: d == nil ? error : nil) { Task { await load() } }
                if let d = d {
                    header(d)
                    Picker("Mục", selection: $tab) {
                        ForEach(CaseTab.allCases) { t in Text(t.rawValue).tag(t) }
                    }
                    .pickerStyle(.segmented)
                    if let e = actionError { Text(e).font(.caption).foregroundStyle(Theme.high) }
                    switch tab {
                    case .overview: overview(d)
                    case .hypotheses: hypotheses(d)
                    case .tasks: tasks(d)
                    case .evidence: evidence(d)
                    case .log: log(d)
                    }
                }
            }
            .padding()
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Hồ sơ")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { if d == nil { await load() } }
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Button { Task { await exportFile(".pdf", "ho-so-\(caseId).pdf") } } label: { Label("Xuất PDF", systemImage: "doc.richtext") }
                    Button { Task { await exportFile(".csv", "ho-so-\(caseId).csv") } } label: { Label("Xuất CSV", systemImage: "tablecells") }
                    Menu {
                        Button("1 ngày") { Task { await shareLink(1) } }
                        Button("7 ngày") { Task { await shareLink(7) } }
                        Button("30 ngày") { Task { await shareLink(30) } }
                    } label: { Label("Link chia sẻ có hạn", systemImage: "link") }
                    Button { Task { await refresh() } } label: { Label("Dựng lại hồ sơ (dữ liệu mới)", systemImage: "arrow.clockwise") }
                } label: {
                    if busy { ProgressView() } else { Image(systemName: "square.and.arrow.up") }
                }
            }
        }
        .shareSheet($share)
        .alert("Ghi lý do", isPresented: $showStateNote) {
            TextField("Lý do / ghi chú", text: $stateNote)
            Button("Xác nhận") { if let s = pendingState { Task { await setState(s.state, note: stateNote) } } }
            Button("Huỷ", role: .cancel) {}
        } message: {
            Text("Chuyển sang \"\(pendingState?.text ?? "")\". Đóng / lưu trữ bắt buộc ghi lý do.")
        }
        .sheet(item: $editHyp) { h in NavigationStack { HypothesisEditView(caseId: caseId, hyp: h) { v in apply(v) } } }
        .sheet(isPresented: $addHyp) { NavigationStack { HypothesisEditView(caseId: caseId, hyp: nil) { v in apply(v) } } }
        .sheet(item: $editTask) { t in NavigationStack { TaskEditView(caseId: caseId, task: t) { v in apply(v) } } }
        .sheet(isPresented: $addTask) { NavigationStack { TaskEditView(caseId: caseId, task: nil) { v in apply(v) } } }
        .sheet(isPresented: $addItem) { NavigationStack { CaseItemForm(caseId: caseId) { Task { await load() } } } }
    }

    // MARK: tải & thao tác

    func load() async {
        loading = true
        defer { loading = false }
        do { d = try await app.api.caseDetail(caseId); error = nil } catch { self.error = error.localizedDescription }
    }

    func apply(_ v: CaseView) {
        Task { await load() }
    }

    func setState(_ to: String, note: String?) async {
        do {
            _ = try await app.api.setState(caseId, to: to, note: note)
            actionError = nil
            stateNote = ""
            await load()
        } catch {
            actionError = error.localizedDescription
        }
    }

    func exportFile(_ ext: String, _ name: String) async {
        busy = true
        defer { busy = false }
        do {
            let url = try await app.api.download("/v2/cases/" + caseId + ext, fileName: name)
            share = SharePayload(items: [url])
        } catch {
            actionError = error.localizedDescription
        }
    }

    func shareLink(_ days: Int) async {
        busy = true
        defer { busy = false }
        do {
            let r = try await app.api.share(caseId, days: days)
            if let u = app.api.absolute(r.url) {
                share = SharePayload(items: ["Hồ sơ sự cố (link hết hạn " + Fmt.day(r.expires) + "): ", u])
            }
        } catch {
            actionError = error.localizedDescription
        }
    }

    func refresh() async {
        busy = true
        defer { busy = false }
        do { _ = try await app.api.refreshCase(caseId); await load() } catch { actionError = error.localizedDescription }
    }

    func toggleTask(_ t: CaseTask) async {
        do { _ = try await app.api.task(caseId, ["k": t.k, "done": !t.done]); await load() } catch { actionError = error.localizedDescription }
    }

    func setHyp(_ h: Hypothesis, _ status: String) async {
        do { _ = try await app.api.hypothesis(caseId, ["id": h.id, "status": status]); await load() } catch { actionError = error.localizedDescription }
    }

    // MARK: phần đầu

    func header(_ d: CaseDetail) -> some View {
        let c = d.case
        return VStack(alignment: .leading, spacing: 8) {
            Text(c.title).font(.title3.weight(.semibold))
            HStack {
                Badge(text: d.stateText ?? Labels.of(Labels.caseState, c.state), color: Theme.caseState(c.state), filled: true)
                Text(verbatim: "Tạo " + Fmt.day(c.createdAt)).font(.caption).foregroundStyle(.secondary)
                Spacer()
                if let next = d.next, !next.isEmpty {
                    Menu {
                        ForEach(next) { n in
                            Button(n.text) {
                                if n.state == "dong" || n.state == "luu_tru" {
                                    pendingState = n
                                    showStateNote = true
                                } else {
                                    Task { await setState(n.state, note: nil) }
                                }
                            }
                        }
                    } label: {
                        Label("Chuyển bước", systemImage: "arrow.right.circle")
                    }
                    .font(.subheadline)
                }
            }
        }
    }

    // MARK: tổng quan

    @ViewBuilder func overview(_ d: CaseDetail) -> some View {
        if let ds = d.case.dossier {
            if let dis = ds.disclaimer { Note(text: dis) }
            Card("Sự kiện gốc") {
                Text(ds.event.title).font(.subheadline.weight(.medium))
                KV(k: "Ngày", v: Fmt.day(ds.event.date))
                KV(k: "Loại", v: (ds.event.kinds ?? []).joined(separator: ", "))
                if let p = ds.event.province { KV(k: "Tỉnh", v: p) }
                if let l = ds.event.location {
                    KV(k: "Vị trí", v: Labels.of(Labels.locStatus, l.status))
                    MiniMap(point: GeoPoint(lat: l.lat, lon: l.lon, name: ds.event.title))
                    Button("Mở trên bản đồ") { app.showOnMap(GeoPoint(lat: l.lat, lon: l.lon, name: ds.event.title)) }.font(.subheadline)
                } else {
                    Text("Chưa định vị – \((ds.candidates ?? []).count) ứng viên chờ duyệt.").font(.subheadline).foregroundStyle(Theme.mid)
                }
            }
            if let a = ds.assessment { AssessmentCard(a: a) }
            if let f = ds.flow {
                Card("Dòng chảy (mô hình)") {
                    KV(k: "Vùng triều", v: (f.tidal ?? false) ? "có – lần 2 chiều" : "không")
                    if let up = f.upKm { KV(k: "Lần ngược dòng", v: Fmt.num(up, digits: 1) + " km") }
                    KV(k: "Độ tin cậy đường nước", v: confText(f.confidence))
                    ForEach(f.flagText ?? [], id: \.self) { t in Bullet(text: t, color: Theme.mid) }
                }
            }
            Card("Nguồn có khả năng liên quan (phía thượng lưu)") {
                if ds.upstream.isEmpty { Text("Không thấy nguồn trên đường nước đã lần.").font(.subheadline).foregroundStyle(.secondary) }
                ForEach(ds.upstream, id: \.self) { u in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(verbatim: (u.name ?? "Nguồn") + " · " + (u.dist ?? "") + " ngược dòng").font(.subheadline)
                        Text(u.label ?? "").font(.caption).foregroundStyle(u.blocked == nil ? Color.secondary : Theme.mid)
                        if let b = u.blocked { Text(b).font(.caption2).foregroundStyle(.secondary) }
                    }
                }
                Text("Gần nhau ≠ nhân quả. Đây chỉ là quan hệ dòng chảy, cần số đo và cơ quan có thẩm quyền xác minh.").font(.caption2).foregroundStyle(.tertiary)
            }
            Card("Đối tượng có thể chịu ảnh hưởng (phía hạ lưu)") {
                if ds.downstream.isEmpty { Text("Không thấy điểm lấy nước / ao nuôi trên OpenStreetMap.").font(.subheadline).foregroundStyle(.secondary) }
                ForEach(ds.downstream, id: \.self) { r in
                    KV(k: (r.name ?? "") + " (" + Labels.of(Labels.featureKind, r.kind) + ")", v: r.dist ?? "")
                }
                ForEach(ds.structures ?? [], id: \.self) { s in
                    KV(k: Labels.of(Labels.featureKind, s.kind) + (s.name.map { " – " + $0 } ?? ""), v: s.dist ?? "")
                }
            }
            if let ms = ds.measurements, !ms.isEmpty {
                Card("Số đo đã duyệt gần đó") {
                    ForEach(ms, id: \.self) { m in KV(k: Fmt.day(m.at), v: (m.class ?? "chưa phân loại") + " · " + (m.health ?? "")) }
                }
            }
            Card("Điểm lấy mẫu đề xuất") {
                if ds.sampling.isEmpty { Text("Cần vị trí và đường nước để đề xuất.").font(.subheadline).foregroundStyle(.secondary) }
                if !ds.sampling.isEmpty { SamplingMap(points: ds.sampling) }
                ForEach(ds.sampling, id: \.self) { s in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(s.name).font(.subheadline.weight(.medium))
                        Text(s.why).font(.caption).foregroundStyle(.secondary)
                        Text(verbatim: Fmt.coord(s.lat) + ", " + Fmt.coord(s.lon)).font(.caption2.monospaced()).foregroundStyle(.tertiary)
                    }
                }
                if let p = ds.sampling.first?.params { Text(verbatim: "Chỉ tiêu gợi ý: " + p).font(.caption) }
            }
            Card("Điều chưa biết") {
                ForEach(ds.unknowns, id: \.self) { u in Bullet(text: u, symbol: "questionmark.circle") }
            }
        } else {
            Text("Hồ sơ chưa có nội dung – chọn \"Dựng lại hồ sơ\".").foregroundStyle(.secondary)
        }
    }

    func confText(_ c: String?) -> String {
        switch c ?? "" {
        case "cao": return "Cao"
        case "trung_binh": return "Trung bình (qua công trình)"
        case "thap": return "Thấp"
        default: return "—"
        }
    }

    // MARK: giả thuyết

    @ViewBuilder func hypotheses(_ d: CaseDetail) -> some View {
        Note(text: "Luôn giữ ≥ 2 giả thuyết, kể cả \"không do nguồn thải\". Đánh dấu ủng hộ / bác bỏ khi có bằng chứng – tránh dồn kết luận vào nguồn gần nhất.")
        ForEach(d.view?.hypotheses ?? []) { h in
            Card {
                HStack(alignment: .top) {
                    Text(h.text).font(.subheadline.weight(.medium))
                    Spacer()
                    Badge(text: h.statusText ?? Labels.of(Labels.hypStatus, h.status), color: hypColor(h.status))
                }
                if let t = h.test, !t.isEmpty { Text(verbatim: "Kiểm chứng: " + t).font(.caption).foregroundStyle(.secondary) }
                ForEach(h.basis ?? [], id: \.self) { b in Text(verbatim: "Cơ sở: " + b).font(.caption2).foregroundStyle(.tertiary) }
                ForEach(h.notes ?? [], id: \.self) { n in
                    Text(verbatim: (n.side == "phan_bac" ? "✗ " : "✓ ") + n.text + " · " + Fmt.day(n.at)).font(.caption)
                        .foregroundStyle(n.side == "phan_bac" ? Theme.high : Theme.low)
                }
                HStack {
                    Menu("Trạng thái") {
                        ForEach(Labels.caseHypOrder, id: \.self) { s in
                            Button(Labels.of(Labels.hypStatus, s)) { Task { await setHyp(h, s) } }
                        }
                    }
                    Spacer()
                    Button("Thêm bằng chứng") { editHyp = h }
                }
                .font(.subheadline)
            }
        }
        Button { addHyp = true } label: { Label("Thêm giả thuyết", systemImage: "plus.circle") }
    }

    func hypColor(_ s: String) -> Color {
        switch s {
        case "ung_ho": return Theme.low
        case "bac_bo": return Theme.unknown
        case "chua_ro": return Theme.mid
        default: return .blue
        }
    }

    // MARK: việc

    @ViewBuilder func tasks(_ d: CaseDetail) -> some View {
        let list = d.view?.tasks ?? []
        Text("\(list.filter { $0.done }.count)/\(list.count) việc đã xong").font(.subheadline).foregroundStyle(.secondary)
        ForEach(list) { t in
            Card {
                HStack(alignment: .top) {
                    Button { Task { await toggleTask(t) } } label: {
                        Image(systemName: t.done ? "checkmark.circle.fill" : "circle").font(.title3)
                            .foregroundStyle(t.done ? Theme.low : Color.secondary)
                    }
                    .buttonStyle(.plain)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(t.t).font(.subheadline.weight(.medium)).strikethrough(t.done)
                        if let h = t.hint, !h.isEmpty { Text(h).font(.caption).foregroundStyle(.secondary) }
                        if let n = t.note { Text(verbatim: "Ghi chú: " + n).font(.caption) }
                        HStack(spacing: 8) {
                            if let a = t.assignee { Label(a, systemImage: "person").font(.caption2) }
                            if let du = t.due { Label("hạn " + Fmt.day(du), systemImage: "calendar").font(.caption2) }
                        }
                        .foregroundStyle(.secondary)
                    }
                    Spacer()
                    Button { editTask = t } label: { Image(systemName: "square.and.pencil") }.buttonStyle(.plain)
                }
            }
        }
        Button { addTask = true } label: { Label("Thêm việc", systemImage: "plus.circle") }
    }

    // MARK: bằng chứng

    @ViewBuilder func evidence(_ d: CaseDetail) -> some View {
        if let ds = d.case.dossier {
            Card("Dòng thời gian (\(ds.timeline.count))") {
                ForEach(ds.timeline, id: \.self) { t in
                    VStack(alignment: .leading, spacing: 2) {
                        if let s = t.url, let u = URL(string: s) {
                            Link(t.title, destination: u).font(.subheadline)
                        } else if let id = t.id {
                            NavigationLink { EventDetailView(eventId: id) } label: { Text(t.title).font(.subheadline).multilineTextAlignment(.leading) }
                        } else {
                            Text(t.title).font(.subheadline)
                        }
                        Text(verbatim: Fmt.day(t.date) + " · " + (t.kinds ?? []).joined(separator: ", ") + " · " + (t.where ?? "")).font(.caption).foregroundStyle(.secondary)
                    }
                }
            }
            if let cands = ds.candidates, !cands.isEmpty {
                Card("Ứng viên vị trí") {
                    ForEach(cands) { c in KV(k: c.label ?? "", v: "điểm " + Fmt.num(c.score ?? 0)) }
                }
            }
        }
        Card("Tài liệu đính kèm (\(d.items.count))") {
            ForEach(d.items) { it in
                VStack(alignment: .leading, spacing: 2) {
                    if let s = it.url, let u = URL(string: s) {
                        Link(it.title ?? s, destination: u).font(.subheadline)
                    } else {
                        Text(it.title ?? it.note ?? it.kind).font(.subheadline)
                    }
                    if let n = it.note, it.title != nil || it.url != nil { Text(n).font(.caption) }
                    if let h = it.sha256 { Text(verbatim: "SHA-256 " + String(h.prefix(16)) + "…").font(.caption2.monospaced()).foregroundStyle(.tertiary) }
                    Text(Fmt.day(it.createdAt ?? it.at, time: true)).font(.caption2).foregroundStyle(.secondary)
                }
            }
            Button { addItem = true } label: { Label("Đính kèm link / ghi chú", systemImage: "paperclip") }
            Text("Link: máy chủ tải và lưu mã băm SHA-256 để chứng minh nội dung lúc đính kèm.").font(.caption2).foregroundStyle(.tertiary)
        }
    }

    // MARK: nhật ký

    @ViewBuilder func log(_ d: CaseDetail) -> some View {
        Card("Nhật ký hồ sơ") {
            ForEach(d.activity.reversed()) { a in
                VStack(alignment: .leading, spacing: 2) {
                    Text(actionText(a)).font(.subheadline)
                    Text(verbatim: Fmt.day(a.at ?? a.createdAt, time: true) + " · " + (a.actor.hasPrefix("dev:") ? "máy này" : a.actor)).font(.caption).foregroundStyle(.secondary)
                }
            }
        }
    }

    func actionText(_ a: CaseActivity) -> String {
        switch a.action {
        case "create": return "Tạo hồ sơ → " + Labels.of(Labels.caseState, a.toState)
        case "state": return Labels.of(Labels.caseState, a.fromState) + " → " + Labels.of(Labels.caseState, a.toState) + ((a.note ?? "").isEmpty ? "" : ": " + (a.note ?? ""))
        case "hypothesis": return "Giả thuyết " + (a.note ?? "")
        case "task": return "Việc " + (a.note ?? "")
        default: return a.action + " " + (a.note ?? "")
        }
    }
}

extension Labels {
    static let caseHypOrder: [String] = ["mo", "ung_ho", "bac_bo", "chua_ro"]
}

struct SamplingMap: View {
    let points: [SamplingPoint]
    var body: some View {
        let first = points.first
        let center = CLLocationCoordinate2D(latitude: first?.lat ?? 10.8, longitude: first?.lon ?? 106.7)
        Map(initialPosition: .region(MKCoordinateRegion(center: center, latitudinalMeters: 9000, longitudinalMeters: 9000))) {
            ForEach(points, id: \.self) { p in
                Marker(p.name, systemImage: "testtube.2", coordinate: CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon))
            }
        }
        .frame(height: 200)
        .clipShape(RoundedRectangle(cornerRadius: 10))
    }
}

struct HypothesisEditView: View {
    let caseId: String
    let hyp: Hypothesis?
    var onDone: (CaseView) -> Void
    @EnvironmentObject var app: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @State private var test = ""
    @State private var note = ""
    @State private var side = "ung_ho"
    @State private var error: String?
    @State private var saving = false

    var body: some View {
        Form {
            if let h = hyp {
                Section("Giả thuyết") { Text(h.text) }
                Section("Bằng chứng mới") {
                    Picker("Loại", selection: $side) {
                        Text("Ủng hộ").tag("ung_ho")
                        Text("Phản bác").tag("phan_bac")
                    }
                    .pickerStyle(.segmented)
                    TextField("Nội dung (vd. BOD5 14 mg/L sát hạ lưu)", text: $note, axis: .vertical)
                }
            } else {
                Section("Giả thuyết mới") {
                    TextField("Nội dung", text: $text, axis: .vertical)
                    TextField("Cách kiểm chứng (tuỳ chọn)", text: $test, axis: .vertical)
                }
            }
            if let e = error { Section { Text(e).foregroundStyle(Theme.high) } }
        }
        .navigationTitle(hyp == nil ? "Thêm giả thuyết" : "Thêm bằng chứng")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                Button("Lưu") { Task { await save() } }.disabled(saving || (hyp == nil ? text.isEmpty : note.isEmpty))
            }
        }
    }

    func save() async {
        saving = true
        defer { saving = false }
        var b: [String: Any] = [:]
        if let h = hyp { b["id"] = h.id; b["note"] = note; b["side"] = side } else { b["text"] = text; if !test.isEmpty { b["test"] = test } }
        do {
            let r = try await app.api.hypothesis(caseId, b)
            onDone(r.view)
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct TaskEditView: View {
    let caseId: String
    let task: CaseTask?
    var onDone: (CaseView) -> Void
    @EnvironmentObject var app: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @State private var note = ""
    @State private var assignee = ""
    @State private var hasDue = false
    @State private var due = Date()
    @State private var error: String?
    @State private var saving = false

    var body: some View {
        Form {
            Section(task == nil ? "Việc mới" : "Việc") {
                if let t = task { Text(t.t) } else { TextField("Nội dung việc", text: $text, axis: .vertical) }
                TextField("Ghi chú", text: $note, axis: .vertical)
                TextField("Người làm", text: $assignee)
                Toggle("Có hạn", isOn: $hasDue)
                if hasDue { DatePicker("Hạn", selection: $due, displayedComponents: .date) }
            }
            if let e = error { Section { Text(e).foregroundStyle(Theme.high) } }
        }
        .navigationTitle(task == nil ? "Thêm việc" : "Sửa việc")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button("Lưu") { Task { await save() } }.disabled(saving || (task == nil && text.isEmpty)) }
        }
        .onAppear {
            if let t = task {
                note = t.note ?? ""
                assignee = t.assignee ?? ""
                if let d = Fmt.date(t.due) { hasDue = true; due = d }
            }
        }
    }

    func save() async {
        saving = true
        defer { saving = false }
        var b: [String: Any] = ["note": note, "assignee": assignee, "due": hasDue ? Fmt.ymd(due) : ""]
        if let t = task { b["k"] = t.k } else { b["text"] = text }
        do {
            let r = try await app.api.task(caseId, b)
            onDone(r.view)
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct CaseItemForm: View {
    let caseId: String
    var onDone: () -> Void
    @EnvironmentObject var app: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var kind = "url"
    @State private var url = ""
    @State private var title = ""
    @State private var note = ""
    @State private var error: String?
    @State private var saving = false

    var body: some View {
        Form {
            Picker("Loại", selection: $kind) {
                Text("Link").tag("url")
                Text("Ghi chú").tag("note")
            }
            .pickerStyle(.segmented)
            if kind == "url" {
                TextField("https://…", text: $url).keyboardType(.URL).textInputAutocapitalization(.never)
                TextField("Tiêu đề (tuỳ chọn)", text: $title)
            }
            TextField("Ghi chú", text: $note, axis: .vertical)
            if let e = error { Text(e).foregroundStyle(Theme.high) }
        }
        .navigationTitle("Đính kèm")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                Button(saving ? "Đang lưu…" : "Lưu") { Task { await save() } }.disabled(saving || (kind == "url" ? url.isEmpty : note.isEmpty))
            }
        }
    }

    func save() async {
        saving = true
        defer { saving = false }
        var b: [String: Any] = ["kind": kind]
        if kind == "url" { b["url"] = url; if !title.isEmpty { b["title"] = title } }
        if !note.isEmpty { b["note"] = note }
        do {
            _ = try await app.api.addItem(caseId, b)
            onDone()
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }
}
