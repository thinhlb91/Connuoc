import SwiftUI
import PhotosUI
import AVFoundation
import Vision
import CoreMotion
import CoreLocation
import Network
import CoreImage

// ================= ỐNG KÍNH (camera) =================
// 4 chế độ như bản web: Soi chỗ câu · Soi con cá (ảnh → máy chủ AI Con Nước qua engine.js: CN.lensVision)
// · Đo dòng chảy (Vision bám vật trôi + cảm biến nghiêng, tính trên máy) · Kính câu (camera + la bàn + CN.lensContext).
// Ảnh: thu nhỏ 1024 px, mã hoá lại JPEG (UIImage không giữ EXIF) – máy chủ xử lý xong là xoá.

// MARK: - dữ liệu (khớp JSON của src/lens.js, src/lensar.js)
struct LensWindow: Codable { var from: Double; var to: Double; var p: Double }
struct LensFishTop: Codable, Identifiable { var key: String?; var name: String; var sci: String?; var p: Double; var local: Double?; var level: String?
    var id: String { (key ?? "") + name } }
struct LensWarn: Codable { var level: String; var name: String; var p: Double; var msg: String; var todo: [String]? }
struct LensSize: Codable { var cm: Double; var err: Double; var g: Double; var small: Bool }
struct LensMarks: Codable {
    var head: [Double]?; var mid: [[Double]]?; var tail: [Double]?; var refA: [Double]?; var refB: [Double]?; var ref: String?
    // người dùng đã uốn thân → kéo đầu/đuôi không dàn lại chấm giữa
    var midEdited: Bool?
    /// 3 chấm giữa dàn đều trên đoạn đầu–đuôi (như lensMids trong src/lens.js)
    static func mids(_ a: [Double], _ b: [Double], _ n: Int = 3) -> [[Double]] {
        (1...n).map { i in let t = Double(i) / Double(n + 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] }
    }
    /// 1 toạ độ trên đoạn Catmull–Rom p1→p2 tại u (tách từng hạng tử, ghi rõ kiểu – biểu thức 1 dòng làm Xcode không suy kiểu kịp)
    static func catmull(_ p0: Double, _ p1: Double, _ p2: Double, _ p3: Double, _ u: Double, _ u2: Double, _ u3: Double) -> Double {
        let a: Double = 2 * p1
        let b: Double = (p2 - p0) * u
        let c1: Double = 2 * p0 - 5 * p1
        let c2: Double = 4 * p2 - p3
        let c: Double = (c1 + c2) * u2
        let d1: Double = 3 * p1 - p0
        let d2: Double = p3 - 3 * p2
        let d: Double = (d1 + d2) * u3
        return 0.5 * (a + b + c + d)
    }
    /// đường cong Catmull–Rom qua đầu → giữa → đuôi (như lensCurve) – vẽ đúng đường app dùng để đo
    var curve: [[Double]] {
        guard let h = head, let t = tail else { return [] }
        let p = [h] + (mid ?? []) + [t]
        guard p.count >= 3 else { return p }
        var out = [p[0]]
        for i in 0..<(p.count - 1) {
            let p0 = p[max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[min(p.count - 1, i + 2)]
            for k in 1...12 {
                let u = Double(k) / 12, u2 = u * u, u3 = u2 * u
                out.append((0..<2).map { j in LensMarks.catmull(p0[j], p1[j], p2[j], p3[j], u, u2, u3) })
            }
        }
        return out
    }
}
struct LensGroup: Codable { var key: String; var n: String; var p: Double; var likely: String }
struct LensOod: Codable { var k: String; var n: String; var d: String }
struct LensOpenLv: Codable { var rank: String?; var p: Double }
struct LensFishResult: Codable { var top: [LensFishTop]; var uncertain: Bool; var ood: LensOod?; var open: LensOpenLv?; var group: LensGroup?; var warn: LensWarn?; var edible: Bool; var protected: Bool?
    var best: LensWindow?; var size: LensSize?; var marks: LensMarks?; var note: String? }
struct LensSpecies: Codable, Identifiable { var key: String; var name: String; var local: Bool; var id: String { key } }
struct LensZone: Codable, Identifiable { var i: Int; var k: String; var n: String; var box: [Double]; var p: Double; var fit: String; var why: String
    var tip: String; var layer: String; var species: [LensSpecies]; var best: LensWindow?; var id: Int { i } }
struct LensRisk: Codable, Identifiable { var k: String; var n: String; var box: [Double]; var p: Double; var tip: String; var id: String { k + box.map { String($0) }.joined() } }
struct LensWater: Codable { var k: String; var n: String; var d: String; var warn: Int? }
struct LensSiteRisk: Codable { var lv: Int; var n: String; var risk: String?; var why: [String]? }
struct LensUserWater: Codable { var n: String; var warn: Int; var d: String }
struct LensTrash: Codable { var k: String; var n: String; var d: String; var warn: Int; var pct: Double; var boxes: [[Double]]? }
struct LensSpotResult: Codable { var zones: [LensZone]; var risks: [LensRisk]; var water: LensWater?; var noWater: Bool?; var place: String?; var siteRisk: LensSiteRisk?; var trash: LensTrash?
    var pol: LensPol?; var polBy: [String: LensPol]?; var pending: Bool?; var judgeErr: String? }
/// kết luận ô nhiễm 0–4 (src/lens.js lensPollution) – gộp AI xem ảnh, đo rác, màu nước, dữ liệu nơi câu, người dùng báo
struct LensPol: Codable { var lv: Int; var n: String; var ic: String; var d: String; var todo: [String]; var signs: [LensPolSign]; var eat: LensEat
    var smell: String?; var note: String?; var pending: Bool?; var src: String? }
struct LensPolSign: Codable, Identifiable { var k: String; var n: String; var src: String; var id: String { k } }
struct LensEat: Codable { var lv: Int; var n: String }
struct LensReply: Codable { var v: String?; var left: Int?; var error: String?; var offline: Bool?; var status: Int?; var job: LensJob? }
struct LensJob: Codable { var id: String?; var status: String?; var pos: Int?; var eta: Double?; var v: String?; var error: String?; var offline: Bool?; var left: Int?; var judgeErr: String? }
struct LensCurFish: Codable { var like: [String]; var avoid: [String]; var flowing: Bool }
struct LensRig: Codable { var level: String; var bottom: [Double]; var float: [Double]?; var note: String; var fish: LensCurFish? }
struct LensArrow: Codable, Identifiable { var k: String; var brg: Double; var n: String; var c: String; var id: String { k } }
struct LensPoint: Codable, Identifiable { var k: String; var brg: Double; var m: Double; var n: String; var ic: String; var c: String; var id: String { k + n + "\(m)" } }
struct LensSun: Codable { var brg: Double; var alt: Double; var n: String; var shade: String? }
struct LensTide: Codable { var up: Bool; var next: Double?; var n: String }
struct LensCtxWater: Codable { var name: String?; var kind: String? }
struct LensContext: Codable { var arrows: [LensArrow]; var points: [LensPoint]; var sun: LensSun?; var tide: LensTide?; var water: LensCtxWater?; var notes: [String] }

extension Fmt {
    /// số 1 chữ số thập phân kiểu Việt Nam (35,5); bỏ ",0"
    static func n1(_ v: Double) -> String { let r = (v * 10).rounded() / 10; return (r == r.rounded() ? String(Int(r)) : String(format: "%.1f", r)).replacingOccurrences(of: ".", with: ",") }
}

enum LensJSON {
    static func decode<T: Decodable>(_ t: T.Type, _ s: String?) -> T? {
        guard let s, s != "null", let d = s.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(T.self, from: d)
    }
    static func encode<T: Encodable>(_ v: T) -> String { (try? String(data: JSONEncoder().encode(v), encoding: .utf8)) ?? "null" }
    static func hm(_ ms: Double) -> String { let f = DateFormatter(); f.dateFormat = "HH:mm"; return f.string(from: Date(timeIntervalSince1970: ms / 1000)) }
    static func color(_ hex: String) -> Color { Color(hex: hex) }
}

let lensRefs: [(String, String)] = [("none", "Không có"), ("lon", "Lon 330 ml"), ("the", "Thẻ ATM"), ("batlua", "Bật lửa"), ("tay", "Bàn tay"), ("dien", "Điện thoại 6,1\"")]

// MARK: - trạng thái ảnh (chỗ câu / con cá)
@MainActor @Observable final class LensModel {
    var mode: String = UserDefaults.standard.string(forKey: "lens_mode") ?? "spot" { didSet { UserDefaults.standard.set(mode, forKey: "lens_mode"); reset() } }
    var ref = "none"
    var image: UIImage?
    var b64: String?
    var px: CGSize = .zero
    var busy = false
    var error: String?
    var offline = false
    var fish: LensFishResult?
    var spot: LensSpotResult?
    var left: Int?
    var marks: LensMarks?
    var measured: LensSize?
    var job: LensJob?          // giám khảo AI đang chấm ảnh chỗ câu (kết quả nhanh đã hiện, xong thì thay bằng kết quả cuối)
    var userWater: String?
    var userWaterOpts: [String: LensUserWater] = [:]
    @ObservationIgnored private let monitor = NWPathMonitor()
    @ObservationIgnored private var pollTask: Task<Void, Never>?

