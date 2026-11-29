import SwiftUI
import Charts

struct ForecastView: View {
    @Environment(AppState.self) private var app
    @Binding var tab: Int
    @State private var showSetup = false
    @State private var showPlace = false
    @State private var fishInfo: String?
    @State private var spotOpen: Spot?

    var body: some View {
        NavigationStack {
            ScrollView {
                Group {
                    if app.place == nil {
                        welcome
                    } else if let f = app.forecast {
                        content(f)
                    } else {
                        VStack(spacing: 16) {
                            WaveLoader(height: 80)
                            AIThinking(steps: ["Đang đọc thời tiết, gió, áp suất…", "Đang tính thuỷ triều, con nước…", "Đang tính mặt trời, mặt trăng, solunar…", "Đang chấm giờ cá ăn cho từng loài…"], every: 1.8)
                        }.padding(.horizontal, 16).padding(.top, 60)
                    }
                }
                .frame(maxWidth: .infinity)
            }
            .scrollIndicators(.hidden)
            .background(Theme.bg.ignoresSafeArea())
            .navigationTitle("Con Nước")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if app.place != nil {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button { Task { await app.refresh() } } label: { Image(systemName: "arrow.clockwise") }
                    }
                }
            }
            .refreshable { await app.refresh(quiet: true) }
            .sheet(isPresented: $showSetup) { SetupView() }
            .sheet(isPresented: $showPlace) { PlacePickerView() }
            .sheet(item: $fishInfo) { k in NavigationStack { FishDetailView(key: k).closeButton() } }
            .sheet(item: $spotOpen) { s in SpotDetailView(spot: s, tab: $tab).presentationDetents([.medium, .large]) }
        }
    }

    // MARK: lần đầu mở

    private var welcome: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("🎣 Trợ lý câu cá").font(.largeTitle.bold()).foregroundStyle(Theme.text)
            Text("Dự báo xác suất cá ăn theo giờ trong 7 ngày cho từng loài, kèm lý do và tầng nước – dựa trên thời tiết, thuỷ triều, mặt trăng, solunar và tập tính loài.")
                .foregroundStyle(Theme.mute)
            Card(title: "1. Bạn câu ở đâu, câu loài gì?") {
                Text(selectionText).foregroundStyle(Theme.mute).font(.subheadline)
                if !app.fish.isEmpty {
                    ScrollView(.horizontal) { HStack(spacing: 8) { ForEach(app.fish, id: \.self) { k in FishThumb(key: k, size: 44) } } }.scrollIndicators(.hidden)
                }
                PrimaryButton(title: "Chọn loại nước & loài cá", ghost: true) { showSetup = true }
            }
            Card(title: "2. Vị trí câu") {
                PrimaryButton(title: "📍 Dùng vị trí hiện tại") {
                    Task { if !(await app.useGPS()) { showPlace = true } }
                }
                PrimaryButton(title: "Chọn điểm câu / nhập toạ độ", ghost: true) { showPlace = true }
            }
        }
        .padding(16)
    }

    private var selectionText: String {
        let w = app.waterByKey[app.water]
        let f = app.fish.isEmpty ? "giờ cá ăn chung" : app.fish.map { app.fishName($0) }.joined(separator: ", ")
        return "\(w?.icon ?? "") \(w?.name ?? "") · \(f)"
    }

    // MARK: dự báo – cùng thứ tự với tab Dự báo của web

    @ViewBuilder
    private func content(_ f: Forecast) -> some View {
        LazyVStack(alignment: .leading, spacing: 14) {
            // thứ tự theo điều người câu cần nhất: ở đâu → có nên đi không (%, giờ đẹp) → an toàn → ngày → từng giờ
            header(f)
            if let a = app.away { AwayCard(hint: a, pinned: app.place?.name ?? "") }
            hero(f)
            ForEach(f.alerts, id: \.self) { Warn(text: $0) }
            days(f)
            hours(f)
            DepthCard(depth: f.depth)
            if let h = app.here { HereCard(h: h) { fishInfo = $0 } }
            if let s = f.spotInfo { spotInfo(s) }
            if !f.online { ManualCard(m: f.manual) }
            weather(f)
            waterCard(f.waterCard)
            tide(f)
            if let sc = f.shoreCard { shore(sc) }
            moon(f)
            sun(f.sun)
            advice(f)
            Text(f.online ? "Thời tiết & biển: Open-Meteo (mô hình toàn cầu). Mặt trời, mặt trăng, solunar, âm lịch tính tại máy. Xác suất cá ăn là ước tính dựa trên tập tính loài – dùng để tham khảo."
                 : "Ngoại tuyến: mặt trời, mặt trăng, solunar và con nước tính tại máy; thời tiết theo điều kiện bạn chọn ở trên.")
                .font(.footnote).foregroundStyle(Theme.mute).padding(.horizontal, 4).padding(.bottom, 20)
        }
        .padding(16)
    }

    private func header(_ f: Forecast) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Button { showPlace = true } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(app.place?.name ?? "").font(.title2.bold()).foregroundStyle(Theme.text).lineLimit(1)
                        if let p = app.place {
                            Text(placeMode(p)).font(.caption).foregroundStyle(p.follows ? Theme.teal : Theme.mute)
                        }
                        Group {
                            if app.updating { Text("🔄 Đang cập nhật thời tiết, thuỷ triều…") }
                            else if let o = app.offlineSince { Text("⚪ Ngoại tuyến – dùng dự báo đã lưu lúc \(Fmt.hm(o))") }
                            else if let t = app.lastUpdate { Text("🟢 Cập nhật \(Fmt.hm(t)) · tự làm mới 10 phút/lần") }
                            else { Text("⚪ Ngoại tuyến – chọn điều kiện thời tiết bên dưới") }
                        }.font(.caption).foregroundStyle(Theme.mute)
                    }
                    Spacer()
                    if let p = app.place {
                        let fav = app.isFavorite(p)
                        Image(systemName: fav ? "star.fill" : "star")
                            .foregroundStyle(fav ? Theme.sun : Theme.mute)
                            .frame(width: 36, height: 36).background(Theme.card2, in: Circle())
                            .onTapGesture { app.toggleFavorite(p) }
                            .sensoryFeedback(.selection, trigger: fav)
                            .accessibilityLabel(fav ? "Bỏ khỏi bãi yêu thích" : "Lưu vào bãi yêu thích")
                    }
                    Text("Đổi").font(.caption.bold()).padding(.horizontal, 10).padding(.vertical, 6).background(Theme.card2, in: Capsule())
                }
            }.buttonStyle(PressStyle())
            .simultaneousGesture(DragGesture(minimumDistance: 30).onEnded { g in
                // vuốt ngang tên bãi: đổi giữa Vị trí của tôi và các bãi ⭐
                let dx = g.translation.width, dy = g.translation.height
                guard abs(dx) > 60, abs(dx) > abs(dy) * 2 else { return }
                Task { await app.cyclePlace(dx < 0 ? 1 : -1) }
            })
            quickSwitch
            Button { showSetup = true } label: {
                ScrollView(.horizontal) {
                    HStack(spacing: 6) {
                        Tag(text: "\(app.waterIcon(app.water)) \(app.waterByKey[app.water]?.name ?? "")")
                        if app.fish.isEmpty { Tag(text: "Giờ cá ăn chung") }
                        ForEach(app.fish, id: \.self) { Tag(text: app.fishName($0)) }
                        ForEach(app.methods, id: \.self) { m in Tag(text: app.catalog?.methods.first { $0.key == m }?.name ?? m) }
                        Image(systemName: "slider.horizontal.3").foregroundStyle(Theme.teal).padding(.leading, 4)
                    }
                }.scrollIndicators(.hidden)
            }.buttonStyle(PressStyle())
        }
    }

    /// Hàng chip đổi bãi 1 chạm: 📍 vị trí của tôi (khi đang xem bãi khác), ⭐ yêu thích, 🕘 gần đây.
    @ViewBuilder private var quickSwitch: some View {
        let list = app.quickPlaces
        let showMe = app.place?.follows == false
        if showMe || !list.isEmpty {
            ScrollView(.horizontal) {
                HStack(spacing: 6) {
                    if showMe {
                        Button { Task { if !(await app.useGPS()) { showPlace = true } } } label: {
                            Label("Vị trí của tôi", systemImage: "location.fill").font(.caption.weight(.semibold))
                                .foregroundStyle(Theme.teal)
                                .padding(.horizontal, 10).padding(.vertical, 6)
                                .overlay(Capsule().stroke(Theme.teal.opacity(0.5), lineWidth: 1))
                        }
                    }
                    ForEach(list, id: \.self) { p in
                        Button { Task { await app.setPlace(p) } } label: {
                            Text((app.isFavorite(p) ? "⭐ " : "🕘 ") + p.name).font(.caption.weight(.semibold)).lineLimit(1)
                                .foregroundStyle(Theme.text)
                                .padding(.horizontal, 10).padding(.vertical, 6)
                                .background(Theme.card, in: Capsule())
                        }
                    }
                }
            }.scrollIndicators(.hidden).buttonStyle(PressStyle())
        }
    }

    /// "📍 Theo vị trí của bạn" hoặc "📌 Điểm đã chọn · cách bạn 182 km" – thay cho toạ độ thô.
    private func placeMode(_ p: Place) -> String {
        if p.follows { return "📍 Theo vị trí của bạn · tự đổi khi bạn đi chỗ khác" }
        if let km = app.kmFromMe(p.lat, p.lon), km >= 1 { return "📌 Điểm đã chọn · cách bạn \(Fmt.km(km))" }
        return "📌 Điểm đã chọn"
    }

    private func hero(_ f: Forecast) -> some View {
        Card {
            HStack(spacing: 18) {
                ZStack {
                    Circle().stroke(Theme.card2, lineWidth: 14)
                    Circle().trim(from: 0, to: CGFloat(f.hero.p) / 100)
                        .stroke(Color(hex: f.hero.color), style: StrokeStyle(lineWidth: 14, lineCap: .round))
                        .rotationEffect(.degrees(-90))
                    VStack(spacing: 0) {
                        Text("\(f.hero.p)%").font(.system(size: 34, weight: .heavy, design: .rounded)).foregroundStyle(Theme.text)
                        Text(f.hero.label).font(.caption.bold()).foregroundStyle(Color(hex: f.hero.color))
                    }
                }
                .frame(width: 130, height: 130)
                .animation(.easeOut(duration: 0.35), value: f.hero.p)
                VStack(alignment: .leading, spacing: 8) {
                    Text(f.isToday ? "Xác suất cá ăn lúc này" : "Cao nhất \(Fmt.dayMonth(f.t)) (lúc \(Fmt.hm(f.heroTime)))")
                        .font(.subheadline).foregroundStyle(Theme.mute)
                    Text(f.isToday ? "Khung giờ đẹp nhất hôm nay" : "Khung giờ đẹp nhất trong ngày").font(.caption).foregroundStyle(Theme.mute)
                    if f.best.isEmpty {
                        Text("Các khung tốt hôm nay đã qua – xem ngày mai.").font(.caption).foregroundStyle(Theme.mute)
                    } else {
                        let top = f.best.max { $0.avg < $1.avg }
                        ForEach(f.best, id: \.self) { w in
                            Button { app.selectHour(w.b) } label: {
                                Text("\(Fmt.window(w)) · \(w.avg)%").font(.subheadline.weight(.bold))
                                    .foregroundStyle(w == top ? Theme.bg : Theme.text)
                                    .padding(.horizontal, 10).padding(.vertical, 5)
                                    .background(w == top ? Theme.teal : Theme.card2, in: Capsule())
                            }.buttonStyle(PressStyle())
                        }
                    }
                }
            }
            Button { Task { await app.toggleNotify() } } label: {
                Text(app.notify ? "🔔 Đang nhắc trước giờ đẹp 30 phút" : "🔕 Nhắc tôi trước giờ đẹp 30 phút")
                    .font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                    .frame(maxWidth: .infinity).padding(.vertical, 10)
                    .background(Theme.card2, in: RoundedRectangle(cornerRadius: 14))
            }.buttonStyle(PressStyle())
        }
    }

    private func days(_ f: Forecast) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            ScrollView(.horizontal) {
                HStack(spacing: 8) {
                    ForEach(f.days) { d in
                        let on = d.index == app.day
                        Button { app.selectDay(d.index) } label: {
                            VStack(spacing: 3) {
                                Text(d.label).font(.caption.bold())
                                Text(d.date).font(.caption2).opacity(0.8)
                                Text(d.icon).font(.title3)
                                Text("\(d.p)%").font(.subheadline.weight(.heavy)).foregroundStyle(on ? Theme.bg : Color(hex: d.color))
                                Text(d.sub).font(.caption2).opacity(0.8)
                            }
                            .foregroundStyle(on ? Theme.bg : Theme.text)
                            .frame(width: 62).padding(.vertical, 10)
                            .background(on ? Theme.teal : Theme.card, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        }
                        .buttonStyle(PressStyle())
                        .sensoryFeedback(.selection, trigger: on)
                    }
                }
            }.scrollIndicators(.hidden)
            Text("Chạm vào một ngày để xem dự báo từng giờ. % ngày = trung bình 4 giờ tốt nhất.").font(.caption2).foregroundStyle(Theme.mute)
        }
    }

    private func hours(_ f: Forecast) -> some View {
        let d = f.hourDetail
        return Card(title: "Từng giờ") {
            HStack(alignment: .bottom, spacing: 2) {
                ForEach(f.hours) { h in
                    VStack(spacing: 2) {
                        RoundedRectangle(cornerRadius: 3)
                            .fill(Color(hex: h.color).opacity(h.past ? 0.35 : 0.95))
                            .frame(height: max(4, CGFloat(h.p) * 1.1))
                            .overlay(RoundedRectangle(cornerRadius: 3).stroke(.white, lineWidth: h.h == d.h ? 2 : 0))
                        Text(h.h % 3 == 0 ? "\(h.h)h" : " ").font(.system(size: 9)).foregroundStyle(Theme.mute)
                    }
                    .frame(maxWidth: .infinity)
                    .contentShape(Rectangle())
                    .onTapGesture { app.selectHour(h.h) }
                }
            }
            .frame(height: 130, alignment: .bottom)
            .sensoryFeedback(.selection, trigger: app.hour)
            // chi tiết giờ đang chọn (như showHour trên web)
            HStack {
                Text("\(Fmt.dayMonth(f.t)) · \(String(format: "%02d:00–%02d:00", d.h, (d.h + 1) % 24)) · \(d.p)% (\(d.label))").font(.subheadline.bold()).foregroundStyle(Color(hex: d.color))
                Spacer()
                if app.hour != nil { Button("Về hiện tại") { app.selectHour(nil) }.font(.caption.bold()) }
            }
            Text(d.cond).font(.caption).foregroundStyle(Theme.mute)
            if d.common {
                Text("Giờ cá ăn chung: trung bình \(d.n) loài phổ biến. Chọn loài để xem lý do và tầng nước từng loài.").font(.caption).foregroundStyle(Theme.mute)
            }
            ForEach(d.per) { s in
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 8) {
                        FishThumb(key: s.key, size: 40)
                        Text(s.name).font(.subheadline.bold())
                        Button { fishInfo = s.key } label: { Image(systemName: "info.circle") }
                        Spacer()
                        Text("\(s.p)% · \(s.label)").font(.subheadline.bold()).foregroundStyle(Color(hex: s.color))
                    }
                    Text(s.layer).font(.caption)
                    if let st = s.setting { Text("🎯 \(st)").font(.caption) }
                    if let b = s.bite { Text(b).font(.caption) }
                    ForEach(s.pos, id: \.self) { r in reason(r) }
                    ForEach(s.neg, id: \.self) { r in reason(r) }
                }
                .padding(10)
                .overlay(alignment: .leading) { Rectangle().fill(Color(hex: s.color)).frame(width: 3) }
                .background(Theme.card2, in: RoundedRectangle(cornerRadius: 12))
            }
        }
    }

    private func reason(_ r: Reason) -> some View {
        HStack(alignment: .top, spacing: 6) {
            Text(r.v > 0 ? "▲ +\(r.v)" : "▼ \(r.v)").font(.caption.bold()).foregroundStyle(r.v > 0 ? Theme.teal : Theme.coral).frame(width: 46, alignment: .leading)
            Text(r.text).font(.caption)
        }
    }

    private func spotInfo(_ s: SpotInfoCard) -> some View {
        Button { spotOpen = app.spots.first { $0.id == s.id } } label: {
            Card(title: "Điểm câu: \(s.name)") {
                Text(s.kind).font(.caption).foregroundStyle(Theme.mute)
                if !s.note.isEmpty { Text(s.note).font(.subheadline).multilineTextAlignment(.leading) }
                Text("🗓️ Mùa đẹp: \(s.season) · Loài: \(s.fish.joined(separator: ", "))").font(.caption).foregroundStyle(Theme.mute).multilineTextAlignment(.leading)
            }
        }.buttonStyle(PressStyle()).foregroundStyle(Theme.text)
    }

    private func weather(_ f: Forecast) -> some View {
        Card(title: "Thời tiết") {
            if let w = f.wxCard {
                HStack(spacing: 10) {
                    Text(w.icon).font(.system(size: 34))
                    VStack(alignment: .leading) {
                        Text("\(Fmt.num(w.temp))°C").font(.title.bold())
                        Text("\(w.desc) · cảm giác \(Fmt.num(w.feels))°\(w.at.map { " · đo lúc \(Fmt.hm($0))" } ?? "")").font(.caption).foregroundStyle(Theme.mute)
                    }
                }
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                    KV(k: "Gió", v: "\(Fmt.num(w.wind)) km/h · \(w.dir)")
                    KV(k: "Gió giật", v: "\(Fmt.num(w.gust)) km/h")
                    KV(k: "Áp suất", v: "\(Fmt.num(w.pressure)) hPa \(w.trend) (\(w.dp > 0 ? "+" : "")\(Fmt.num(w.dp, 1))/3h)")
                    KV(k: "Mưa 6 giờ tới", v: "\(Fmt.num(w.rain6))%")
                    KV(k: "Mây", v: "\(Fmt.num(w.cloud))%")
                    KV(k: "Độ ẩm", v: "\(Fmt.num(w.hum))%")
                }
                if let d = w.daily { Text(d).font(.caption).padding(8).background(Theme.sun.opacity(0.12), in: RoundedRectangle(cornerRadius: 10)) }
                Text("Nguồn: Open-Meteo (tổng hợp mô hình ECMWF, GFS, ICON…). Bản tin & cảnh báo chính thức Việt Nam (bão, áp thấp, gió mạnh trên biển): nchmf.gov.vn – Trung tâm Dự báo KTTV Quốc gia.")
                    .font(.caption2).foregroundStyle(Theme.mute)
            } else {
                Text("Không có dữ liệu trực tuyến. Đang dùng điều kiện bạn chọn.").font(.subheadline).foregroundStyle(Theme.mute)
            }
        }
    }

    private func waterCard(_ w: WaterCard) -> some View {
        Card(title: "Nước") {
            HStack {
                KV(k: "Nhiệt độ nước", v: w.wt.map { "\(Fmt.num($0, 1))°C · \(w.src)" } ?? "—")
                if let wv = w.wave { KV(k: "Sóng", v: "\(Fmt.num(wv, 1)) m\(w.period.map { " · \(Fmt.num($0)) s" } ?? "")") }
            }
            ForEach(w.prefs, id: \.self) { Text($0).font(.caption) }
            if let n = w.note { Text(n).font(.caption2).foregroundStyle(Theme.mute) }
        }
    }

    // câu lure bờ biển: an toàn theo giờ, sóng tại bờ, gió so với bờ, gợi ý mồi
    private func shore(_ s: ShoreCard) -> some View {
        Card(title: "🎣 Câu lure bờ biển · \(s.habName)") {
            VStack(alignment: .leading, spacing: 4) {
                Text(s.safety.label).font(.subheadline.bold()).foregroundStyle(Color(hex: s.safety.color))
                if !s.safety.why.isEmpty { Text(s.safety.why.joined(separator: " · ")).font(.caption) }
            }.padding(10).frame(maxWidth: .infinity, alignment: .leading).background(Color(hex: s.safety.color).opacity(0.12), in: RoundedRectangle(cornerRadius: 12))
            ForEach(s.lines, id: \.self) { l in
                HStack(alignment: .firstTextBaseline) {
                    Text(l.k).font(.caption).foregroundStyle(Theme.mute).frame(width: 110, alignment: .leading)
                    Text(l.v).font(.subheadline.bold()).foregroundStyle(Theme.text)
                    Text(l.info).font(.caption2).foregroundStyle(Theme.mute)
                }
            }
            HStack(spacing: 2) {
                ForEach(s.hours, id: \.self) { x in
                    RoundedRectangle(cornerRadius: 2).fill(Color(hex: x.color).opacity(x.lv > 0 ? 0.95 : 0.55)).frame(height: 14)
                }
            }
            Text(s.wins.isEmpty ? "Không có khung giờ đủ an toàn và tốt trong ngày." : "Khung câu lure đẹp (bỏ giờ nguy hiểm): " + s.wins.map { String(format: "%02d–%02dh · %d%%", $0.b, $0.e % 24, $0.avg) }.joined(separator: ", "))
                .font(.caption).foregroundStyle(Theme.mute)
            ForEach(s.lures, id: \.self) { x in
                VStack(alignment: .leading, spacing: 3) {
                    Text("\(x.name) – \(x.type)").font(.subheadline.bold())
                    Text(x.why).font(.caption2).foregroundStyle(Theme.mute)
                    Text("⚖️ \(x.weight) · 🎨 \(x.color)").font(.caption)
                    Text("🌀 Kéo: \(x.retrieve)").font(.caption)
                    Text("📍 \(x.spot)").font(.caption)
                    Text("🧵 \(x.leader)").font(.caption)
                }.padding(10).frame(maxWidth: .infinity, alignment: .leading).background(Theme.card.opacity(0.6), in: RoundedRectangle(cornerRadius: 12))
            }
            Text("Sóng, sóng lừng, nhiệt độ biển, dòng chảy: Open-Meteo Marine (mô hình) – sát bờ có thể khác thực tế. Hướng bờ: OpenStreetMap. Luôn quan sát sóng thật trước khi ra ghềnh; mặc áo phao, giày đinh.")
                .font(.caption2).foregroundStyle(Theme.mute)
        }
    }

    private func tide(_ f: Forecast) -> some View {
        let c = f.tideCard
        return Card(title: "Thuỷ triều & con nước") {
            VStack(alignment: .leading, spacing: 4) {
                Text("Ngày \(c.ld) âm lịch · \(c.cn)").font(.subheadline.bold())
                Text(c.cnDesc).font(.caption)
            }.padding(10).frame(maxWidth: .infinity, alignment: .leading).background(Theme.sun.opacity(0.12), in: RoundedRectangle(cornerRadius: 12))
            if c.fresh {
                Text("Sông gần biển (miền Tây, Sài Gòn…) vẫn chịu ảnh hưởng con nước: nước rong cá vào kênh rạch, nước ròng cá ra sông lớn. Chọn \"Nước lợ\" để xem giờ triều chi tiết.")
                    .font(.caption).foregroundStyle(Theme.mute)
            } else if c.freshTidal == true {
                Text("Nước ngọt vùng triều: kênh rạch vẫn lên xuống theo con nước – nước rong cá vào kênh, nước ròng cá ra sông lớn.")
                    .font(.caption).foregroundStyle(Theme.mute)
            }
            if !c.fresh && !c.has && f.kttv == nil {
                Text(c.online ? "Điểm này nằm sâu trong đất liền nên mô hình biển không có mực nước. Thử chọn điểm sát cửa sông/bờ biển hơn." : "Giờ nước lớn/ròng cần dữ liệu trực tuyến. Con nước theo âm lịch ở trên vẫn dùng được.")
                    .font(.caption).foregroundStyle(Theme.mute)
            }
            if let t = f.tide {
                let pts: [TidePoint] = t.hourly.enumerated().compactMap { i, v in v.map { TidePoint(h: i, v: $0) } }
                Chart {
                    ForEach(pts) { p in
                        AreaMark(x: .value("Giờ", p.h), y: .value("m", p.v)).foregroundStyle(Color(hex: "#163B47")).interpolationMethod(.catmullRom)
                        LineMark(x: .value("Giờ", p.h), y: .value("m", p.v)).foregroundStyle(Theme.teal).interpolationMethod(.catmullRom)
                    }
                    if f.isToday {
                        RuleMark(x: .value("Bây giờ", Double(Calendar.current.component(.hour, from: Date())) + Double(Calendar.current.component(.minute, from: Date())) / 60))
                            .foregroundStyle(.white)
                    }
                }
                .chartXScale(domain: 0...24)
                .chartXAxis { AxisMarks(values: [0, 6, 12, 18, 24]) { v in AxisValueLabel { Text("\(v.as(Int.self) ?? 0)h") } } }
                .frame(height: 120)
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                    if let cur = c.current { KV(k: "Hiện tại", v: "\(cur.up ? "↗ Nước lên" : "↘ Nước rút") · \(cur.h > 0 ? "+" : "")\(Fmt.num(cur.h, 2)) m") }
                    ForEach(c.next, id: \.self) { e in
                        KV(k: e.high ? "Nước lớn" : "Nước ròng", v: "\(Fmt.hm(e.t))\(e.otherDay ? " · \(Fmt.dayMonth(e.t))" : "") · \(e.h > 0 ? "+" : "")\(Fmt.num(e.h, 2)) m")
                    }
                }
                if let sh = t.shiftMin, sh != 0 { Text("Đường triều đã dời \(sh > 0 ? "+" : "")\(sh) phút theo bản tin KTTV.").font(.caption2).foregroundStyle(Theme.mute) }
            }
            if let k = f.kttv { KttvView(k: k) }
            else if let st = c.station, c.has {
                Text("Nguồn chính thức Việt Nam: trạm triều gần nhất là \(st.name) (cách ~\(Fmt.num(st.km)) km) trong Bản tin dự báo thuỷ triều 10 ngày của Trung tâm Dự báo KTTV Quốc gia. Đồ thị trên dùng mô hình toàn cầu Open-Meteo – có thể lệch 30–60 phút so với KTTV, nhất là trong sông/rạch.")
                    .font(.caption2).padding(8).background(Theme.sun.opacity(0.12), in: RoundedRectangle(cornerRadius: 10))
            }
        }
    }

    private func moon(_ f: Forecast) -> some View {
        let a = f.astro
        return Card(title: "Mặt trăng & solunar") {
            HStack(spacing: 10) {
                Text(a.moonIcon).font(.system(size: 34))
                VStack(alignment: .leading) {
                    Text(a.moonName).font(.subheadline.bold())
                    Text("Sáng \(Int(a.moonIllum * 100))% · ngày \(a.lunarDay) âm").font(.caption).foregroundStyle(Theme.mute)
                }
            }
            HStack { KV(k: "Trăng mọc", v: Fmt.hm(a.moonrise)); KV(k: "Trăng lặn", v: Fmt.hm(a.moonset)) }
            ForEach(f.moonWins, id: \.self) { w in
                HStack { Text(w.major ? "⭐ Giờ chính" : "Giờ phụ"); Spacer(); Text("\(Fmt.hm(w.b))–\(Fmt.hm(w.e))").bold() }.font(.subheadline)
            }
        }
    }

    private func sun(_ s: SunInfo) -> some View {
        Card(title: "Mặt trời") {
            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                KV(k: "Bình minh", v: "\(Fmt.hm(s.sunrise)) · rạng đông \(Fmt.hm(s.dawn))")
                KV(k: "Hoàng hôn", v: "\(Fmt.hm(s.sunset)) · tối hẳn \(Fmt.hm(s.dusk))")
                KV(k: "Giờ vàng sáng", v: "\(Fmt.hm(s.sunrise))–\(Fmt.hm(s.goldenEnd))")
                KV(k: "Giờ vàng chiều", v: "\(Fmt.hm(s.golden))–\(Fmt.hm(s.sunset))")
            }
        }
    }

    @ViewBuilder
    private func advice(_ f: Forecast) -> some View {
        if f.advice.isEmpty {
            Card(title: "Gợi ý theo loài") {
                Text("Đang xem giờ cá ăn chung – trung bình \(f.commonNames.count) loài \(app.waterByKey[app.water]?.name.lowercased() ?? "") phổ biến (\(f.commonNames.joined(separator: ", "))). Chọn loài để biểu đồ tính riêng cho loài đó và có gợi ý mồi, tầng nước.")
                    .font(.subheadline).foregroundStyle(Theme.mute)
                PrimaryButton(title: "🐟 Chọn loài cá", ghost: true) { showSetup = true }
            }
        } else {
            VStack(alignment: .leading, spacing: 10) {
                Text("Gợi ý theo loài").font(.headline).padding(.horizontal, 4)
                ForEach(f.advice) { a in AdviceCard(a: a, isToday: f.isToday, selTime: f.selTime) { fishInfo = a.key } }
            }
        }
    }
}

