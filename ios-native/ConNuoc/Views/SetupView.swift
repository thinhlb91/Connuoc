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

/// Chọn vị trí: GPS, điểm câu có sẵn, hoặc dán toạ độ / link Google Maps.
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
                        Label("Dùng vị trí hiện tại (GPS)", systemImage: "location.fill")
                    }
                    if LocationService.shared.denied {
                        Text("Quyền vị trí đang tắt – vào Cài đặt > Con Nước > Vị trí để bật.").font(.caption).foregroundStyle(Theme.coral)
                    }
                }
                Section("Toạ độ hoặc link Google Maps") {
                    HStack {
                        TextField("10.346, 107.084", text: $coord).keyboardType(.numbersAndPunctuation).autocorrectionDisabled()
                        Button("Đi") { go() }.bold()
                    }
                    if let err { Text(err).font(.caption).foregroundStyle(Theme.coral) }
                }
                Section("Điểm câu (\(spots.count))") {
                    ForEach(spots) { s in
                        Button {
                            dismiss()
                            Task {
                                if app.water != s.water { app.setWater(s.water) }
                                await app.setPlace(Place(lat: s.lat, lon: s.lon, name: s.name, src: s.kind))
                            }
                        } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(s.name).foregroundStyle(Theme.text)
                                Text("\(app.waterIcon(s.water)) \(s.kind)").font(.caption).foregroundStyle(Theme.mute)
                            }
                        }
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(Theme.bg.ignoresSafeArea())
            .searchable(text: $q, prompt: "Tìm điểm câu, tỉnh, loài cá…")
            .navigationTitle("Chọn vị trí")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Đóng") { dismiss() } } }
        }
    }

    private var spots: [Spot] {
        let s = q.trimmingCharacters(in: .whitespaces).lowercased()
        var list = app.spots
        if !s.isEmpty {
            list = list.filter { sp in
                (sp.name + " " + sp.kind + " " + sp.fish.map(app.fishName).joined(separator: " ")).lowercased().contains(s)
            }
        } else {
            // chưa gõ gì: điểm câu có sẵn (biên soạn) + điểm gần vị trí hiện tại
            let ref = app.place
            list = list.filter { !$0.community }
            if let ref { list.sort { distKm(ref.lat, ref.lon, $0.lat, $0.lon) < distKm(ref.lat, ref.lon, $1.lat, $1.lon) } }
        }
        return Array(list.prefix(200))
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