    init() {
        monitor.pathUpdateHandler = { [weak self] p in
            guard p.status == .satisfied else { return }
            Task { @MainActor in if let s = self, s.offline, s.b64 != nil { await s.analyze() } }
        }
        monitor.start(queue: DispatchQueue(label: "connuoc.lens.net"))
    }

    func reset() { userWater = nil; image = nil; b64 = nil; fish = nil; spot = nil; error = nil; offline = false; marks = nil; measured = nil; job = nil; pollTask?.cancel() }

    /// thu nhỏ ≤ 1024 px, JPEG 0,85 (không còn EXIF / vị trí trong ảnh)
    func set(_ img: UIImage) {
        let k = min(1, 1024 / max(img.size.width, img.size.height))
        let sz = CGSize(width: (img.size.width * k).rounded(), height: (img.size.height * k).rounded())
        let fmt = UIGraphicsImageRendererFormat(); fmt.scale = 1
        let small = UIGraphicsImageRenderer(size: sz, format: fmt).image { _ in img.draw(in: CGRect(origin: .zero, size: sz)) }
        guard let data = small.jpegData(compressionQuality: 0.85) else { error = "Không đọc được ảnh"; return }
        let m = mode; reset(); mode = m
        image = small; px = sz; b64 = data.base64EncodedString()
        Task { await analyze() }
    }

    func analyze() async {
        guard let b64, !busy else { return }
        busy = true; error = nil; defer { busy = false }
        // người dùng BẬT "Đóng góp kết quả" (chỉ soi chỗ câu) → máy chủ lưu mức + dấu hiệu, KHÔNG ảnh, vị trí làm tròn ~100 m
        let consent: Bool = mode == "spot" && UserDefaults.standard.bool(forKey: "lens_consent")
        let ctx: String = consent ? "{\"consent\":true}" : "{}"
        let raw = await Engine.shared.callAsync("lensVision", [mode, b64, ref, ctx])
        guard let r = LensJSON.decode(LensReply.self, raw) else { error = "Máy chủ trả lời không hợp lệ"; return }
        if r.offline == true { offline = true; return }
        offline = false
        if let e = r.error { error = e; return }
        left = r.left
        if mode == "fish" {
            fish = LensJSON.decode(LensFishResult.self, r.v)
            if var m = fish?.marks { if ref != "none" { m.ref = ref }; if m.refA == nil { m.refA = [0.45, 0.8]; m.refB = [0.55, 0.8] }
                if m.mid == nil, let h = m.head, let t = m.tail { m.mid = LensMarks.mids(h, t) }; marks = m }
            measured = fish?.size
        } else {
            spot = LensJSON.decode(LensSpotResult.self, r.v)
            if userWaterOpts.isEmpty, let o = LensJSON.decode([String: LensUserWater].self, await Engine.shared.callAsync("lensUserWater")) { userWaterOpts = o }
            // MỘT lần bấm: máy chủ đã xếp hàng giám khảo AI → hỏi lại tới khi xong
            if let j = r.job, let id = j.id, j.status != "done" { job = j; pollTask?.cancel(); pollTask = Task { await poll(id) } }
        }
    }

    /// kết luận đang hiện: theo lựa chọn "Nước thực tế thế nào?" của người dùng nếu có
    var pol: LensPol? { if let u = userWater, let p = spot?.polBy?[u] { return p }; return spot?.pol }

    func measure() async {
        guard let marks, let key = fish?.top.first?.key else { return }
        let r = await Engine.shared.callAsync("lensMeasure", [LensJSON.encode(marks), Int(px.width), Int(px.height), key])
        measured = LensJSON.decode(LensSize.self, r)
    }