/// Điều kiện khi mất mạng – như thẻ "Điều kiện" (manualCard) trên web
struct ManualCard: View {
    @Environment(AppState.self) private var app
    let m: ManualCond
    var body: some View {
        Card(title: "Điều kiện lúc này (ngoại tuyến)") {
            Text("Không lấy được thời tiết – chọn điều kiện bạn thấy để app tính xác suất cá ăn.").font(.caption).foregroundStyle(Theme.mute)
            seg("Trời", \.sky, [("nang", "☀️ Nắng"), ("may", "⛅ Mây"), ("mua", "🌧️ Mưa"), ("giong", "⛈️ Dông")])
            seg("Gió", \.wind, [("lang", "Lặng"), ("nhe", "Nhẹ"), ("vua", "Vừa"), ("manh", "Mạnh")])
            seg("Áp suất", \.pres, [("giam", "↘ Giảm"), ("on", "→ Ổn định"), ("tang", "↗ Tăng")])
            seg("Nhiệt độ nước", \.wt, [("22", "22°"), ("25", "25°"), ("27", "27°"), ("29", "29°"), ("31", "31°")])
        }
    }
    private func seg(_ title: String, _ kp: WritableKeyPath<ManualCond, String>, _ opts: [(String, String)]) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.caption.bold())
            ScrollView(.horizontal) {
                HStack(spacing: 6) {
                    ForEach(opts, id: \.0) { o in
                        Chip(text: o.1, on: m[keyPath: kp] == o.0) { var n = m; n[keyPath: kp] = o.0; Task { await app.setManual(n) } }
                    }
                }
            }.scrollIndicators(.hidden)
        }
    }
}

