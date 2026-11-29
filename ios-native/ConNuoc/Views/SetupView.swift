import SwiftUI

/// Chọn loại nước, loài cá theo dõi, cách câu.
struct SetupView: View {
    @Environment(AppState.self) private var app
    @Environment(\.dismiss) private var dismiss
    @State private var q = ""
    @State private var info: String?

    var body: some View {
        @Bindable var app = app
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    section("Loại nước") {
                        HStack(spacing: 8) {
                            ForEach(app.catalog?.waters ?? []) { w in
                                let on = app.water == w.key
                                Button { app.setWater(w.key) } label: {
                                    VStack(spacing: 4) {
                                        Text(w.icon).font(.title2)
                                        Text(w.name).font(.subheadline.bold())
                                        Text(w.desc).font(.caption2).opacity(0.8).multilineTextAlignment(.center)
                                    }
                                    .foregroundStyle(on ? Theme.bg : Theme.text)
                                    .frame(maxWidth: .infinity).padding(.vertical, 12).padding(.horizontal, 4)
                                    .background(on ? Theme.teal : Theme.card, in: RoundedRectangle(cornerRadius: 16))
                                }.buttonStyle(PressStyle())
                            }
                        }
                    }
                    section("Loài cá") {
                        let all = (app.catalog?.fish ?? []).filter { $0.waters.contains(app.water) }
                        Text("\(all.count) loài · \(app.fish.isEmpty ? "không bắt buộc" : "đã chọn \(app.fish.count)")").font(.caption).foregroundStyle(Theme.mute)
                        TextField("Tìm loài…", text: $q)
                            .padding(10).background(Theme.card, in: RoundedRectangle(cornerRadius: 12))
                        FlowLayout {
                            ForEach(fishes) { f in
                                let on = app.fish.contains(f.key)
                                Button {
                                    if on { app.fish.removeAll { $0 == f.key } } else { app.fish.append(f.key) }
                                } label: {
                                    HStack(spacing: 6) {
                                        FishThumb(key: f.key, size: 32)
                                        Text(f.name).font(.subheadline.weight(.semibold))
                                        Image(systemName: "info.circle").font(.caption).onTapGesture { info = f.key }
                                    }
                                    .padding(.leading, 4).padding(.trailing, 10).padding(.vertical, 4)
                                    .foregroundStyle(on ? Theme.bg : Theme.text)
                                    .background(on ? Theme.teal : Theme.card2, in: Capsule())
                                }
                                .buttonStyle(PressStyle())
                                .sensoryFeedback(.selection, trigger: on)
                            }
                        }
                        Text("Danh sách loài theo vùng nước do Con Nước tổng hợp. Bấm ⓘ ở mỗi loài để xem tên khoa học và nguồn kiểm chứng. Sau khi chọn vị trí, app sẽ cho biết loài nào thực sự được ghi nhận ở đó.")
                            .font(.caption2).foregroundStyle(Theme.mute)
                    }
                    section("Cách câu của bạn") {
                        let rec = Set(app.fish.flatMap { app.fishByKey[$0]?.methods ?? [] })
                        FlowLayout {
                            ForEach((app.catalog?.methods ?? []).filter { $0.waters.contains(app.water) }) { m in
                                Chip(text: (rec.contains(m.key) ? "● " : "") + m.name, on: app.methods.contains(m.key)) {
                                    if app.methods.contains(m.key) { app.methods.removeAll { $0 == m.key } } else { app.methods.append(m.key) }
                                }
                            }
                        }
                        if !rec.isEmpty { Text("● = hợp với loài bạn chọn").font(.caption2).foregroundStyle(Theme.mute) }
                    }
                }
                .padding(16)
            }
            .background(Theme.bg.ignoresSafeArea())
            .sheet(item: $info) { k in NavigationStack { FishDetailView(key: k).closeButton() } }
            .navigationTitle("Thiết lập")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Xong") { dismiss(); Task { await app.applySetup() } }.bold()
                }
            }
        }
    }

    private var fishes: [Fish] {
        let all = (app.catalog?.fish ?? []).filter { $0.waters.contains(app.water) }
        let s = q.trimmingCharacters(in: .whitespaces).lowercased()
        return all.filter { s.isEmpty || app.fish.contains($0.key) || $0.name.lowercased().contains(s) }
            .sorted { (app.fish.contains($0.key) ? 0 : 1, $0.name) < (app.fish.contains($1.key) ? 0 : 1, $1.name) }
    }

    private func section<C: View>(_ t: String, @ViewBuilder _ c: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(t).font(.headline).foregroundStyle(Theme.text)
            c()
        }
    }
}