    private func poll(_ id: String) async {
        for i in 0..<120 {
            try? await Task.sleep(for: .seconds(i < 3 ? 3 : 6))
            if Task.isCancelled { return }
            guard let j = LensJSON.decode(LensJob.self, await Engine.shared.callAsync("lensJob", [id])), j.offline != true else { continue }
            if j.status == "done" {
                if var r = LensJSON.decode(LensSpotResult.self, j.v) { r.judgeErr = j.judgeErr; spot = r }
                job = nil; return
            }
            if j.status == "error" { spot?.pol?.pending = false; spot?.pending = false; spot?.judgeErr = j.error; job = nil; return }
            job = j
        }
        job = nil
    }
}

// MARK: - màn hình chính
struct LensView: View {
    @Environment(AppState.self) private var app
    @State private var m = LensModel()
    private let modes: [(String, String, String)] = [("spot", "🎯", "Chỗ câu"), ("fish", "🐟", "Con cá"), ("flow", "〰️", "Dòng chảy"), ("ar", "🧭", "Kính câu")]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    modePicker
                    switch m.mode {
                    case "flow": LensFlowView()
                    case "ar": LensARView(place: app.place)
                    default: LensPhotoView(m: m, place: app.place?.name)
                    }
                }
                .padding(16)
            }
            .background(Theme.bg.ignoresSafeArea())
            .navigationTitle("Ống kính")
            .navigationBarTitleDisplayMode(.inline)
        }
    }

    /// 4 nút chia đều, biểu tượng trên – chữ dưới (segmented bị cắt chữ "Dòng c…" trên máy hẹp).
    private var modePicker: some View {
        HStack(spacing: 4) {
            ForEach(modes, id: \.0) { md in
                let on = m.mode == md.0
                Button { if !on { m.mode = md.0 } } label: {
                    VStack(spacing: 2) {
                        Text(md.1).font(.title3)
                        Text(md.2).font(.caption.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    .frame(maxWidth: .infinity).padding(.vertical, 8)
                    .foregroundStyle(on ? Theme.bg : Theme.text)
                    .background(on ? Theme.teal : Color.clear, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                }
                .buttonStyle(PressStyle())
                .sensoryFeedback(.selection, trigger: on)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .padding(4)
        .background(Theme.card, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}

// MARK: - Soi chỗ câu / Soi con cá
struct LensPhotoView: View {
    @Bindable var m: LensModel
    var place: String?
    @State private var pick: PhotosPickerItem?
    @State private var camera = false
    @State private var smart = false
    @AppStorage("lens_consent") private var consent = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if m.image == nil {
                Card {
                    Text(m.mode == "fish" ? "Đặt cá nằm ngang, thấy rõ cả thân và đuôi. Để đo chiều dài, đặt cạnh cá một vật so cỡ." : "Đưa mặt nước và bờ vào khung, chụp chếch xuống mặt nước sát bờ (chụp ngang bị phản chiếu trời, sai màu nước). App tìm lục bình, cây ngã, rễ bần, trụ cầu, cống… rồi chỉ chỗ nên thả mồi.")
                        .font(.subheadline).foregroundStyle(Theme.mute)
                    if m.mode == "fish" { refChips }
                }
            }
            if let img = m.image { LensImageOverlay(m: m, image: img) }
            if m.mode == "spot" {
                Toggle(isOn: $consent) {
                    Text("Đóng góp kết quả (mức ô nhiễm, dấu hiệu) cho dữ liệu quan sát cộng đồng – không gửi ảnh, vị trí làm tròn ~100 m")
                        .font(.caption).foregroundStyle(Theme.mute)
                }
                .tint(Theme.teal)
                PrimaryButton(title: m.image == nil ? "🎯 Chụp thông minh (tự canh góc, khử phản chiếu)" : "🎯 Chụp thông minh lại") { smart = true }
            }
            HStack(spacing: 10) {
                PrimaryButton(title: m.mode == "spot" ? "📷 Camera thường" : (m.image == nil ? "📷 Chụp ảnh" : "📷 Chụp lại"), ghost: m.mode == "spot") { camera = true }
                PhotosPicker(selection: $pick, matching: .images) {
                    Text("🖼 Chọn ảnh").font(.body.weight(.bold)).frame(maxWidth: .infinity).padding(.vertical, 14)
                        .foregroundStyle(Theme.text).background(Theme.card2, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
            }
            if m.busy {
                AIThinking(steps: m.mode == "fish"
                           ? ["Đang gửi ảnh…", "Đang tách hình con cá…", "Đang so với 125 loài cá Việt Nam…", "Đang kiểm tra cá độc, loài quý hiếm…"]
                           : ["Đang gửi ảnh…", "Đang tách mặt nước, bờ…", "Đang đo rác nổi…", "Đang đọc màu nước sát bờ…", "Đang ghép với dữ liệu nơi câu…"],
                           title: "Đang phân tích")
            }
            if m.offline { Card(title: "📶 Không có sóng") { Text("Ảnh đang giữ tạm trên máy. Có sóng là tự gửi đi phân tích.").font(.subheadline).foregroundStyle(Theme.mute) } }
            if let e = m.error { Warn(text: e) }
            if let r = m.fish, m.mode == "fish" { LensFishCard(r: r, m: m) }
            if let r = m.spot, m.mode == "spot" { LensSpotCard(r: r, m: m, place: place) }
            if let l = m.left { Text("Còn \(l) lượt phân tích hôm nay.").font(.caption).foregroundStyle(Theme.mute) }
        }
        .sheet(isPresented: $camera) { CameraPicker { img in camera = false; if let img { m.set(img) } }.ignoresSafeArea() }
        .fullScreenCover(isPresented: $smart) { LensSmartCameraView { img in smart = false; if let img { m.set(img) } } }
        .onChange(of: pick) { _, it in
            guard let it else { return }
            Task { if let d = try? await it.loadTransferable(type: Data.self), let img = UIImage(data: d) { m.set(img) }; pick = nil }
        }
    }

    private var refChips: some View {
        FlowLayout(spacing: 8) { ForEach(lensRefs, id: \.0) { r in Chip(text: r.1, on: m.ref == r.0) { m.ref = r.0 } } }
    }
}

/// ảnh + vòng chỗ thả mồi (chỗ câu) hoặc chấm đo kéo được (con cá); toạ độ 0–1
struct LensImageOverlay: View {
    @Bindable var m: LensModel
    let image: UIImage
    var body: some View {
        Image(uiImage: image).resizable().scaledToFit()
            .overlay { GeometryReader { g in ZStack(alignment: .topLeading) { overlay(g.size) } } }
            .overlay { if m.busy || m.job != nil { ScanOverlay().transition(.opacity) } }
            .animation(.easeInOut(duration: 0.3), value: m.busy)
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    @ViewBuilder private func overlay(_ s: CGSize) -> some View {
        if m.mode == "spot", let r = m.spot {
            // mảng rác nổi (khung đỏ mờ)
            ForEach(Array((r.trash?.boxes ?? []).enumerated()), id: \.offset) { _, b in
                if b.count == 4 {
                    Rectangle().fill(Theme.coral.opacity(0.14)).overlay(Rectangle().stroke(Theme.coral, lineWidth: 2))
                        .frame(width: (b[2] - b[0]) * s.width, height: (b[3] - b[1]) * s.height)
                        .position(x: (b[0] + b[2]) / 2 * s.width, y: (b[1] + b[3]) / 2 * s.height)
                }
            }
            ForEach(r.zones) { z in
                let rect = CGRect(x: z.box[0] * s.width, y: z.box[1] * s.height, width: (z.box[2] - z.box[0]) * s.width, height: (z.box[3] - z.box[1]) * s.height)
                let c = z.fit == "Thử được" ? Theme.sun : Theme.teal
                Ellipse().stroke(c, style: StrokeStyle(lineWidth: 3, dash: z.fit == "Thử được" ? [6, 4] : []))
                    .frame(width: max(24, rect.width), height: max(18, rect.height)).position(x: rect.midX, y: rect.midY)
                Text("\(z.i)").font(.caption.weight(.heavy)).foregroundStyle(Theme.bg).frame(width: 22, height: 22).background(c, in: Circle())
                    .position(x: rect.midX, y: max(12, rect.minY))
            }
            ForEach(r.risks) { x in
                Rectangle().stroke(Theme.coral, style: StrokeStyle(lineWidth: 3, dash: [6, 4]))
                    .frame(width: (x.box[2] - x.box[0]) * s.width, height: (x.box[3] - x.box[1]) * s.height)
                    .position(x: (x.box[0] + x.box[2]) / 2 * s.width, y: (x.box[1] + x.box[3]) / 2 * s.height)
            }
        }
        if m.mode == "fish", let mk = m.marks {
            Path { p in
                let c = mk.curve
                if let f = c.first { p.move(to: pt(f, s)); for q in c.dropFirst() { p.addLine(to: pt(q, s)) } }
            }.stroke(Theme.teal, style: StrokeStyle(lineWidth: 2.5, dash: [6, 5]))
            Path { p in
                if let a = mk.refA, let b = mk.refB { p.move(to: pt(a, s)); p.addLine(to: pt(b, s)) }
            }.stroke(Theme.sun, style: StrokeStyle(lineWidth: 2, dash: [6, 5]))
            // 3 chấm nhỏ dọc thân: kéo theo sống lưng khi cá nằm cong
            ForEach(0..<(mk.mid?.count ?? 0), id: \.self) { i in
                if let v = m.marks?.mid?[i] {
                    Circle().fill(Theme.teal).overlay(Circle().stroke(Color.black.opacity(0.5), lineWidth: 1.5)).frame(width: 18, height: 18)
                        .frame(width: 36, height: 36).contentShape(Circle())
                        .position(pt(v, s))
                        .gesture(DragGesture()
                            .onChanged { g in m.marks?.mid?[i] = [min(1, max(0, g.location.x / s.width)), min(1, max(0, g.location.y / s.height))]; m.marks?.midEdited = true }
                            .onEnded { _ in Task { await m.measure() } })
                }
            }
            handle(\.head, Theme.teal, s); handle(\.tail, Theme.teal, s); handle(\.refA, Theme.sun, s); handle(\.refB, Theme.sun, s)
        }
    }

    private func pt(_ v: [Double], _ s: CGSize) -> CGPoint { CGPoint(x: v[0] * s.width, y: v[1] * s.height) }

    @ViewBuilder private func handle(_ kp: WritableKeyPath<LensMarks, [Double]?>, _ c: Color, _ s: CGSize) -> some View {
        if let v = m.marks?[keyPath: kp] {
            Circle().fill(c.opacity(0.25)).overlay(Circle().stroke(c, lineWidth: 3)).frame(width: 30, height: 30)
                .position(pt(v, s))
                .gesture(DragGesture()
                    .onChanged { g in
                        m.marks?[keyPath: kp] = [min(1, max(0, g.location.x / s.width)), min(1, max(0, g.location.y / s.height))]
                        // chưa uốn thân: chấm giữa dàn đều theo đầu/đuôi
                        if (kp == \LensMarks.head || kp == \LensMarks.tail), m.marks?.midEdited != true, let h = m.marks?.head, let t = m.marks?.tail {
                            m.marks?.mid = LensMarks.mids(h, t)
                        }
                    }
                    .onEnded { _ in Task { await m.measure() } })
        }
    }
}

struct LensFishCard: View {
    let r: LensFishResult
    @Bindable var m: LensModel
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let w = r.warn {
                VStack(alignment: .leading, spacing: 6) {
                    Text(w.level == "deadly" ? "⛔ KHÔNG ĂN" : w.level == "venom" ? "⚠️ Có gai/ngòi độc · \(w.name)" : "🛡️ Loài quý hiếm · \(w.name)").font(.headline).foregroundStyle(w.level == "protected" ? Theme.sun : Theme.coral)
                    Text(w.msg).font(.subheadline)
                    ForEach(w.todo ?? [], id: \.self) { Text("• " + $0).font(.subheadline) }
                }
                .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                .background((w.level == "protected" ? Theme.sun : Theme.coral).opacity(0.14), in: RoundedRectangle(cornerRadius: 16))
            }
            Card(title: r.open != nil ? "Nhận diện mở rộng" : r.uncertain ? "Không nhận ra chắc chắn" : "Có thể là") {
                if let o = r.ood { (Text(o.n).bold() + Text(" – " + o.d)).font(.caption).foregroundStyle(Theme.sun) }
                if let g = r.group {
                    (Text(g.n).bold() + Text(" \(Int((g.p * 100).rounded()))% – nhiều khả năng ") + Text(g.likely).bold()).font(.subheadline)
                }
                HStack(spacing: 6) {
                    if r.uncertain { Tag(text: "Chưa chắc") } else if r.edible { Tag(text: "✓ Ăn được") }
                    if let s = m.measured { Tag(text: "\(Fmt.n1(s.cm)) cm · ~\(s.g >= 1000 ? Fmt.n1(s.g / 1000) + " kg" : "\(Int(s.g)) g")") }
                    if r.protected == true { Tag(text: "Thả lại") }
                }
                ForEach(r.top) { t in
                    HStack { Text(t.name).font(.subheadline.weight(.semibold)); Spacer(); Text("\(Int((t.p * 100).rounded()))%").foregroundStyle(Theme.mute) }
                    ProgressView(value: t.p).tint(t.level == "deadly" ? Theme.coral : Theme.teal)
                    if let sci = t.sci { Text(sci + ((t.local ?? 0) > 0 ? " · có ghi nhận quanh đây" : "")).font(.caption).foregroundStyle(Theme.mute) }
                }
                if let b = r.best { Text("Giờ cá ăn tốt hôm nay: \(LensJSON.hm(b.from))–\(LensJSON.hm(b.to))").font(.caption).foregroundStyle(Theme.sun) }
                if r.uncertain && r.ood == nil { Text("Thử lại: đặt cá nằm ngang trên nền trơn, thấy rõ vây lưng và đuôi. Chưa rõ loài thì không ăn nếu cá có dáng tròn phình, da trơn không vảy (dấu hiệu cá nóc).").font(.caption).foregroundStyle(Theme.mute) }
            }
            if m.marks != nil {
                Card(title: "📏 Đo chiều dài") {
                    if let s = m.measured { Text("\(Fmt.n1(s.cm)) cm ± \(Int(s.err)) cm").font(.title2.weight(.heavy)).foregroundStyle(Theme.teal)
                        if s.small { Text("Cá còn nhỏ, nên thả lại.").font(.caption).foregroundStyle(Theme.sun) } }
                    if m.ref == "none", let auto = m.marks?.ref, auto != "none" { Text("Vật so cỡ do app tự nhận (\(lensRefs.first { $0.0 == auto }?.1 ?? auto)) – kiểm tra lại 2 chấm vàng cho đúng 2 đầu vật.").font(.caption).foregroundStyle(Theme.sun) }
                    Text("Chấm xanh to: mõm và chót đuôi. 3 chấm nhỏ: kéo dọc sống lưng nếu cá nằm cong. Chấm vàng: 2 đầu vật so cỡ.").font(.caption).foregroundStyle(Theme.mute)
                    FlowLayout(spacing: 8) { ForEach(lensRefs, id: \.0) { rf in Chip(text: rf.1, on: m.marks?.ref == rf.0) { m.marks?.ref = rf.0; Task { await m.measure() } } } }
                }
            }
            Text((r.note ?? "") + " Kết quả nhận diện chỉ để tham khảo.").font(.caption2).foregroundStyle(Theme.mute)
        }
    }
}

struct LensSpotCard: View {
    let r: LensSpotResult
    @Bindable var m: LensModel
    var place: String?
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if r.noWater == true && m.job == nil { Card(title: "Không thấy mặt nước") { Text("Hãy chụp lại, đưa cả mặt nước và bờ vào khung.").font(.subheadline).foregroundStyle(Theme.mute) } }
            else {
                if let p = m.pol { LensPolCard(p: p, job: m.job, err: r.judgeErr) }
                FlowLayout(spacing: 6) {
                    if let u = m.userWater.flatMap({ m.userWaterOpts[$0] }) { Tag(text: "💧 " + u.n + " (bạn báo)") } else if let w = r.water { Tag(text: "💧 " + w.n) }
                    if let t = r.trash { Tag(text: "🗑 " + t.n) }
                    ForEach(r.risks) { Tag(text: "⚠ " + $0.n) }
                }
                if !m.userWaterOpts.isEmpty {
                    Card(title: "Nước thực tế thế nào? (ảnh không ngửi được mùi)") {
                        FlowLayout(spacing: 8) {
                            ForEach(["den", "phusa", "tao", "ok"], id: \.self) { k in
                                if let o = m.userWaterOpts[k] { Chip(text: o.n, on: m.userWater == k) { m.userWater = m.userWater == k ? nil : k } }
                            }
                        }
                        Text("Chọn để kết luận ở trên tính cả điều bạn thấy / ngửi tại chỗ.").font(.caption).foregroundStyle(Theme.mute)
                    }
                }
                if r.zones.isEmpty && m.job == nil { Card(title: "Chưa thấy chỗ đặc biệt") { Text("Không thấy lục bình, cây ngã, trụ cầu… chạm mặt nước. Thử câu sát bờ có bóng râm.").font(.subheadline).foregroundStyle(Theme.mute) } }
                ForEach(r.zones) { z in
                    Card {
                        HStack { Text("\(z.i). \(z.n)").font(.headline); Spacer(); Text(z.fit).font(.subheadline.weight(.bold)).foregroundStyle(z.fit == "Thử được" || z.fit == "Chỉ câu giải trí" ? Theme.sun : Theme.teal) }
                        Text("Vì sao: \(z.why) · \(z.layer)").font(.caption).foregroundStyle(Theme.mute)
                        FlowLayout(spacing: 6) { ForEach(z.species) { Tag(text: $0.name + ($0.local ? " ✓" : "")) } }
                        Text(z.tip).font(.subheadline)
                        if let b = z.best, let f = z.species.first { Text("Giờ tốt hôm nay cho \(f.name.lowercased()): \(LensJSON.hm(b.from))–\(LensJSON.hm(b.to))").font(.caption).foregroundStyle(Theme.sun) }
                    }
                }
                ForEach(r.risks) { x in Warn(text: "⚠ \(x.n): \(x.tip)") }
                if let sr = r.siteRisk {
                    Card(title: "🗺️ Dữ liệu bản đồ nơi này: " + sr.n) {
                        if let w = sr.why, !w.isEmpty { Text(w.joined(separator: " · ")).font(.caption) }
                        Text("Theo tin báo, nguồn thải dọc dòng chảy – đã gộp vào kết luận ở trên.").font(.caption2).foregroundStyle(Theme.mute)
                    }
                }
            }
        }
    }
}

/// thẻ KẾT LUẬN duy nhất: mức ô nhiễm 0–4, dấu hiệu (kèm nguồn), mùi, có nên ăn, việc nên làm
struct LensPolCard: View {
    let p: LensPol
    var job: LensJob?
    var err: String?
    private var tint: Color { p.lv >= 3 ? Theme.coral : p.lv >= 1 ? Theme.sun : Theme.teal }
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("\(p.ic) \(p.n) (\(p.lv)/4)").font(.headline).foregroundStyle(tint)
            if job != nil || p.pending == true {
                HStack(spacing: 10) {
                    AIOrb(size: 24)
                    ShimmerText(text: job?.status == "queue" && (job?.pos ?? 0) > 1 ? "Đang xếp hàng: thứ \(job?.pos ?? 0)" : "AI đang xem kỹ ảnh… (khoảng 1 phút)")
                }
                Text("Kết quả sẽ tự cập nhật, có thể chuyển tab.").font(.caption2).foregroundStyle(Theme.mute)
            }
            if let n = p.note, !n.isEmpty { Text("🤖 " + n).font(.subheadline).italic() }
            Text(p.d).font(.subheadline)
            ForEach(p.signs) { s in Text("• \(s.n)  ").font(.subheadline) + Text("· \(s.src)").font(.caption).foregroundColor(Theme.mute) }
            if let sm = p.smell { Text("👃 " + sm).font(.subheadline) }
            Text("🍽️ Ăn cá câu ở đây: ").font(.subheadline) + Text(p.eat.n).font(.subheadline.weight(.bold))
            ForEach(p.todo, id: \.self) { Text("• " + $0).font(.subheadline) }
            if let e = err { Text("AI xem ảnh lỗi (\(e)) – kết luận chỉ dựa trên đo ảnh và dữ liệu.").font(.caption2).foregroundStyle(Theme.mute) }
            Text("Căn cứ: \(p.src ?? "đo ảnh"). Mô hình mã nguồn mở chạy trên máy chủ Con Nước – chỉ để tham khảo, không thay xét nghiệm.").font(.caption2).foregroundStyle(Theme.mute)
        }
        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
        .background(tint.opacity(p.lv >= 2 ? 0.16 : 0.10), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(tint.opacity(0.5), lineWidth: 1))
    }
}

/// chụp ảnh bằng camera hệ thống
struct CameraPicker: UIViewControllerRepresentable {
    var done: (UIImage?) -> Void
    func makeUIViewController(context: Context) -> UIImagePickerController {
        let p = UIImagePickerController()
        p.sourceType = UIImagePickerController.isSourceTypeAvailable(.camera) ? .camera : .photoLibrary
        p.delegate = context.coordinator
        return p
    }
    func updateUIViewController(_ vc: UIImagePickerController, context: Context) {}
    func makeCoordinator() -> Coord { Coord(done: done) }
    final class Coord: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let done: (UIImage?) -> Void
        init(done: @escaping (UIImage?) -> Void) { self.done = done }
        func imagePickerController(_ p: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) { done(info[.originalImage] as? UIImage) }
        func imagePickerControllerDidCancel(_ p: UIImagePickerController) { done(nil) }
    }
}