/// Lời khuyên cho 1 loài – như thẻ "species" (renderFishAdvice) trên web
struct AdviceCard: View {
    let a: Advice
    let isToday: Bool
    let selTime: Double
    var info: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 10) {
                FishThumb(key: a.key, size: 56)
                Text(a.name).font(.headline)
                Button(action: info) { Image(systemName: "info.circle") }
                Spacer()
                Text("\(isToday ? "Bây giờ" : "Cao nhất"): \(a.p)%").font(.subheadline.weight(.heavy)).foregroundStyle(Color(hex: a.color))
            }
            line("Giờ đẹp nhất \(isToday ? "hôm nay" : Fmt.dayMonth(selTime))", a.best.map { "\(Fmt.window($0)) · \($0.avg)%" } ?? "đã qua – xem ngày mai")
            line("Thả mồi lúc \(Fmt.hm(selTime))", a.layer + (a.setting.map { "\n🎯 \($0)" } ?? ""))
            line("Tập tính ăn", a.feed)
            if let b = a.bite {
                line("Kiểu ăn", "\(b.name) – \(b.desc)")
                ForEach(b.signals, id: \.self) { s in line("Tín hiệu (\(s.method))", s.text) }
                if let n = b.note { Text("💡 \(n)").font(.subheadline).foregroundStyle(Theme.sun) }
            }
            line("Mồi", a.bait)
            line("Cách câu", (a.fit.isEmpty ? "Hình thức bạn chọn ít hiệu quả với loài này." : a.fit.joined(separator: ", ") + " ✅") + (a.alt.isEmpty ? "" : " · Nên thử: " + a.alt.joined(separator: ", ")))
            line("Vị trí", a.where)
            if let t = a.tide { line("Con nước", t) }
        }
        .padding(14)
        .background(Theme.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    private func line(_ k: String, _ v: String) -> some View {
        (Text("• ") + Text(k + ": ").bold() + Text(v)).font(.subheadline).foregroundStyle(Theme.text)
    }
}