/// Chọn vị trí – theo thứ tự người câu hay dùng nhất:
/// 1) Theo vị trí của tôi (tự đổi khi đi chỗ khác)  2) Gần đây (1 chạm)  3) Điểm câu gần bạn  4) Dán toạ độ / link Maps.
struct PlacePickerView: View {
    @Environment(AppState.self) private var app
    @Environment(\.dismiss) private var dismiss
    @State private var q = ""
    @State private var coord = ""
    @State private var err: String?

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Button { Task { dismiss(); if !(await app.useGPS()) { app.message = "Không lấy được vị trí. Bật quyền Vị trí cho Con Nước trong Cài đặt." } } } label: {
                        HStack(spacing: 12) {
                            Image(systemName: "location.fill").foregroundStyle(Theme.teal).frame(width: 24)
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Theo vị trí của tôi").foregroundStyle(Theme.text).bold()
                                Text(app.me.map { "Đang ở \($0.name) · tự đổi khi bạn đi chỗ khác" } ?? "Tự đổi dự báo khi bạn đi chỗ khác")
                                    .font(.caption).foregroundStyle(Theme.mute)
                            }
                            Spacer()
                            if app.place?.follows == true { Image(systemName: "checkmark").foregroundStyle(Theme.teal) }
                        }
                    }
                    if LocationService.shared.denied {
                        Text("Quyền vị trí đang tắt – vào Cài đặt > Con Nước > Vị trí để bật.").font(.caption).foregroundStyle(Theme.coral)
                    }
                }
                if q.isEmpty, !app.favorites.isEmpty {
                    Section {
                        ForEach(app.favorites, id: \.self) { p in
                            Button { pick(p) } label: { row("⭐ " + p.name, sub: p.src, lat: p.lat, lon: p.lon, on: isCurrent(p)) }
                                .swipeActions { Button("Bỏ ⭐", role: .destructive) { app.toggleFavorite(p) } }
                        }
                        .onMove { app.favorites.move(fromOffsets: $0, toOffset: $1) }
                    } header: { Text("Bãi yêu thích") } footer: {
                        Text("Vuốt ngang tên bãi trên màn Dự báo để đổi nhanh giữa Vị trí của tôi và các bãi ⭐. Giữ & kéo để sắp xếp.")
                    }
                }
                if q.isEmpty, !recents.isEmpty {
                    Section("Gần đây") {
                        ForEach(recents, id: \.self) { p in
                            Button { pick(p) } label: { row(p.name, sub: p.src == "GPS" ? "📍 Vị trí đã đo" : p.src, lat: p.lat, lon: p.lon, on: p == app.place) }
                                .swipeActions { Button("Xoá", role: .destructive) { app.forget(p) } }
                                .swipeActions(edge: .leading) { Button("⭐ Lưu") { app.toggleFavorite(p) }.tint(Theme.sun) }
                        }
                    }
                }
                Section(q.isEmpty ? "Điểm câu gần bạn" : "Điểm câu (\(spots.count))") {
                    ForEach(spots) { s in
                        Button {
                            if app.water != s.water { app.setWater(s.water) }
                            pick(Place(lat: s.lat, lon: s.lon, name: s.name, src: s.kind))
                        } label: { row((app.isFavorite(Place(lat: s.lat, lon: s.lon, name: s.name, src: s.kind)) ? "⭐ " : "") + s.name, sub: "\(app.waterIcon(s.water)) \(s.kind)", lat: s.lat, lon: s.lon, on: false) }
                        .swipeActions(edge: .leading) {
                            Button("⭐") { app.toggleFavorite(Place(lat: s.lat, lon: s.lon, name: s.name, src: s.kind)) }.tint(Theme.sun)
                        }
                    }
                }
                Section {
                    HStack {
                        TextField("10.346, 107.084 hoặc link Google Maps", text: $coord).keyboardType(.numbersAndPunctuation).autocorrectionDisabled()
                        Button("Đi") { go() }.bold()
                    }
                    if let err { Text(err).font(.caption).foregroundStyle(Theme.coral) }
                } header: { Text("Toạ độ hoặc link Google Maps") } footer: {
                    Text("Chọn điểm câu hoặc dán toạ độ = ghim điểm đó (xem trước nơi sắp đi). Khi bạn ở xa, app sẽ hỏi có muốn xem dự báo tại chỗ đang đứng không.")
                }
            }
            .scrollContentBackground(.hidden)
            .background(Theme.bg.ignoresSafeArea())
            .searchable(text: $q, prompt: "Tìm điểm câu, tỉnh, loài cá…")
            .navigationTitle("Bạn câu ở đâu?")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Đóng") { dismiss() } } }
            .task { await app.locateMe() }
        }
    }

    private func row(_ name: String, sub: String, lat: Double, lon: Double, on: Bool) -> some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(name).foregroundStyle(Theme.text).lineLimit(1)
                Text(sub).font(.caption).foregroundStyle(Theme.mute).lineLimit(1)
            }
            Spacer()
            if on { Image(systemName: "checkmark").foregroundStyle(Theme.teal) }
            else if let km = app.kmFromMe(lat, lon) { Text(Fmt.km(km)).font(.caption.monospacedDigit()).foregroundStyle(Theme.mute) }
        }
    }

    private func pick(_ p: Place) {
        dismiss()
        Task { await app.setPlace(p) }
    }

    /// Gần đây, bỏ bản GPS cũ (đã có dòng "Theo vị trí của tôi" ở trên) và bãi đã ⭐ (đã có mục riêng)
    private var recents: [Place] { app.recents.filter { (!$0.follows || $0 == app.place) && !app.isFavorite($0) } }

    private func isCurrent(_ p: Place) -> Bool {
        guard let c = app.place, !c.follows else { return false }
        return distKm(c.lat, c.lon, p.lat, p.lon) < 0.5
    }

    private var spots: [Spot] {
        let s = q.trimmingCharacters(in: .whitespaces).lowercased()
        var list = app.spots
        if !s.isEmpty {
            list = list.filter { sp in
                (sp.name + " " + sp.kind + " " + sp.fish.map(app.fishName).joined(separator: " ")).lowercased().contains(s)
            }
        } else {
            // chưa gõ gì: điểm câu có sẵn (biên soạn), gần chỗ bạn ĐANG ĐỨNG nhất (không có GPS thì gần điểm đang xem)
            let ref = app.me ?? app.place
            list = list.filter { !$0.community }
            if let ref { list.sort { distKm(ref.lat, ref.lon, $0.lat, $0.lon) < distKm(ref.lat, ref.lon, $1.lat, $1.lon) } }
        }
        return Array(list.prefix(s.isEmpty ? 40 : 200))
    }

    private func go() {
        let pats = [#"@(-?\d+\.\d+),\s*(-?\d+\.\d+)"#, #"[?&](?:q|ll|query|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)"#, #"(-?\d{1,2}\.\d+)[,\s]+(-?\d{1,3}\.\d+)"#]
        for p in pats {
            if let r = coord.range(of: p, options: .regularExpression) {
                let nums = coord[r].split(whereSeparator: { !"-0123456789.".contains($0) }).compactMap { Double($0) }
                if nums.count >= 2, abs(nums[0]) <= 90, abs(nums[1]) <= 180 {
                    dismiss()
                    let (lat, lon) = (nums[0], nums[1])
                    Task {
                        let name = await LocationService.placeName(lat: lat, lon: lon) ?? "Điểm đã nhập"
                        await app.setPlace(Place(lat: lat, lon: lon, name: name, src: "Toạ độ nhập tay"))
                    }
                    return
                }
            }
        }
        err = "Không đọc được toạ độ. Ví dụ: 10.346, 107.084"
    }
}