// MARK: - Chụp thông minh (soi chỗ câu): tự canh góc nghiêng ≥ 50° + ghép 5 khung bỏ ánh loá (như src/lens.js lensFuse)
enum LensFuseCore {
    /// bufs: N ảnh RGBA cùng cỡ → mỗi điểm ảnh lấy khung tối thứ 2 theo độ sáng (bỏ ánh loá lấp lánh, không làm tối cả ảnh)
    static func fuse(_ bufs: [[UInt8]]) -> [UInt8] {
        guard let first = bufs.first else { return [] }
        let n = bufs.count
        if n == 1 { return first }
        var out = [UInt8](repeating: 255, count: first.count)
        var i = 0
        while i + 3 < first.count {
            var m0 = Int.max, m1 = Int.max, i0 = 0, i1 = 0
            for f in 0..<n {
                let b = bufs[f]
                let l = Int(b[i]) * 299 + Int(b[i + 1]) * 587 + Int(b[i + 2]) * 114
                if l < m0 { m1 = m0; i1 = i0; m0 = l; i0 = f } else if l < m1 { m1 = l; i1 = f }
            }
            let b = bufs[n >= 2 ? i1 : i0]
            out[i] = b[i]; out[i + 1] = b[i + 1]; out[i + 2] = b[i + 2]
            i += 4
        }
        return out
    }
}