// MARK: - KTTV

struct KttvView: View {
    let k: KttvInfo
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text("Bản tin KTTV · trạm \(k.station)").font(.subheadline.bold())
                Spacer()
                Text("cách \(k.km < 10 ? Fmt.num(k.km, 1) : Fmt.num(k.km)) km").font(.caption).foregroundStyle(Theme.mute)
            }
            if k.today.isEmpty {
                Text("Bản tin hiện có chưa gồm ngày này.").font(.caption).foregroundStyle(Theme.mute)
            } else {
                ForEach(k.today, id: \.self) { e in
                    HStack {
                        Text(e.high ? "Nước lớn" : "Nước ròng")
                        Spacer()
                        Text("\(e.edge ? "~" : "")\(Fmt.hm(e.t))").bold()
                        Text("\(Fmt.num(e.h, 2)) m\(e.edge ? " · biên ngày" : "")").font(.caption).foregroundStyle(Theme.mute)
                    }.font(.subheadline)
                }
            }
            ForEach(k.next, id: \.self) { d in
                HStack(alignment: .top) {
                    Text(Fmt.dayMonth(d.t)).foregroundStyle(Theme.mute)
                    Spacer()
                    Text(d.events.map { "\($0.high ? "↑" : "↓") \($0.edge ? "~" : "")\(Fmt.hm($0.t)) · \(Fmt.num($0.h, 2)) m" }.joined(separator: "  "))
                }.font(.caption)
            }
            if let c = k.calib {
                Text(c.ok ? "Đường triều đã dời \(c.min > 0 ? "+" : "")\(c.min) phút theo KTTV: so \(c.n) lần nước lớn/ròng tại trạm \(c.station ?? k.station), mô hình lệch ổn định (lệch chuẩn \(Fmt.num(c.sd)) phút)."
                     : "Không dời đường triều: tại trạm \(c.station ?? k.station) mô hình và KTTV lệch không ổn định (\(c.n) lần so). Ưu tiên giờ trong bản tin KTTV.")
                    .font(.caption).padding(8).background((c.ok ? Theme.teal : Theme.sun).opacity(0.12), in: RoundedRectangle(cornerRadius: 10))
            }
            if k.far { Warn(text: "Trạm cách ~\(Fmt.num(k.km)) km – giờ triều tại chỗ bạn có thể lệch đáng kể.") }
            if k.stale { Warn(text: "Bản tin đã cũ – chưa cập nhật được bản mới.") }
            Group {
                if let u = URL(string: k.url), !k.url.isEmpty {
                    Link("Nguồn: Bản tin dự báo thủy triều 10 ngày – Trung tâm Dự báo KTTV Quốc gia", destination: u)
                } else {
                    Text("Nguồn: Bản tin dự báo thủy triều 10 ngày – Trung tâm Dự báo KTTV Quốc gia")
                }
            }.font(.caption2).foregroundStyle(Theme.mute)
        }
        .padding(.top, 4)
    }
}

