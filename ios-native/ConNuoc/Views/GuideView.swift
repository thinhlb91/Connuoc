import SwiftUI

struct GuideView: View {
    @Environment(AppState.self) private var app
    @State private var q = ""
    @State private var water = "all"
    @AppStorage("guideTab") private var tab = "fish"
    @State private var cards: [String: [GuideCard]] = [:]
    @State private var credits: [PhotoCredit] = []

    private let tabs = [("fish", "Loài cá"), ("method", "Kỹ thuật câu"), ("law", "Luật & an toàn"), ("conn", "Con nước"), ("photo", "Nguồn ảnh")]

    var body: some View {
        NavigationStack {
            List {
                switch tab {
                case "fish": fishList
                case "photo": photoList
                default: cardList(cards[tab] ?? [])
                }
                about
            }
            .listStyle(.insetGrouped)
            .listSectionSpacing(14)
            .scrollContentBackground(.hidden)
            .scrollDismissesKeyboard(.immediately)
            // thanh lọc ghim trên cùng (không đặt trong List – tránh khoảng trống lớn giữa các hàng chip)
            .safeAreaInset(edge: .top, spacing: 0) { filterBar }
            .background(Theme.bg.ignoresSafeArea())
            .navigationTitle("Cẩm nang")
            .navigationBarTitleDisplayMode(.inline)
            .navigationDestination(for: String.self) { k in FishDetailView(key: k) }
            .task(id: tab) {
                if tab == "photo" { if credits.isEmpty { credits = await Engine.shared.photoCredits() } }
                else if tab != "fish" && cards[tab] == nil { cards[tab] = await Engine.shared.guide(tab) }
            }
        }
    }

