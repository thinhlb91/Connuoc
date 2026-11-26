// Tab "Sự kiện": bảng tin đa nguồn (tin báo đã thu + nhập tay), tìm không dấu, lọc vị trí / loại, xuất CSV, thêm sự kiện.
// Chi tiết: tài liệu gốc (đoạn trích, mã băm), nhãn nguồn gốc, ứng viên vị trí, tin trùng / liên quan, tạo hồ sơ.
import SwiftUI
import MapKit

struct EventsView: View {
    @EnvironmentObject var app: AppModel
    @State private var events: [EventItem] = []
    @State private var total = 0
    @State private var loading = false
    @State private var error: String?
    @State private var search = ""
    @State private var locFilter = ""
    @State private var kindFilter = ""
    @State private var nearMe = false
    @State private var showAdd = false
    @State private var share: SharePayload?

    var query: [String: String] {
        var q: [String: String] = ["limit": "50"]
        if !search.isEmpty { q["q"] = search }
        if !locFilter.isEmpty { q["loc"] = locFilter }
        if !kindFilter.isEmpty { q["kind"] = kindFilter }
        if nearMe, let p = app.location.current {
            q["lat"] = Fmt.coord(p.lat); q["lon"] = Fmt.coord(p.lon); q["km"] = "30"
        }
        return q
    }