// MARK: - Độ sâu

/// Bạn đang ở xa điểm đã chọn → 1 chạm để xem dự báo tại chỗ đang đứng.
struct AwayCard: View {
    @Environment(AppState.self) private var app
    let hint: AwayHint
    let pinned: String

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: "location.fill").foregroundStyle(Theme.teal).padding(.top, 2)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Bạn đang ở \(hint.here.name)").font(.subheadline.bold()).foregroundStyle(Theme.text)
                    Text("Cách \(pinned) \(Fmt.km(hint.km)). Dự báo bên dưới vẫn là của \(pinned).")
                        .font(.caption).foregroundStyle(Theme.mute)
                }
            }
            HStack(spacing: 8) {
                Button { Task { await app.acceptAway() } } label: {
                    Text("Xem dự báo ở đây").font(.subheadline.bold()).foregroundStyle(Theme.bg)
                        .frame(maxWidth: .infinity).padding(.vertical, 10)
                        .background(Theme.teal, in: Capsule())
                }
                Button { app.keepPin() } label: {
                    Text("Giữ điểm này").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                        .padding(.horizontal, 14).padding(.vertical, 10)
                        .background(Theme.card2, in: Capsule())
                }
            }.buttonStyle(PressStyle())
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.teal.opacity(0.12), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Theme.teal.opacity(0.35), lineWidth: 1))
        .transition(.move(edge: .top).combined(with: .opacity))
    }
}