    /// Mục + (ở tab Loài cá) ô tìm & lọc theo loại nước.
    private var filterBar: some View {
        VStack(alignment: .leading, spacing: 10) {
            ScrollView(.horizontal) {
                HStack(spacing: 6) { ForEach(tabs, id: \.0) { t in Chip(text: t.1, on: tab == t.0) { tab = t.0 } } }
                    .padding(.horizontal, 16)
            }
            .scrollIndicators(.hidden)
            if tab == "fish" {
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass").foregroundStyle(Theme.mute)
                    TextField("Tìm loài cá", text: $q).textInputAutocapitalization(.never).autocorrectionDisabled().submitLabel(.search)
                    if !q.isEmpty { Button { q = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.mute) } }
                }
                .padding(.horizontal, 12).padding(.vertical, 10)
                .background(Theme.card2, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .padding(.horizontal, 16)
                ScrollView(.horizontal) {
                    HStack(spacing: 6) {
                        Chip(text: "Tất cả", on: water == "all") { water = "all" }
                        ForEach(app.catalog?.waters ?? []) { w in Chip(text: "\(w.icon) \(w.name)", on: water == w.key) { water = w.key } }
                    }
                    .padding(.horizontal, 16)
                }
                .scrollIndicators(.hidden)
            }
        }
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity)
        .background(Theme.bg)
        .overlay(alignment: .bottom) { Rectangle().fill(Theme.line).frame(height: 0.5) }
    }

    @ViewBuilder private func cardList(_ cs: [GuideCard]) -> some View {
        if cs.isEmpty { ForEach(0..<3, id: \.self) { _ in SkeletonCard().listRowBackground(Theme.card) } }
        ForEach(cs) { c in
            VStack(alignment: .leading, spacing: 6) {
                Text(c.title).font(.headline)
                ForEach(c.items, id: \.self) { it in
                    if let k = it.k { (Text(k + ": ").bold().foregroundColor(Theme.teal) + Text(it.v)).font(.subheadline) }
                    else { Text(it.v).font(.subheadline) }
                }
            }
            .padding(.vertical, 4)
            .listRowBackground(Theme.card)
        }
        if tab == "law" {
            Text("Thông tin tóm tắt để tham khảo, không thay thế văn bản pháp luật. Văn bản: Luật Thuỷ sản 2017; Nghị định 26/2019, 37/2024, 38/2024, 309/2025; Thông tư 01/2022/TT-BNNPTNT. Quy định có thể thay đổi – kiểm tra tại thuvienphapluat.vn hoặc cơ quan thuỷ sản địa phương.")
                .font(.caption).foregroundStyle(Theme.mute).listRowBackground(Color.clear)
        }
    }

    @ViewBuilder private var photoList: some View {
        Section {
            Text("Ảnh các loài lấy từ iNaturalist và Wikimedia Commons, chỉ dùng ảnh có giấy phép tự do (CC BY, CC BY-SA, CC BY-NC, public domain). Tác giả & giấy phép từng ảnh:").font(.subheadline)
        }.listRowBackground(Theme.card)
        if credits.isEmpty { ForEach(0..<4, id: \.self) { _ in SkeletonCard(lines: 1).listRowBackground(Theme.card) } }
        ForEach(credits) { c in
            HStack(spacing: 10) {
                FishThumb(key: c.key, size: 44)
                VStack(alignment: .leading, spacing: 2) {
                    Text(c.name).font(.subheadline.bold())
                    if let a = c.artist {
                        let line = "\(a) · \(c.license ?? "") · \(c.source ?? "")"
                        if let p = c.page.flatMap(URL.init(string:)) { Link(line, destination: p).font(.caption2) } else { Text(line).font(.caption2).foregroundStyle(Theme.mute) }
                    } else { Text("Chưa có ảnh").font(.caption2).foregroundStyle(Theme.mute) }
                }
            }.listRowBackground(Theme.card)
        }
    }

    @ViewBuilder private var fishList: some View {
        let list = (app.catalog?.fish ?? [])
            .filter { (water == "all" || $0.waters.contains(water)) && (q.isEmpty || $0.name.lowercased().contains(q.lowercased())) }
            .sorted { (app.fish.contains($0.key) ? 0 : 1, $0.name) < (app.fish.contains($1.key) ? 0 : 1, $1.name) }
        Section("\(list.count) loài") {
            ForEach(list) { f in
                VStack(alignment: .leading, spacing: 6) {
                    FishHero(key: f.key, linkCredit: false)
                    HStack {
                        Text(f.name).font(.headline).foregroundStyle(Theme.text)
                        if app.fish.contains(f.key) { Image(systemName: "star.fill").font(.caption).foregroundStyle(Theme.sun) }
                        Spacer()
                        Text(f.waters.map { app.waterIcon($0) }.joined(separator: " ")).font(.caption).foregroundStyle(Theme.mute)
                    }
                    Text("\(f.size) · \(f.season)").font(.caption).foregroundStyle(Theme.mute)
                    (Text("Mồi: ").bold() + Text(f.bait)).font(.caption)
                    (Text("Cách câu: ").bold() + Text(f.methods.compactMap { m in app.catalog?.methods.first { $0.key == m }?.name }.joined(separator: ", "))).font(.caption)
                    (Text("Vị trí: ").bold() + Text(f.where)).font(.caption)
                    if let t = f.tide { (Text("Con nước: ").bold() + Text(t)).font(.caption) }
                }
                .padding(.vertical, 4)
                .contentShape(Rectangle())
                // liên kết ẩn: cả thẻ bấm được, không có mũi tên chen cạnh ảnh
                .background(NavigationLink(value: f.key) { EmptyView() }.opacity(0))
                .listRowBackground(Theme.card)
            }
        }
    }

    @ViewBuilder private var about: some View {
        Section("Cách app tính chỉ số cá ăn") {
            Text("Mỗi giờ, app so tập tính của từng loài với: giờ solunar, ánh sáng (bình minh, hoàng hôn, đêm, nắng gắt, âm u), pha trăng, thuỷ triều (nước lên/rút/đứng, tốc độ chảy), mưa, gió, xu hướng áp suất 3 giờ, nhiệt độ nước. Tổng điểm là chỉ số 0–100 kèm lý do – để so giờ/ngày tốt hơn hay kém hơn, không phải xác suất câu được. Đối chiếu với ~21.800 pha bắt thật: hiệu chỉnh giờ ăn theo loài có ích một chút; giờ solunar và pha trăng chưa thấy tác dụng đo được; mưa, gió, áp suất chưa kiểm chứng. Đây là ước tính, không phải đảm bảo – hãy kết hợp với kinh nghiệm của chính bạn.")
                .font(.subheadline)
        }.listRowBackground(Theme.card)
        Section("Quyền riêng tư & dữ liệu") {
            Text("Con Nước là công cụ dự báo: không có tài khoản, không lưu nhật ký hay ảnh của bạn. Vị trí chỉ dùng để tính dự báo và lưu tạm trên máy (cùng bản dự báo gần nhất để xem khi mất sóng). Không quảng cáo, không theo dõi.").font(.subheadline)
            NavigationLink("Chính sách quyền riêng tư") { PrivacyView() }
        }.listRowBackground(Theme.card)
        Section("Lớp bằng chứng (thử nghiệm)") {
            Text("Công cụ cho người theo dõi ô nhiễm: đánh giá nhiều chiều tại vị trí đang xem, sự kiện quanh đây → hồ sơ sự cố, duyệt vị trí tin, theo dõi điểm, nộp số đo. Cần khoá API.").font(.subheadline)
            NavigationLink("Mở công cụ") { EvidenceView(place: app.place) }
        }.listRowBackground(Theme.card)
        Section("Nguồn dữ liệu") {
            Text("Thời tiết & biển: Open-Meteo. Thuỷ triều: Open-Meteo + bản tin KTTV Quốc gia. Bản đồ: Apple Maps; sông, kênh: OpenFreeMap / OpenStreetMap. Ghi nhận cá: iNaturalist, GBIF, OBIS, khảo sát khoa học, lưu vực (Tedesco 2017). Ô nhiễm: tin báo chí (CSDL Con Nước); độ mặn: KTTV. Ảnh loài: iNaturalist, Wikimedia Commons. Mặt trời, mặt trăng, âm lịch, solunar tính tại máy.").font(.caption).foregroundStyle(Theme.mute)
        }.listRowBackground(Theme.card)
    }
}