    var body: some View {
        List {
            Section {
                filterBar
            }
            if let e = error, events.isEmpty {
                Section { LoadStatus(loading: false, error: e) { Task { await load(reset: true) } } }
            }
            Section(total > 0 ? "\(total) sự kiện" : "") {
                ForEach(events) { e in
                    NavigationLink { EventDetailView(eventId: e.id) } label: { EventRow(e: e) }
                        .onAppear { if e.id == events.last?.id && events.count < total { Task { await load(reset: false) } } }
                }
                if loading { ProgressView().frame(maxWidth: .infinity) }
                if !loading && events.isEmpty && error == nil {
                    Text("Không có sự kiện khớp bộ lọc.").foregroundStyle(.secondary)
                }
            }
        }
        .navigationTitle("Sự kiện")
        .searchable(text: $search, prompt: "Tìm sông, kênh, tỉnh…")
        .onSubmit(of: .search) { Task { await load(reset: true) } }
        .refreshable { await load(reset: true) }
        .task { if events.isEmpty { await load(reset: true) } }
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { showAdd = true } label: { Image(systemName: "plus") }
            }
            ToolbarItem(placement: .topBarLeading) {
                Button { Task { await exportCSV() } } label: { Image(systemName: "square.and.arrow.up") }
            }
        }
        .sheet(isPresented: $showAdd) {
            NavigationStack { EventFormView { _ in Task { await load(reset: true) } } }
        }
        .shareSheet($share)
    }

    var filterBar: some View {
        VStack(alignment: .leading, spacing: 8) {
            Picker("Vị trí", selection: $locFilter) {
                Text("Tất cả").tag("")
                Text("Có vị trí").tag("located")
                Text("Chưa định vị").tag("unlocated")
                Text("Chờ duyệt").tag("review")
            }
            .pickerStyle(.segmented)
            .onChange(of: locFilter) { _, _ in Task { await load(reset: true) } }
            HStack {
                Menu {
                    Button("Mọi loại") { kindFilter = "" }
                    ForEach(Labels.eventKinds, id: \.self) { k in Button(k) { kindFilter = k } }
                } label: {
                    Label(kindFilter.isEmpty ? "Mọi loại" : kindFilter, systemImage: "line.3.horizontal.decrease.circle")
                }
                .onChange(of: kindFilter) { _, _ in Task { await load(reset: true) } }
                Spacer()
                Toggle("Quanh tôi 30 km", isOn: $nearMe)
                    .toggleStyle(.button)
                    .disabled(app.location.current == nil)
                    .onChange(of: nearMe) { _, _ in Task { await load(reset: true) } }
            }
            .font(.subheadline)
        }
    }

    func load(reset: Bool) async {
        if loading { return }
        loading = true
        defer { loading = false }
        var q = query
        q["offset"] = reset ? "0" : String(events.count)
        do {
            let page = try await app.api.events(query: q)
            if reset { events = page.events } else { events.append(contentsOf: page.events) }
            total = page.total
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }

    func exportCSV() async {
        do {
            var q = query
            q.removeValue(forKey: "limit")
            let url = try await app.api.download("/v2/events.csv", q, fileName: "su-kien-con-nuoc.csv")
            share = SharePayload(items: [url])
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct EventDetailView: View {
    let eventId: String
    @EnvironmentObject var app: AppModel
    @State private var d: EventDetail?
    @State private var loading = false
    @State private var error: String?
    @State private var creating = false
    @State private var openCase: CaseRoute?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                LoadStatus(loading: loading && d == nil, error: d == nil ? error : nil) { Task { await load() } }
                if let d = d { content(d) }
            }
            .padding()
        }
        .background(Color(.systemGroupedBackground))
        .navigationTitle("Sự kiện")
        .navigationBarTitleDisplayMode(.inline)
        .task { if d == nil { await load() } }
        .navigationDestination(item: $openCase) { r in CaseDetailView(caseId: r.id) }
    }

    func load() async {
        loading = true
        defer { loading = false }
        do { d = try await app.api.event(eventId); error = nil } catch { self.error = error.localizedDescription }
    }

    @ViewBuilder func content(_ d: EventDetail) -> some View {
        let e = d.event
        VStack(alignment: .leading, spacing: 8) {
            Text(e.title).font(.title3.weight(.semibold))
            HStack(spacing: 6) {
                Text(Fmt.day(e.date)).font(.subheadline).foregroundStyle(.secondary)
                if let p = e.province { Text(verbatim: "· " + p).font(.subheadline).foregroundStyle(.secondary) }
            }
            HStack(spacing: 6) {
                if !e.kindsText.isEmpty { Badge(text: e.kindsText, color: e.serious ? Theme.high : Theme.mid) }
                EvidenceBadge(state: e.status)
                Badge(text: Labels.of(Labels.extract, e.extract), color: .blue)
            }
        }
        Card("Nguồn gốc") {
            KV(k: "Loại nguồn", v: d.provenance?.sourceType == "bao_chi" ? "Tin báo chí" : "Không rõ / nhập tay")
            KV(k: "Nhãn bằng chứng", v: Labels.of(Labels.evidence, e.status))
            KV(k: "Vị trí", v: d.provenance?.locationLabel ?? Labels.of(Labels.locStatus, e.locStatus))
            if let w = d.water { KV(k: "Vùng nước nêu trong tin", v: w) }
            ForEach(d.documents) { doc in
                DocumentRow(doc: doc)
            }
            if d.documents.isEmpty { Text("Chưa có tài liệu gốc.").font(.subheadline).foregroundStyle(.secondary) }
        }
        if let lat = e.lat, let lon = e.lon {
            Card("Vị trí") {
                MiniMap(point: GeoPoint(lat: lat, lon: lon, name: e.placeText ?? e.title))
                HStack {
                    Text("\(Fmt.coord(lat)), \(Fmt.coord(lon))").font(.caption.monospaced()).foregroundStyle(.secondary)
                    Spacer()
                    Button("Mở trên bản đồ") { app.showOnMap(GeoPoint(lat: lat, lon: lon, name: e.title)) }.font(.subheadline)
                }
                if e.locStatus == "auto" {
                    Text("Vị trí do hệ thống / người nhập suy ra – chưa được người duyệt xác nhận.").font(.caption).foregroundStyle(Theme.mid)
                }
            }
        }
        if !d.candidates.isEmpty {
            Card("Ứng viên vị trí (\(d.candidates.count))") {
                ForEach(d.candidates) { c in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(c.label ?? "Ứng viên").font(.subheadline)
                        Text("điểm \(Fmt.num(c.score ?? 0)) · \((c.why ?? []).joined(separator: ", "))").font(.caption).foregroundStyle(.secondary)
                    }
                }
                Text("Người duyệt chọn ứng viên đúng ở mục Thêm → Duyệt.").font(.caption).foregroundStyle(.secondary)
            }
        }
        Card("Hồ sơ") {
            ForEach(d.cases) { c in
                Button { openCase = CaseRoute(id: c.id) } label: {
                    HStack {
                        Badge(text: Labels.of(Labels.caseState, c.state), color: Theme.caseState(c.state))
                        Text(c.title).font(.subheadline).lineLimit(1)
                        Spacer()
                        Image(systemName: "chevron.right").foregroundStyle(.tertiary)
                    }
                }
            }
            Button {
                Task { await createCase() }
            } label: {
                Label(creating ? "Đang dựng hồ sơ…" : "Tạo hồ sơ từ sự kiện này", systemImage: "folder.badge.plus")
            }
            .buttonStyle(.borderedProminent)
            .disabled(creating)
            Text("Hồ sơ tự dựng: dòng thời gian, nguồn phía trên, đối tượng phía dưới, giả thuyết cạnh tranh, điểm lấy mẫu, điều chưa biết.")
                .font(.caption).foregroundStyle(.secondary)
            if let err = error, self.d != nil { Text(err).font(.caption).foregroundStyle(Theme.high) }
        }
        if !d.duplicates.isEmpty {
            Card("Có thể cùng sự cố (\(d.duplicates.count))") {
                ForEach(d.duplicates) { x in
                    NavigationLink { EventDetailView(eventId: x.id) } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            EventRow(e: x)
                            if let t = x.levelText { Text(t).font(.caption2).foregroundStyle(Theme.mid) }
                        }
                    }
                }
            }
        }
        if !d.related.isEmpty {
            Card("Sự kiện khác trong 5 km") {
                ForEach(d.related) { x in
                    NavigationLink { EventDetailView(eventId: x.id) } label: { EventRow(e: x) }
                }
            }
        }
    }

    func createCase() async {
        creating = true
        defer { creating = false }
        do {
            let r = try await app.api.createCase(eventId: eventId)
            openCase = CaseRoute(id: r.case.id)
            await load()
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct CaseRoute: Identifiable, Hashable {
    let id: String
}

struct DocumentRow: View {
    let doc: DocumentItem
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if let u = URL(string: doc.url) {
                Link(destination: u) {
                    Label(doc.title ?? doc.url, systemImage: "link").font(.subheadline).lineLimit(2)
                }
            }
            Text([doc.publisher, doc.publishedAt.map { Fmt.day($0) }].compactMap { $0 }.joined(separator: " · "))
                .font(.caption).foregroundStyle(.secondary)
            if let ex = doc.excerpt, !ex.isEmpty {
                Text(verbatim: "“" + ex + "”").font(.caption).italic().foregroundStyle(.secondary)
            }
            if let h = doc.sha256 {
                Text(verbatim: "SHA-256 " + String(h.prefix(16)) + "…").font(.caption2.monospaced()).foregroundStyle(.tertiary)
            }
        }
        .padding(.vertical, 4)
    }
}