enum LensFuse {
    static let ci = CIContext()
    static func rgba(_ img: CGImage, _ w: Int, _ h: Int) -> [UInt8] {
        var buf = [UInt8](repeating: 0, count: w * h * 4)
        buf.withUnsafeMutableBytes { p in
            if let ctx = CGContext(data: p.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                                   space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) {
                ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
            }
        }
        return buf
    }
    static func fuse(_ frames: [CGImage]) -> CGImage? {
        guard let f0 = frames.first else { return nil }
        let w = f0.width, h = f0.height
        let out = LensFuseCore.fuse(frames.map { rgba($0, w, h) })
        guard let prov = CGDataProvider(data: Data(out) as CFData) else { return nil }
        return CGImage(width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: w * 4, space: CGColorSpaceCreateDeviceRGB(),
                       bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue), provider: prov, decode: nil,
                       shouldInterpolate: false, intent: .defaultIntent)
    }
}

@MainActor @Observable final class LensSmartModel {
    // như LENS_SHOT (src/lens.js): nghiêng ≥ 45°, rung ≤ 4° trong 0,6 s thì tự chụp
    static let minPitch = 45.0, maxPitch = 88.0, steadyDeg = 4.0, steadyS = 0.6
    let cam = LensCamera()
    var pitch: Double?
    var hold = 0.0                // 0…1: đã giữ yên trong vùng đích bao lâu (vòng tiến độ)
    var count = 0
    var shooting = false
    var failed = false
    var noSensor = false
    var onDone: ((UIImage) -> Void)?
    @ObservationIgnored private let motion = CMMotionManager()
    @ObservationIgnored private var anchor: Double?
    @ObservationIgnored private var since = 0.0
    @ObservationIgnored nonisolated(unsafe) private var want = 0
    @ObservationIgnored nonisolated(unsafe) private var last = 0.0
    @ObservationIgnored nonisolated(unsafe) private var grabbed: [CGImage] = []

    /// gợi ý ngắn (1–3 chữ)
    var hint: String {
        if failed { return "Không mở được camera" }
        if shooting { return "Đang chụp \(count)/5" }
        guard let p = pitch else { return noSensor ? "Bấm để chụp" : "…" }
        if p < Self.minPitch { return "Chúc máy xuống" }
        if p > Self.maxPitch { return "Ngẩng lên chút" }
        return "Giữ yên"
    }
    var inZone: Bool { pitch.map { $0 >= Self.minPitch && $0 <= Self.maxPitch } ?? false }

    func start() async {
        if motion.isDeviceMotionAvailable {
            motion.deviceMotionUpdateInterval = 1.0 / 30
            motion.startDeviceMotionUpdates(to: .main) { [weak self] d, _ in
                guard let self, let g = d?.gravity else { return }
                let raw = asin(max(-1, min(1, -g.z))) * 180 / .pi      // trục camera sau = -z của máy
                // lọc nhẹ rung tay để chấm không giật
                let p = self.pitch.map { $0 * 0.7 + raw * 0.3 } ?? raw
                self.pitch = p
                self.check(p, CACurrentMediaTime())
            }
        } else { noSensor = true }
        cam.onFrame = { [weak self] pb in self?.frame(pb) }
        if await cam.start() == false { failed = true }
    }
    func stop() { cam.stop(); motion.stopDeviceMotionUpdates() }
    func shootNow() { guard !shooting else { return }; shooting = true; hold = 1; grabbed = []; want = 5 }

    private func check(_ p: Double, _ now: Double) {
        guard !shooting else { return }
        guard p >= Self.minPitch && p <= Self.maxPitch else { anchor = nil; hold = 0; return }
        if let a = anchor, abs(p - a) <= Self.steadyDeg {
            hold = min(1, (now - since) / Self.steadyS)
            if hold >= 1 { UIImpactFeedbackGenerator(style: .medium).impactOccurred(); shootNow() }
        } else { anchor = p; since = now; hold = 0 }
    }

    nonisolated private func frame(_ pb: CVPixelBuffer) {
        guard want > 0 else { return }
        let now = CACurrentMediaTime(); if now - last < 0.11 { return }; last = now
        let img = CIImage(cvPixelBuffer: pb)
        let k = min(1, 1024 / max(img.extent.width, img.extent.height))
        let sc = img.transformed(by: CGAffineTransform(scaleX: k, y: k))
        guard let cg = LensFuse.ci.createCGImage(sc, from: sc.extent) else { return }
        grabbed.append(cg); want -= 1
        let n = grabbed.count
        Task { @MainActor in self.count = n; if n >= 5 { self.finish() } }
    }

    private func finish() {
        let frames = grabbed; grabbed = []; stop()
        guard let out = LensFuse.fuse(frames) else { shooting = false; hold = 0; return }
        onDone?(UIImage(cgImage: out))
    }
}