struct FishDetailView: View {
    @Environment(AppState.self) private var app
    @Environment(\.dismiss) private var dismiss
    let key: String
    @State private var d: FishDetail?
    @State private var card: FishCardInfo?

    var body: some View {
        ScrollView {
            if let d {
                VStack(alignment: .leading, spacing: 12) {
                    FishHero(key: key)
                    if let sci = d.sci { Text(sci).italic().font(.subheadline).foregroundStyle(Theme.mute) }
                    FlowLayout {
                        ForEach(d.waters, id: \.self) { tag($0) }
                        tag("📏 \(d.size)")
                        if let t = d.time { tag("🕐 \(t)") }
                        tag("🌡️ \(Int(d.tempMin))–\(Int(d.tempMax))°C")
                    }
                    if let feed = d.feed {
                        Card(title: "🍽️ Tập tính ăn") {
                            Text(feed).font(.subheadline)
                            if let diet = d.diet { kv("Thức ăn tự nhiên", diet) }
                            kv("Kiểu kiếm ăn", d.predator ? "Săn mồi chủ động (cá dữ) – mồi sống, mồi giả hiệu quả" : "Ăn tạp / ăn lọc / ăn thực vật – mồi tự nhiên, thính, cám hiệu quả")
                            kv("Mùa", d.season)
                        }
                    }
                    if let c = card, !c.lines.isEmpty {
                        Card(title: "🌦️ Phản ứng với môi trường") {
                            ForEach(c.lines, id: \.self) { l in kv(l.k ?? "", l.v) }
                        }
                    }
                    if let b = d.bite {
                        Card(title: "🎣 \(b.icon) \(b.name)") {
                            Text(b.desc).font(.subheadline)
                            ForEach(b.signals, id: \.self) { s in kv(s.method, s.text) }
                            if let n = b.note { Text("💡 \(n)").font(.subheadline).foregroundStyle(Theme.sun) }
                        }
                    }
                    if !d.layers.isEmpty {
                        Card(title: "🌊 Tầng nước") {
                            ForEach(d.layers, id: \.self) { l in kv("\(l.icon) \(l.name)\(l.usual ? " (thường ở)" : "")", l.range) }
                        }
                    }
                    Card(title: "🪝 Mồi & cách câu") {
                        kv("Mồi", d.bait)
                        ForEach(d.methods, id: \.self) { m in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(m.name + (app.methods.contains(m.key) ? " ✅" : "")).font(.subheadline.bold())
                                Text(m.how).font(.subheadline)
                                Text("Đồ nghề: \(m.gear)").font(.caption).foregroundStyle(Theme.mute)
                            }
                        }
                        kv("Vị trí", d.where)
                        if let t = d.tide { kv("Con nước", t) }
                    }
                    if !d.spots.isEmpty {
                        Card(title: "📍 Điểm câu tiêu biểu (\(d.spots.count))") {
                            FlowLayout { ForEach(d.spots) { s in tag(s.name) } }
                        }
                    }
                    let tracked = app.fish.contains(key)
                    PrimaryButton(title: tracked ? "Bỏ khỏi danh sách theo dõi" : "＋ Theo dõi dự báo loài này", ghost: tracked) {
                        if tracked { app.fish.removeAll { $0 == key } } else { app.fish.append(key) }
                        Task { await app.recompute() }
                    }
                    Text("Nguồn: tập tính, mồi, cách câu do Con Nước tổng hợp từ kinh nghiệm câu phổ biến ở Việt Nam.\(d.links.map { $0.isEmpty ? "" : " Tên khoa học, phân bố, sinh học: " + $0 + "." } ?? "")").font(.caption2).foregroundStyle(Theme.mute)
                }
                .padding(16)
            } else {
                VStack(spacing: 14) { SkeletonCard(image: true, lines: 2); SkeletonCard(lines: 4); SkeletonCard(lines: 3) }.padding(16)
            }
        }
        .background(Theme.bg.ignoresSafeArea())
        .navigationTitle(d?.name ?? app.fishName(key))
        .navigationBarTitleDisplayMode(.inline)
        .task { d = await Engine.shared.fishDetail(key); card = await Engine.shared.fishCard(key) }
    }

    private func tag(_ s: String) -> some View {
        Text(s).font(.caption.weight(.semibold)).padding(.horizontal, 10).padding(.vertical, 6).background(Theme.card2, in: Capsule())
    }
    private func kv(_ k: String, _ v: String) -> some View {
        (Text(k + ": ").bold() + Text(v)).font(.subheadline)
    }
}