struct DepthCard: View {
    @Environment(AppState.self) private var app
    let depth: DepthInfo?
    @State private var text = ""
    @State private var editing = false
    @FocusState private var focused: Bool

    var body: some View {
        Group {
            if editing { editor }
            else if let d = depth { saved(d) }
            else { prompt }
        }
        .animation(.easeOut(duration: 0.2), value: editing)
        .onAppear { text = depth.map { Fmt.num($0.d, 1) } ?? "" }
        .onChange(of: depth) { _, d in if !focused { text = d.map { Fmt.num($0.d, 1) } ?? "" } }
    }

    /// Chưa nhập: 1 dòng mời (chỉ dân câu đài / phao cần) – không chiếm chỗ.
    private var prompt: some View {
        Button { editing = true } label: {
            HStack(spacing: 10) {
                Text("📏")
                VStack(alignment: .leading, spacing: 2) {
                    Text("Câu đài / câu phao?").font(.subheadline.bold()).foregroundStyle(Theme.text)
                    Text("Nhập độ sâu đáy để biết tầng nước theo mét").font(.caption).foregroundStyle(Theme.mute)
                }
                Spacer()
                Image(systemName: "chevron.right").font(.caption).foregroundStyle(Theme.mute)
            }
            .padding(14).frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.card, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        }.buttonStyle(PressStyle())
    }