/// "Thước thuỷ": vòng đích cố định giữa màn hình, chấm di chuyển theo góc nghiêng.
/// Cần chúc máy xuống → chấm nằm DƯỚI vòng; chúc xuống thì chấm đi lên vào vòng. Vào vòng: xanh + vòng sáng chạy đầy rồi tự chụp.
struct LensTiltTarget: View {
    let pitch: Double?
    let hold: Double
    let ok: Bool
    private let R: CGFloat = 46
    var body: some View {
        let lo = LensSmartModel.minPitch, hi = LensSmartModel.maxPitch, mid = (lo + hi) / 2
        // trong vùng đạt: chấm luôn nằm trong vòng; ngoài vùng: càng lệch càng xa vòng (6 pt/độ)
        let dy: CGFloat = pitch.map { p -> CGFloat in
            if p < lo { return min(170, R + CGFloat(lo - p) * 6) }
            if p > hi { return -min(170, R + CGFloat(p - hi) * 6) }
            return CGFloat((mid - p) / ((hi - lo) / 2)) * (R - 16)
        } ?? 0
        let col = ok ? Theme.teal : Color.white
        ZStack {
            // dải đường ray dọc + vòng đích
            Capsule().fill(.white.opacity(0.18)).frame(width: 4, height: 360)
            Circle().stroke(.white.opacity(0.35), lineWidth: 3).frame(width: R * 2, height: R * 2)
            Circle().trim(from: 0, to: hold).stroke(Theme.teal, style: StrokeStyle(lineWidth: 7, lineCap: .round))
                .rotationEffect(.degrees(-90)).frame(width: R * 2, height: R * 2)
            // chấm = hướng máy đang nhìn
            Circle().fill(col).frame(width: 30, height: 30).shadow(color: .black.opacity(0.4), radius: 4)
                .offset(y: dy).animation(.interactiveSpring(response: 0.25), value: dy)
            if !ok, pitch != nil {
                Image(systemName: dy > 0 ? "arrow.up" : "arrow.down").font(.title2.bold()).foregroundStyle(.white.opacity(0.85))
                    .offset(y: dy > 0 ? dy - 40 : dy + 40)
            }
        }
        .frame(height: 380)
    }
}

struct LensSmartCameraView: View {
    var done: (UIImage?) -> Void
    @State private var s = LensSmartModel()
    var body: some View {
        ZStack {
            LensPreview(session: s.cam.session).ignoresSafeArea()
            LensTiltTarget(pitch: s.pitch, hold: s.hold, ok: s.inZone)
            VStack(spacing: 12) {
                Spacer()
                Text(s.hint).font(.title3.bold()).foregroundStyle(s.inZone ? Theme.teal : .white)
                    .padding(.horizontal, 18).padding(.vertical, 10).background(.black.opacity(0.55), in: Capsule())
                HStack(spacing: 12) {
                    PrimaryButton(title: "Huỷ", ghost: true) { s.stop(); done(nil) }
                    // luôn có nút chụp tay – không bắt buộc phải canh góc
                    PrimaryButton(title: "Chụp ngay") { s.shootNow() }.disabled(s.shooting)
                }
            }
            .padding()
        }
        .background(Color.black)
        .task { s.onDone = { img in done(img) }; await s.start(); if s.failed { done(nil) } }
        .onDisappear { s.stop() }
    }
}

// MARK: - camera dùng chung (Đo dòng chảy, Kính câu)
final class LensCamera: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
    let session = AVCaptureSession()
    private let out = AVCaptureVideoDataOutput()
    private let q = DispatchQueue(label: "connuoc.lens.cam")
    var onFrame: ((CVPixelBuffer) -> Void)?
    private(set) var fov: Double = 65
    private(set) var ok = false

    func start() async -> Bool {
        let granted: Bool
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: granted = true
        case .notDetermined: granted = await AVCaptureDevice.requestAccess(for: .video)
        default: granted = false
        }
        guard granted, let dev = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back),
              let input = try? AVCaptureDeviceInput(device: dev) else { return false }
        fov = Double(dev.activeFormat.videoFieldOfView)
        session.beginConfiguration()
        session.sessionPreset = .hd1280x720
        if session.canAddInput(input) { session.addInput(input) }
        out.alwaysDiscardsLateVideoFrames = true
        out.setSampleBufferDelegate(self, queue: q)
        if session.canAddOutput(out) { session.addOutput(out) }
        if let c = out.connection(with: .video), c.isVideoRotationAngleSupported(90) { c.videoRotationAngle = 90 }   // khung dọc như màn hình
        session.commitConfiguration()
        q.async { self.session.startRunning() }
        ok = true
        return true
    }
    func stop() { q.async { if self.session.isRunning { self.session.stopRunning() } } }
    func captureOutput(_ o: AVCaptureOutput, didOutput sb: CMSampleBuffer, from c: AVCaptureConnection) {
        if let pb = CMSampleBufferGetImageBuffer(sb) { onFrame?(pb) }
    }
}

struct LensPreview: UIViewRepresentable {
    let session: AVCaptureSession
    func makeUIView(context: Context) -> PreviewView { let v = PreviewView(); v.layer0.session = session; v.layer0.videoGravity = .resizeAspect; return v }
    func updateUIView(_ v: PreviewView, context: Context) {}
    final class PreviewView: UIView {
        override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
        var layer0: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer }
    }
}

// MARK: - Đo dòng chảy (tính như src/lensflow.js)
enum LensFlowMath {
    /// điểm ảnh (u,v) → mặt nước; pitch: độ nghiêng xuống so với phương ngang; h: độ cao (m); fovL: góc nhìn cạnh dài
    static func ground(_ u: Double, _ v: Double, _ w: Double, _ h: Double, pitch: Double, hM: Double, fovL: Double) -> (Double, Double)? {
        let f = (max(w, h) / 2) / tan(fovL * .pi / 360)
        let rx = (u - w / 2) / f, ry = (v - h / 2) / f, t0 = pitch * .pi / 180
        let yd = ry * cos(t0) + sin(t0), z = cos(t0) - ry * sin(t0)
        guard yd > 1e-3 else { return nil }
        let t = hM / yd
        return (rx * t, z * t)
    }
    /// tốc độ (m/s): trung bình 70% bước giữa; cv = độ không đều
    static func speed(_ pts: [(Double, Double)], fps: Double, w: Double, h: Double, pitch: Double, hM: Double, fovL: Double) -> (v: Double, cv: Double)? {
        let g = pts.compactMap { ground($0.0, $0.1, w, h, pitch: pitch, hM: hM, fovL: fovL) }
        guard g.count >= 4 else { return nil }
        var st: [Double] = []
        for i in 1..<g.count { st.append(hypot(g[i].0 - g[i - 1].0, g[i].1 - g[i - 1].1) * fps) }
        let s = st.sorted(); let a = Int(Double(s.count) * 0.15), b = max(a + 1, Int(ceil(Double(s.count) * 0.85)))
        let mid = Array(s[a..<min(b, s.count)]); let v = mid.reduce(0, +) / Double(mid.count)
        let mean = st.reduce(0, +) / Double(st.count); let sd = sqrt(st.reduce(0) { $0 + ($1 - mean) * ($1 - mean) } / Double(st.count))
        return ((v * 100).rounded() / 100, mean > 0 ? sd / mean : 9)
    }
}

@MainActor @Observable final class LensFlowModel {
    let cam = LensCamera()
    var camOK: Bool?
    var target: CGPoint?          // 0–1, gốc trên-trái
    var recording = false
    var progress = 0.0
    var pitch: Double?
    var height = 1.4
    var speed: Double?
    var manual = false
    var rig: LensRig?
    var error: String?
    var track: [CGPoint] = []
    @ObservationIgnored private let motion = CMMotionManager()
    @ObservationIgnored nonisolated(unsafe) private var frames: [(Double, Double)] = []
    @ObservationIgnored nonisolated(unsafe) private var bufSize = CGSize.zero
    @ObservationIgnored nonisolated(unsafe) private var lastT = 0.0
    @ObservationIgnored nonisolated(unsafe) private var live = false
    @ObservationIgnored nonisolated(unsafe) private var obs: VNDetectedObjectObservation?
    @ObservationIgnored nonisolated(unsafe) private var pmin = 90.0
    @ObservationIgnored nonisolated(unsafe) private var pmax = 0.0