struct MiniMap: View {
    let point: GeoPoint
    var body: some View {
        Map(initialPosition: .region(MKCoordinateRegion(center: point.coordinate, latitudinalMeters: 3000, longitudinalMeters: 3000)), interactionModes: []) {
            Marker(point.name.isEmpty ? "Điểm" : point.name, coordinate: point.coordinate)
        }
        .frame(height: 160)
        .clipShape(RoundedRectangle(cornerRadius: 10))
    }
}

/// Thêm sự kiện nhập tay (tin trên mạng xã hội, phản ánh, tài liệu) – máy chủ báo tin trùng
struct EventFormView: View {
    var onDone: (EventItem) -> Void
    @EnvironmentObject var app: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var title = ""
    @State private var date = Date()
    @State private var kinds: Set<String> = []
    @State private var url = ""
    @State private var publisher = ""
    @State private var province = ""
    @State private var place = ""
    @State private var note = ""
    @State private var useLocation = false
    @State private var lat = ""
    @State private var lon = ""
    @State private var saving = false
    @State private var error: String?
    @State private var result: EventCreateResult?

    var body: some View {
        Form {
            Section("Sự kiện") {
                TextField("Tiêu đề (vd. Cá chết trắng kênh X)", text: $title, axis: .vertical)
                DatePicker("Ngày xảy ra", selection: $date, in: ...Date(), displayedComponents: .date)
                ForEach(Labels.eventKinds, id: \.self) { k in
                    Button {
                        if kinds.contains(k) { kinds.remove(k) } else { kinds.insert(k) }
                    } label: {
                        HStack {
                            Text(k).foregroundStyle(.primary)
                            Spacer()
                            if kinds.contains(k) { Image(systemName: "checkmark") }
                        }
                    }
                }
            }
            Section("Nguồn") {
                TextField("Link bài gốc / tài liệu (https://…)", text: $url).keyboardType(.URL).textInputAutocapitalization(.never)
                TextField("Nhà xuất bản / người phản ánh", text: $publisher)
                TextField("Ghi chú / đoạn trích (≤ 300 ký tự)", text: $note, axis: .vertical)
            }
            Section("Nơi xảy ra") {
                TextField("Tên sông, kênh, hồ…", text: $place)
                TextField("Tỉnh / thành", text: $province)
                Toggle("Gắn toạ độ", isOn: $useLocation)
                if useLocation {
                    TextField("Vĩ độ (vd 10.8264)", text: $lat).keyboardType(.decimalPad)
                    TextField("Kinh độ (vd 106.6292)", text: $lon).keyboardType(.decimalPad)
                    if let p = app.location.current {
                        Button("Dùng vị trí hiện tại") { lat = Fmt.coord(p.lat); lon = Fmt.coord(p.lon) }
                    }
                    Text("Toạ độ người nhập được đánh dấu \"suy luận\" cho tới khi người duyệt xác nhận.").font(.caption).foregroundStyle(.secondary)
                }
            }
            if let e = error { Section { Text(e).foregroundStyle(Theme.high) } }
            if let r = result {
                Section("Đã thêm") {
                    Text(r.note ?? "Đã lưu sự kiện.").font(.subheadline)
                    if !r.duplicates.isEmpty {
                        Text("Có \(r.duplicates.count) sự kiện có thể cùng sự cố:").font(.subheadline).foregroundStyle(Theme.mid)
                        ForEach(r.duplicates) { x in Text(verbatim: "• " + x.title).font(.caption) }
                    }
                    Button("Xong") { dismiss() }
                }
            }
        }
        .navigationTitle("Thêm sự kiện")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                Button(saving ? "Đang lưu…" : "Lưu") { Task { await save() } }
                    .disabled(saving || title.count < 8 || result != nil)
            }
        }
    }

    func save() async {
        saving = true
        defer { saving = false }
        var b: [String: Any] = ["title": title, "occurred_on": Fmt.ymd(date), "kinds": Array(kinds)]
        if !url.isEmpty { b["url"] = url }
        if !publisher.isEmpty { b["publisher"] = publisher }
        if !province.isEmpty { b["province"] = province }
        if !place.isEmpty { b["place_text"] = place }
        if !note.isEmpty { b["note"] = note }
        if useLocation {
            let la = Double(lat.replacingOccurrences(of: ",", with: ".")) ?? 0
            let lo = Double(lon.replacingOccurrences(of: ",", with: ".")) ?? 0
            b["lat"] = la
            b["lon"] = lo
        }
        do {
            let r = try await app.api.createEvent(b)
            result = r
            error = nil
            onDone(r.event)
        } catch {
            self.error = error.localizedDescription
        }
    }
}