    /// Đã lưu: gọn 1 thẻ – đáy, tầng nước, nút Sửa.
    private func saved(_ d: DepthInfo) -> some View {
        Card {
            HStack {
                Text("📏 Đáy \(Fmt.num(d.d, 1)) m").font(.headline).foregroundStyle(Theme.text)
                if let now = d.now, abs(now - d.d) >= 0.05 {
                    Text("· theo triều ~\(Fmt.num(now, 1)) m").font(.caption).foregroundStyle(Theme.mute)
                }
                Spacer()
                Button("Sửa") { editing = true }.font(.caption.bold())
                    .padding(.horizontal, 10).padding(.vertical, 6).background(Theme.card2, in: Capsule())
            }
            ranges(d)
        }
    }

    private var editor: some View {
        Card(title: "📏 Độ sâu đáy dò được") {
            Text(depth == nil ? "Câu đài / câu phao: nhập độ sâu đáy dò được để app tính tầng nước theo mét và khoảng phao → lưỡi."
                 : (depth!.tideAdjusted ? "Đã lưu cho điểm này · tự chỉnh theo triều" : "Đã lưu cho điểm này"))
                .font(.caption).foregroundStyle(Theme.mute)
            HStack {
                Button { step(-0.1) } label: { Image(systemName: "minus").frame(width: 40, height: 40).background(Theme.card2, in: Circle()) }
                TextField("vd: 2,4", text: $text).keyboardType(.decimalPad).multilineTextAlignment(.center)
                    .font(.title3.bold()).focused($focused)
                    .padding(8).background(Theme.card2, in: RoundedRectangle(cornerRadius: 12))
                Button { step(0.1) } label: { Image(systemName: "plus").frame(width: 40, height: 40).background(Theme.card2, in: Circle()) }
                Button("Lưu") { save(parse(text)) }.bold().padding(.horizontal, 12).padding(.vertical, 10).background(Theme.teal, in: Capsule()).foregroundStyle(Theme.bg)
            }.buttonStyle(PressStyle())
            ScrollView(.horizontal) {
                HStack(spacing: 6) {
                    ForEach([0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 7, 10], id: \.self) { v in
                        Chip(text: "\(Fmt.num(v, 1)) m", on: depth.map { abs($0.d - v) < 0.05 } ?? false) { save(v) }
                    }
                    if depth != nil { Chip(text: "Xoá") { save(nil) } }
                }
            }.scrollIndicators(.hidden)
            Button("Đóng") { focused = false; editing = false }.font(.caption.bold()).foregroundStyle(Theme.mute)
                .frame(maxWidth: .infinity)
        }
    }

    @ViewBuilder private func ranges(_ d: DepthInfo) -> some View {
        if d.now != nil, let r = d.ranges, r.count == 3 {
            HStack {
                KV(k: "⬆️ Mặt", v: "\(Fmt.num(r[0][0], 1))–\(Fmt.num(r[0][1], 1)) m")
                KV(k: "↔️ Giữa", v: "\(Fmt.num(r[1][0], 1))–\(Fmt.num(r[1][1], 1)) m")
                KV(k: "⬇️ Đáy", v: "\(Fmt.num(r[2][0], 1))–\(Fmt.num(r[2][1], 1)) m")
            }
        }
    }

    private func parse(_ s: String) -> Double? {
        guard let v = Double(s.replacingOccurrences(of: ",", with: ".").trimmingCharacters(in: .whitespaces)), v > 0.1, v < 100 else { return nil }
        return (v * 10).rounded() / 10
    }
    private func step(_ d: Double) {
        let v = max(0.2, (parse(text) ?? depth?.d ?? 1.0) + d)
        text = Fmt.num(v, 1)
    }
    private func save(_ v: Double?) {
        focused = false
        if v == nil && !text.isEmpty && depth == nil { app.message = "Độ sâu không hợp lệ (0,1–100 m)"; return }
        text = v.map { Fmt.num($0, 1) } ?? ""
        editing = false
        Task { await app.setDepth(v); app.message = v == nil ? "Đã xoá độ sâu" : "Đã lưu độ sâu \(Fmt.num(v!, 1)) m" }
    }
}

// MARK: - Ở đây có cá gì?

struct HereCard: View {
    @Environment(AppState.self) private var app
    let h: HereInfo
    var info: (String) -> Void
    @State private var editMine = false
    @State private var showAll = false