    func start() async {
        if motion.isDeviceMotionAvailable {
            motion.deviceMotionUpdateInterval = 1.0 / 20
            motion.startDeviceMotionUpdates(to: .main) { [weak self] d, _ in
                guard let self, let g = d?.gravity else { return }
                // trục camera sau = -z của máy; góc nghiêng xuống = asin(-g.z)
                let p = asin(max(-1, min(1, -g.z))) * 180 / .pi
                self.pitch = p
                if self.live { self.pmin = min(self.pmin, p); self.pmax = max(self.pmax, p) }
            }
        }
        cam.onFrame = { [weak self] pb in self?.frame(pb) }
        camOK = await cam.start()
        if camOK == false { manual = true; error = "Không mở được camera – dùng cách đo tay." }
    }
    func stop() { cam.stop(); motion.stopDeviceMotionUpdates(); live = false }

    nonisolated private func frame(_ pb: CVPixelBuffer) {
        guard live, let o = obs else { return }
        let now = CACurrentMediaTime(); if now - lastT < 1.0 / 12 { return }; lastT = now
        let r = VNTrackObjectRequest(detectedObjectObservation: o); r.trackingLevel = .accurate
        try? VNSequenceRequestHandler().perform([r], on: pb, orientation: .up)
        guard let n = r.results?.first as? VNDetectedObjectObservation else { return }
        obs = n
        let w = Double(CVPixelBufferGetWidth(pb)), h = Double(CVPixelBufferGetHeight(pb))
        bufSize = CGSize(width: w, height: h)
        let c = CGPoint(x: n.boundingBox.midX, y: 1 - n.boundingBox.midY)     // Vision: gốc dưới-trái
        frames.append((Double(c.x) * w, Double(c.y) * h))
        Task { @MainActor in self.track.append(c) }
    }

    func record() async {
        guard let t = target else { return }
        guard let p0 = pitch else { error = "Chưa đọc được góc nghiêng của máy – thử đo tay."; manual = true; return }
        error = nil; speed = nil; rig = nil; track = [t]; frames = []; pmin = p0; pmax = p0
        obs = VNDetectedObjectObservation(boundingBox: CGRect(x: t.x - 0.03, y: (1 - t.y) - 0.03, width: 0.06, height: 0.06))
        recording = true; live = true
        for i in 0..<50 { try? await Task.sleep(for: .milliseconds(100)); progress = Double(i + 1) / 50 }
        live = false; recording = false
        let pts = frames
        guard pmax - pmin <= 12 else { error = "Máy bị nghiêng/rung khi đo – giữ máy yên rồi đo lại."; return }
        guard let s = LensFlowMath.speed(pts, fps: 12, w: Double(bufSize.width), h: Double(bufSize.height), pitch: (pmin + pmax) / 2, hM: height, fovL: cam.fov), s.cv <= 0.9 else {
            error = "Không bám được vật trôi – chọn vật rõ hơn (bọt trắng, lá) rồi đo lại."; target = nil; return
        }
        await finish(s.v)
    }

    func finish(_ v: Double) async {
        speed = v
        rig = LensJSON.decode(LensRig.self, await Engine.shared.callAsync("lensRig", [String(v)]))
    }
}

struct LensFlowView: View {
    @State private var f = LensFlowModel()
    @State private var dist = "5"
    @State private var secs = ""
    private let heights: [(Double, String)] = [(0.8, "Ngồi sát nước"), (1.4, "Đứng trên bờ"), (3, "Cầu thấp"), (6, "Cầu cao")]

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let v = f.speed { result(v) }
            else if f.manual { manualCard }
            else {
                Card {
                    Text("Giữ máy ngang ngực, chĩa xuống mặt nước (nghiêng 25–60°). Chạm vào bọt, lá hoặc rác đang trôi, rồi bấm Đo 5 giây.").font(.subheadline).foregroundStyle(Theme.mute)
                    FlowLayout(spacing: 8) { ForEach(heights, id: \.0) { h in Chip(text: "\(h.1) (\(Fmt.n1(h.0)) m)", on: f.height == h.0) { f.height = h.0 } } }
                }
                GeometryReader { g in
                    ZStack(alignment: .topLeading) {
                        LensPreview(session: f.cam.session)
                        Path { p in for (i, c) in f.track.enumerated() { let q = CGPoint(x: c.x * g.size.width, y: c.y * g.size.height); i == 0 ? p.move(to: q) : p.addLine(to: q) } }
                            .stroke(Theme.teal, style: StrokeStyle(lineWidth: 3, dash: [6, 6]))
                        if let t = f.track.last ?? f.target { Circle().stroke(Theme.teal, lineWidth: 3).frame(width: 34, height: 34).position(x: t.x * g.size.width, y: t.y * g.size.height) }
                        HStack {
                            Tag(text: f.pitch.map { "Nghiêng \(Int($0))° \($0 >= 25 && $0 <= 60 ? "✓" : "(nên 25–60°)")" } ?? "Nghiêng —")
                            Spacer()
                            Tag(text: f.recording ? "● Đang đo \(Fmt.n1(f.progress * 5)) / 5 s" : f.target == nil ? "Chạm vào vật trôi" : "Đã chọn vật trôi")
                        }.padding(8)
                    }
                    .contentShape(Rectangle())
                    .onTapGesture { loc in if !f.recording { f.target = CGPoint(x: loc.x / g.size.width, y: loc.y / g.size.height); f.track = [] } }
                }
                .aspectRatio(9.0 / 16.0, contentMode: .fit)
                .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                PrimaryButton(title: "⏺ Đo 5 giây") { Task { await f.record() } }.disabled(f.target == nil || f.recording).opacity(f.target == nil ? 0.4 : 1)
                if let e = f.error { Warn(text: e) }
                PrimaryButton(title: "✋ Không dùng camera – đo tay", ghost: true) { f.stop(); f.manual = true }
            }
        }
        .task { if f.camOK == nil { await f.start() } }
        .onDisappear { f.stop() }
    }

    private var manualCard: some View {
        Card(title: "✋ Đo tay") {
            Text("Thả một chiếc lá hoặc que xuống nước, đếm số giây nó trôi hết một đoạn bờ đã biết dài (ví dụ 5 bước chân ≈ 3,5 m).").font(.subheadline).foregroundStyle(Theme.mute)
            HStack {
                TextField("Quãng đường (m)", text: $dist).keyboardType(.decimalPad).textFieldStyle(.roundedBorder)
                TextField("Số giây", text: $secs).keyboardType(.decimalPad).textFieldStyle(.roundedBorder)
            }
            PrimaryButton(title: "Tính tốc độ") {
                let m = Double(dist.replacingOccurrences(of: ",", with: ".")) ?? 0, s = Double(secs.replacingOccurrences(of: ",", with: ".")) ?? 0
                if m > 0, s > 0 { Task { await f.finish((m / s * 100).rounded() / 100) } } else { f.error = "Nhập quãng đường (m) và số giây lớn hơn 0." }
            }
            if let e = f.error { Warn(text: e) }
            if f.camOK == true { PrimaryButton(title: "📷 Đo bằng camera", ghost: true) { f.manual = false; f.error = nil } }
        }
    }

    @ViewBuilder private func result(_ v: Double) -> some View {
        Card(title: "Tốc độ mặt nước") {
            Text("\(Fmt.n1(v)) m/s").font(.largeTitle.weight(.heavy)).foregroundStyle(Theme.teal)
            if let r = f.rig { Tag(text: "\(r.level) · khoảng \(Fmt.n1(v * 0.7))–\(Fmt.n1(v * 1.3))") }
        }
        if let r = f.rig {
            Card(title: "🎣 Đồ nghề") {
                Text("Câu đáy / lăng xê: chì \(Int(r.bottom[0]))–\(Int(r.bottom[1])) g" + (r.float.map { " · câu phao: phao \(Int($0[0]))–\(Int($0[1])) g" } ?? ""))
                Text(r.note + " Tốc độ sát đáy thường chậm hơn mặt nước 15–20%.").font(.caption).foregroundStyle(Theme.mute)
            }
            if let fi = r.fish {
                Card(title: "🐟 Loài hợp dòng này") {
                    Text(fi.like.isEmpty ? "—" : fi.like.joined(separator: ", ") + (fi.flowing ? " (thích nước chảy)" : " (thích nước lặng)"))
                    if !fi.avoid.isEmpty { Text("Ít hợp: " + fi.avoid.joined(separator: ", ")).font(.caption).foregroundStyle(Theme.mute) }
                }
            }
        }
        PrimaryButton(title: "Đo lại", ghost: true) { f.speed = nil; f.rig = nil; f.target = nil; f.track = []; f.error = nil }
    }
}

// MARK: - Kính câu (tính như src/lensar.js)
@MainActor @Observable final class LensARModel: NSObject, CLLocationManagerDelegate {
    let cam = LensCamera()
    var camOK: Bool?
    var heading: Double?
    var ctx: LensContext?
    var loading = false
    var on: Set<String> = ["flow", "wind", "sun", "risk", "junction", "spot"]
    @ObservationIgnored private let loc = CLLocationManager()

    func start(_ p: Place?) async {
        loc.delegate = self
        if CLLocationManager.headingAvailable() { loc.headingFilter = 2; loc.startUpdatingHeading() }
        camOK = await cam.start()
        guard let p, ctx == nil else { return }
        loading = true
        ctx = LensJSON.decode(LensContext.self, await Engine.shared.callAsync("lensContext", [String(p.lat), String(p.lon)]))
        loading = false
    }
    func stop() { cam.stop(); loc.stopUpdatingHeading() }
    nonisolated func locationManager(_ m: CLLocationManager, didUpdateHeading h: CLHeading) {
        let v = h.trueHeading >= 0 ? h.trueHeading : h.magneticHeading
        Task { @MainActor in
            if let o = self.heading { let d = ((v - o + 540).truncatingRemainder(dividingBy: 360)) - 180; self.heading = (o + d * 0.3 + 360).truncatingRemainder(dividingBy: 360) } else { self.heading = v }
        }
    }

    struct Item: Identifiable { let id: String; let brg: Double; let text: String; let color: Color; let arrow: Bool; let m: Double? }
    var items: [Item] {
        guard let c = ctx else { return [] }
        var out: [Item] = []
        for a in c.arrows where on.contains(a.k) { out.append(Item(id: a.k, brg: a.brg, text: a.n, color: Color(hex: a.c), arrow: true, m: nil)) }
        if let s = c.sun, on.contains("sun"), s.alt > -2 { out.append(Item(id: "sun", brg: s.brg, text: "☀️ " + s.n, color: Theme.sun, arrow: false, m: nil)) }
        for p in c.points where on.contains(p.k) { out.append(Item(id: p.id, brg: p.brg, text: "\(p.ic) \(p.n) · \(Int(p.m)) m", color: Color(hex: p.c), arrow: false, m: p.m)) }
        return out
    }
    static func rel(_ brg: Double, _ head: Double) -> Double { ((brg - head + 540).truncatingRemainder(dividingBy: 360)) - 180 }
    static func dir8(_ d: Double) -> String { ["Bắc", "Đông Bắc", "Đông", "Đông Nam", "Nam", "Tây Nam", "Tây", "Tây Bắc"][Int((((d.truncatingRemainder(dividingBy: 360)) + 360).truncatingRemainder(dividingBy: 360) / 45).rounded()) % 8] }
}

struct LensARView: View {
    let place: Place?
    @State private var a = LensARModel()
    private let layers: [(String, String)] = [("flow", "Hướng nước chảy"), ("wind", "Gió"), ("sun", "Mặt trời"), ("risk", "Nguồn ô nhiễm"), ("junction", "Ngã ba sông"), ("spot", "Điểm câu")]

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if place == nil { Warn(text: "Chưa có vị trí – chọn vị trí ở tab Dự báo trước.") }
            if a.loading { Loading(text: "Đang đọc sông, kênh, gió, con nước quanh đây…") }
            if a.camOK == true {
                GeometryReader { g in
                    ZStack(alignment: .topLeading) {
                        LensPreview(session: a.cam.session)
                        if let h = a.heading { tags(h, g.size) }
                        HStack { Tag(text: a.heading.map { "🧭 \(LensARModel.dir8($0)) \(Int($0))°" } ?? "🧭 Chưa có la bàn"); Spacer(); if let t = a.ctx?.tide { Tag(text: "🌊 " + t.n) } }.padding(8)
                    }
                }
                .aspectRatio(9.0 / 16.0, contentMode: .fit)
                .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
            }
            FlowLayout(spacing: 8) { ForEach(layers, id: \.0) { l in Chip(text: l.1, on: a.on.contains(l.0)) { if a.on.contains(l.0) { a.on.remove(l.0) } else { a.on.insert(l.0) } } } }
            if let c = a.ctx {
                Card(title: "Quanh chỗ đứng" + (c.water?.name.map { " · " + $0 } ?? "")) {
                    if let t = c.tide { Text("🌊 " + t.n) }
                    if let s = c.sun?.shade { Text(s).font(.caption).foregroundStyle(Theme.mute) }
                    ForEach(a.items) { it in HStack { Text("●").foregroundStyle(it.color); Text(it.text).font(.subheadline); Spacer(); Text(dirLabel(it)).font(.caption).foregroundStyle(Theme.mute) } }
                    Text("Không có bản đồ độ sâu kênh rạch nên app chỉ đánh dấu ngã ba, cửa cống – nơi thường sâu và có cá.").font(.caption2).foregroundStyle(Theme.mute)
                }
            }
        }
        .task { await a.start(place) }
        .onDisappear { a.stop() }
    }

    // ---- vị trí / chữ của nhãn Kính câu: tách hàm, ghi rõ kiểu (Xcode không suy kiểu kịp biểu thức 3 tầng điều kiện) ----
    private func tagY(_ it: LensARModel.Item, _ s: CGSize) -> CGFloat {
        if it.arrow { return s.height * 0.62 }
        if it.id == "sun" { return s.height * 0.18 }
        let m: CGFloat = CGFloat(it.m ?? 250)
        let raw: CGFloat = s.height * 0.85 - m / 500 * s.height * 0.5
        return max(s.height * 0.25, min(s.height * 0.85, raw))
    }
    private func tagX(_ r: Double, _ fov: Double, _ s: CGSize) -> CGFloat {
        let frac: CGFloat = CGFloat(r / fov)
        return s.width / 2 + frac * s.width
    }
    private func edgeY(_ i: Int) -> CGFloat { 60 + CGFloat(i % 8) * 30 }
    private func inLabel(_ it: LensARModel.Item, _ r: Double) -> String {
        let pre: String = it.arrow ? (r < 0 ? "⬅ " : "➡ ") : ""
        return pre + it.text
    }
    private func edgeLabel(_ it: LensARModel.Item, _ r: Double) -> String {
        let pre: String = r < 0 ? "← " : ""
        let post: String = r > 0 ? " →" : ""
        return pre + it.text + post
    }
    private func dirLabel(_ it: LensARModel.Item) -> String {
        let pre: String = it.id == "wind" ? "thổi về " : it.id == "flow" ? "chảy về " : ""
        return pre + LensARModel.dir8(it.brg)
    }

    @ViewBuilder private func tags(_ head: Double, _ s: CGSize) -> some View {
        let fov = 50.0
        ForEach(Array(a.items.enumerated()), id: \.element.id) { i, it in
            let r = LensARModel.rel(it.brg, head)
            if abs(r) <= fov / 2 {
                Text(inLabel(it, r)).font(.caption.weight(.bold)).foregroundStyle(it.color)
                    .padding(.horizontal, 8).padding(.vertical, 4).background(Theme.bg.opacity(0.85), in: Capsule())
                    .position(x: tagX(r, fov, s), y: tagY(it, s))
            } else {
                Text(edgeLabel(it, r)).font(.caption2.weight(.bold)).foregroundStyle(it.color)
                    .padding(.horizontal, 8).padding(.vertical, 4).background(Theme.bg.opacity(0.85), in: Capsule())
                    .position(x: r < 0 ? 90 : s.width - 90, y: edgeY(i))
            }
        }
    }
}