    var body: some View {
        Card {
            HStack {
                Text("Ở đây có cá gì?").font(.headline)
                Spacer()
                if h.loading { AIOrb(size: 22); ShimmerText(text: "đang phân tích…", font: .caption) }
            }
            Group {
                if h.habSrc == "osm", let why = h.habWhy { Text("Tự nhận diện: \(why)") }
                else if h.habSrc == "user" { Text("Theo lựa chọn của bạn") }
                else { Text("Bạn đang câu ở đâu? Chọn để lọc đúng loài:") }
            }.font(.caption).foregroundStyle(Theme.mute)
            ScrollView(.horizontal) {
                HStack(spacing: 6) {
                    ForEach(h.habs) { o in
                        Chip(text: "\(o.icon) \(o.name)", on: h.hab == o.key) { Task { await app.setHab(h.hab == o.key && h.habSrc == "user" ? nil : o.key) } }
                    }
                }
            }.scrollIndicators(.hidden)
            if h.inland { Warn(text: "📍 Vị trí này nằm trong đất liền, không giáp biển – chỉ hiện cá nước ngọt.") }
            if let w = h.suggestWater, let wt = app.waterByKey[w] {
                Button { app.setWater(w); Task { if let p = app.place { await app.setPlace(p) } } } label: {
                    Text("Vị trí này có vẻ là \(wt.name.lowercased()) – chuyển sang \(wt.name.lowercased())?").font(.caption.bold())
                }
            }
            if let d = h.habDesc { Text(d).font(.caption).foregroundStyle(Theme.sun) }
            if h.list.isEmpty {
                Text(h.loading ? "Đang đọc iNaturalist, GBIF, khảo sát…" : "Chưa đủ dữ liệu – chọn loại nơi câu ở trên, hoặc đánh dấu loài bạn câu được.")
                    .font(.subheadline).foregroundStyle(Theme.mute)
            } else {
                Text("**\(h.fresh)** loài có ghi nhận trong 6 tháng qua · \(h.list.count - h.fresh) loài chỉ có dữ liệu cũ\(h.snap.isEmpty ? "" : " · " + h.snap)")
                    .font(.caption).foregroundStyle(Theme.mute)
                ForEach(showAll ? h.list : Array(h.list.prefix(8))) { e in EvidenceRow(e: e) { info(e.key) } }
                if h.list.count > 8 {
                    Button(showAll ? "Thu gọn" : "Xem thêm \(h.list.count - 8) loài") { withAnimation { showAll.toggle() } }.font(.subheadline.bold())
                }
            }
            if !h.stock.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    Text("🐟 Thả cá tái tạo gần đây").font(.subheadline.bold())
                    ForEach(h.stock, id: \.self) { s in
                        let line = "\(s.date.map { Fmt.date($0) } ?? "") · \(s.place)\(s.province.isEmpty ? "" : " (\(s.province))")\(s.count.map { " · \($0)" } ?? "")\(s.species.isEmpty ? "" : " · " + s.species.joined(separator: ", "))"
                        if let u = s.url.flatMap(URL.init(string:)) { Link(line, destination: u).font(.caption) } else { Text(line).font(.caption) }
                    }
                }.padding(10).background(Theme.card2, in: RoundedRectangle(cornerRadius: 12))
            }
            Button { editMine = true } label: {
                Label(h.myFish.isEmpty ? "Đánh dấu loài bạn câu được ở đây" : "Sửa loài bạn câu được ở đây (\(h.myFish.count))", systemImage: "pencil")
                    .font(.subheadline.weight(.semibold))
            }
            if !h.others.isEmpty {
                DisclosureGroup("Loài khác người dân chụp được gần đây (\(h.others.count))") {
                    ForEach(h.others, id: \.self) { o in
                        HStack(spacing: 10) {
                            AsyncImage(url: o.img.flatMap(URL.init(string:))) { $0.resizable().scaledToFill() } placeholder: { Theme.card2 }
                                .frame(width: 40, height: 40).clipShape(RoundedRectangle(cornerRadius: 8))
                            VStack(alignment: .leading) {
                                Text(o.vn.isEmpty ? o.name : o.vn).font(.subheadline)
                                Text("\(o.name) · \(o.count) ảnh").font(.caption2).foregroundStyle(Theme.mute)
                            }
                        }
                    }
                }.font(.caption.bold()).tint(Theme.text)
            }
            if !h.sources.isEmpty {
                DisclosureGroup("Cách xác định & nguồn dữ liệu") {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Mức độ: Chắc chắn = bạn đã câu/đánh dấu · Rất có thể = có ghi nhận ≤ 6 tháng và nhiều bằng chứng · Có thể · Ít bằng chứng.")
                        ForEach(h.sources, id: \.self) { Text($0) }
                        Text("✔ Gộp nguồn: mỗi nhóm nguồn độc lập cùng xác nhận một loài được cộng điểm.")
                    }.font(.caption2).foregroundStyle(Theme.mute)
                }.font(.caption).tint(Theme.mute)
            }
        }
        .sheet(isPresented: $editMine) { MyFishEditor(initial: h.myFish) }
    }
}

struct EvidenceRow: View {
    let e: Evidence
    var tap: () -> Void
    var body: some View {
        Button(action: tap) {
            HStack(spacing: 10) {
                FishThumb(key: e.key, size: 48)
                VStack(alignment: .leading, spacing: 2) {
                    HStack {
                        Text(e.name).font(.subheadline.bold()).foregroundStyle(Theme.text)
                        Spacer()
                        Text(e.conf).font(.caption.weight(.heavy)).foregroundStyle(Color(hex: e.color))
                    }
                    Text(e.tags.prefix(3).joined(separator: " · ")).font(.caption2).foregroundStyle(Theme.mute).lineLimit(2).multilineTextAlignment(.leading)
                    Text(e.fresh ? "🕒 Ghi nhận gần nhất \(Fmt.date(e.last))\(e.sources > 1 ? " · ✔ \(e.sources) nguồn độc lập" : "")"
                         : "🕒 Chưa có ghi nhận trong 6 tháng\(e.oldY > 1 ? " · nguồn gần nhất năm \(e.oldY)" : "")\(e.sources > 1 ? " · ✔ \(e.sources) nguồn" : "")")
                        .font(.caption2).foregroundStyle(e.fresh ? Theme.teal : Color(hex: "#C9A86B"))
                }
            }
            .padding(8).background(Theme.card2, in: RoundedRectangle(cornerRadius: 14))
        }.buttonStyle(PressStyle())
    }
}

struct MyFishEditor: View {
    @Environment(AppState.self) private var app
    @Environment(\.dismiss) private var dismiss
    let initial: [String]
    @State private var sel = Set<String>()
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 10) {
                    Text("\(app.place?.name ?? "") · chọn các loài bạn thực sự câu được. App sẽ ưu tiên danh sách này. Chỉ lưu trên máy bạn.")
                        .font(.caption).foregroundStyle(Theme.mute)
                    FlowLayout {
                        ForEach((app.catalog?.fish ?? []).filter { $0.waters.contains(app.water) }.sorted { $0.name < $1.name }) { f in
                            Chip(text: f.name, on: sel.contains(f.key)) { if sel.contains(f.key) { sel.remove(f.key) } else { sel.insert(f.key) } }
                        }
                    }
                }.padding(16)
            }
            .background(Theme.bg.ignoresSafeArea())
            .navigationTitle("Loài câu được ở đây").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Lưu") { let k = Array(sel); dismiss(); Task { await app.setMyFish(k) } }.bold() }
            }
            .onAppear { sel = Set(initial) }
        }
    }
}

struct TidePoint: Identifiable {
    let h: Int
    let v: Double
    var id: Int { h }
}

extension String: @retroactive Identifiable { public var id: String { self } }
