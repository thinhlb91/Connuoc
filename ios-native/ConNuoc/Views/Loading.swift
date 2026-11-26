import SwiftUI

// MARK: - Hiệu ứng chờ theo ngữ cảnh (thay vòng xoay ProgressView)
// · AI thật (Ống kính: soi chỗ câu, soi con cá, phân tích sâu): AIOrb + AIThinking (các bước AI đang làm) + ScanOverlay trên ảnh
// · Dự báo: WaveLoader (sóng nước) + các bước tính
// · Bản đồ, dòng chảy, Kính câu, tra dữ liệu quanh đây: SonarPulse (sóng dò)
// · Danh sách, ảnh: khung xương lấp lánh (.shimmering(), SkeletonCard)
// Mọi hiệu ứng vẽ theo TimelineView(.animation) – mượt 60/120 Hz, không giữ trạng thái; tắt chuyển động khi bật "Giảm chuyển động".

private func now(_ d: Date) -> Double { d.timeIntervalSinceReferenceDate }

/// Quả cầu AI: lõi sáng "thở", vòng gradient xoay, sóng lan ra
struct AIOrb: View {
    var size: CGFloat = 44
    @Environment(\.accessibilityReduceMotion) private var still
    var body: some View {
        TimelineView(.animation(paused: still)) { tl in
            let t = still ? 0 : now(tl.date)
            ZStack {
                ForEach(0..<2, id: \.self) { i in
                    let ph: Double = (t / 1.8 + Double(i) * 0.5).truncatingRemainder(dividingBy: 1)
                    let d: CGFloat = size * CGFloat(0.55 + 0.6 * ph)
                    Circle().stroke(Theme.teal.opacity(0.5 * (1 - ph)), lineWidth: 1.5)
                        .frame(width: d, height: d)
                }
                Circle()
                    .stroke(AngularGradient(colors: [Theme.teal, Theme.sky, Color(hex: "#9B8CFF"), Theme.teal], center: .center), lineWidth: size * 0.07)
                    .frame(width: size * 0.78, height: size * 0.78)
                    .rotationEffect(.radians(t * 2.2))
                Circle()
                    .fill(RadialGradient(colors: [.white, Theme.teal, Theme.teal.opacity(0)], center: .center, startRadius: 0, endRadius: size * 0.3))
                    .frame(width: size * 0.5, height: size * 0.5)
                    .scaleEffect(CGFloat(0.85 + 0.15 * sin(t * 3)))
                    .blur(radius: 0.5)
            }
            .frame(width: size, height: size)
        }
        .accessibilityHidden(true)
    }
}

/// Chữ có dải sáng chạy qua (đang làm việc)
struct ShimmerText: View {
    let text: String
    var font: Font = .subheadline
    @Environment(\.accessibilityReduceMotion) private var still
    var body: some View {
        Text(text).font(font).foregroundStyle(Theme.mute)
            .overlay {
                if !still {
                    TimelineView(.animation) { tl in
                        let x: CGFloat = CGFloat((now(tl.date) / 1.6).truncatingRemainder(dividingBy: 1))
                        let stops: [Gradient.Stop] = [Gradient.Stop(color: .clear, location: max(0, x - 0.25)), Gradient.Stop(color: Theme.text, location: x),
                                                      Gradient.Stop(color: .clear, location: min(1, x + 0.25))]
                        LinearGradient(stops: stops, startPoint: .leading, endPoint: .trailing)
                            .mask(Text(text).font(font))
                    }
                }
            }
    }
}

/// AI đang làm gì: quả cầu + bước hiện tại (chữ chạy sáng) + các bước đã qua có ✓.
/// Bước chuyển theo thời gian (every giây); bước cuối giữ tới khi xong thật.
struct AIThinking: View {
    let steps: [String]
    var every: Double = 2.4
    var title: String? = nil
    @State private var start = Date()
    var body: some View {
        TimelineView(.periodic(from: start, by: 0.4)) { tl in
            let i = min(steps.count - 1, max(0, Int(tl.date.timeIntervalSince(start) / every)))
            HStack(alignment: .top, spacing: 14) {
                AIOrb(size: 44)
                VStack(alignment: .leading, spacing: 6) {
                    if let title { Text(title).font(.subheadline.weight(.bold)).foregroundStyle(Theme.text) }
                    ForEach(0..<i, id: \.self) { k in
                        Label(steps[k].replacingOccurrences(of: "…", with: ""), systemImage: "checkmark.circle.fill")
                            .font(.caption).foregroundStyle(Theme.mute).labelStyle(DoneLabel())
                            .transition(.opacity.combined(with: .move(edge: .top)))
                    }
                    ShimmerText(text: steps[i]).id(i).transition(.opacity)
                }
                .animation(.easeOut(duration: 0.35), value: i)
                Spacer(minLength: 0)
            }
        }
        .padding(14)
        .background(Theme.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.teal.opacity(0.25), lineWidth: 1))
        .onAppear { start = Date() }
        .accessibilityElement(children: .combine)
    }
}
private struct DoneLabel: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 6) { configuration.icon.foregroundStyle(Theme.teal); configuration.title }
    }
}

/// Phủ lên ảnh đang được AI phân tích: lưới điểm, tia quét sáng chạy lên xuống, 4 góc khung ngắm "thở"
struct ScanOverlay: View {
    @Environment(\.accessibilityReduceMotion) private var still
    var body: some View {
        TimelineView(.animation(paused: still)) { tl in
            let t = still ? 0.3 : now(tl.date)
            Canvas { ctx, s in
                // phủ tối nhẹ + lưới điểm
                ctx.fill(Path(CGRect(origin: .zero, size: s)), with: .color(Theme.bg.opacity(0.28)))
                let g: CGFloat = 22
                var dots = Path()
                var y: CGFloat = g / 2
                while y < s.height { var x: CGFloat = g / 2; while x < s.width { dots.addEllipse(in: CGRect(x: x - 0.9, y: y - 0.9, width: 1.8, height: 1.8)); x += g }; y += g }
                ctx.fill(dots, with: .color(Theme.teal.opacity(0.28)))
                // tia quét (đi xuống rồi lên, êm ở 2 đầu)
                let ph: CGFloat = CGFloat((sin(t * 1.4) + 1) / 2)
                let sy: CGFloat = s.height * ph
                let band = CGRect(x: 0, y: sy - 60, width: s.width, height: 60)
                ctx.fill(Path(band), with: .linearGradient(Gradient(colors: [Theme.teal.opacity(0), Theme.teal.opacity(0.35)]),
                                                           startPoint: CGPoint(x: 0, y: band.minY), endPoint: CGPoint(x: 0, y: band.maxY)))
                var line = Path(); line.move(to: CGPoint(x: 0, y: sy)); line.addLine(to: CGPoint(x: s.width, y: sy))
                ctx.stroke(line, with: .color(Theme.teal), lineWidth: 2)
                ctx.stroke(line, with: .color(Theme.teal.opacity(0.4)), lineWidth: 8)
                // khung ngắm 4 góc
                let wob: CGFloat = CGFloat(sin(t * 2.4))
                let inset: CGFloat = 14 + 4 * wob
                let L: CGFloat = 28
                let r: CGRect = CGRect(origin: .zero, size: s).insetBy(dx: inset, dy: inset)
                let corners: [(CGPoint, CGFloat, CGFloat)] = [
                    (CGPoint(x: r.minX, y: r.minY), 1, 1), (CGPoint(x: r.maxX, y: r.minY), -1, 1),
                    (CGPoint(x: r.minX, y: r.maxY), 1, -1), (CGPoint(x: r.maxX, y: r.maxY), -1, -1)]
                var c = Path()
                for (p, dx, dy) in corners {
                    c.move(to: CGPoint(x: p.x + L * dx, y: p.y))
                    c.addLine(to: p)
                    c.addLine(to: CGPoint(x: p.x, y: p.y + L * dy))
                }
                ctx.stroke(c, with: .color(.white.opacity(0.9)), style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Sóng sonar dò tìm (bản đồ, sông kênh quanh đây, dòng chảy, Kính câu)
struct SonarPulse: View {
    var size: CGFloat = 20
    @Environment(\.accessibilityReduceMotion) private var still
    var body: some View {
        TimelineView(.animation(paused: still)) { tl in
            let t = still ? 0 : now(tl.date)
            ZStack {
                ForEach(0..<3, id: \.self) { i in
                    let ph: Double = (t / 2.1 + Double(i) / 3).truncatingRemainder(dividingBy: 1)
                    let d: CGFloat = size * CGFloat(ph)
                    Circle().stroke(Theme.sky.opacity(0.8 * (1 - ph)), lineWidth: 1.4).frame(width: d, height: d)
                }
                // vệt quét xoay như máy dò cá
                Circle().fill(AngularGradient(colors: [Theme.teal.opacity(0.55), Theme.teal.opacity(0)], center: .center, startAngle: .degrees(0), endAngle: .degrees(90)))
                    .frame(width: size, height: size).rotationEffect(.radians(t * 2.6))
                Circle().fill(Theme.teal).frame(width: size * 0.18, height: size * 0.18)
            }
            .frame(width: size, height: size)
        }
        .accessibilityHidden(true)
    }
}

/// Sóng nước chảy (Dự báo: đang tính con nước, giờ cá ăn)
private struct WaveLayer { let amp: Double; let len: Double; let speed: Double; let color: Color }
struct WaveLoader: View {
    // 3 lớp sóng: biên độ, độ dài sóng (tương đối), tốc độ (âm = chạy ngược), màu – khai báo kiểu rõ để trình biên dịch không phải suy đoán
    fileprivate static let layers: [WaveLayer] = [
        WaveLayer(amp: 10, len: 1.0, speed: 1.6, color: Theme.sky.opacity(0.35)),
        WaveLayer(amp: 8, len: 0.7, speed: -2.2, color: Theme.teal.opacity(0.55)),
        WaveLayer(amp: 6, len: 1.4, speed: 2.8, color: Theme.teal),
    ]
    var height: CGFloat = 70
    @Environment(\.accessibilityReduceMotion) private var still
    var body: some View {
        TimelineView(.animation(paused: still)) { tl in
            let t = still ? 0 : now(tl.date)
            Canvas { ctx, s in
                let w: Double = Double(s.width), h: Double = Double(s.height)
                for k in 0..<WaveLoader.layers.count {
                    let L: WaveLayer = WaveLoader.layers[k]
                    let mid: Double = h * (0.45 + 0.1 * Double(k))
                    let k2: Double = 4.0 * Double.pi / L.len   // số vòng sóng trên bề ngang
                    var p = Path()
                    p.move(to: CGPoint(x: 0.0, y: mid))
                    var x: Double = 0
                    while x <= w {
                        let phase: Double = x / w * k2 + t * L.speed
                        let y: Double = mid + L.amp * sin(phase)
                        p.addLine(to: CGPoint(x: x, y: y))
                        x += 4
                    }
                    let lw: CGFloat = k == 2 ? 2.5 : 2
                    ctx.stroke(p, with: .color(L.color), style: StrokeStyle(lineWidth: lw, lineCap: .round))
                }
            }
        }
        .frame(height: height)
        .accessibilityHidden(true)
    }
}

/// Khung xương lấp lánh cho nội dung đang tải (danh sách, ảnh)
struct Shimmer: ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var still
    func body(content: Content) -> some View {
        content.overlay {
            if !still {
                TimelineView(.animation) { tl in
                    let x: CGFloat = CGFloat((now(tl.date) / 1.4).truncatingRemainder(dividingBy: 1) * 1.6 - 0.3)
                    let stops: [Gradient.Stop] = [Gradient.Stop(color: .clear, location: max(0, x - 0.2)),
                                                  Gradient.Stop(color: .white.opacity(0.10), location: min(1, max(0, x))),
                                                  Gradient.Stop(color: .clear, location: min(1, max(0, x + 0.2)))]
                    LinearGradient(stops: stops, startPoint: .topLeading, endPoint: .bottomTrailing)
                }
                .allowsHitTesting(false)
            }
        }
    }
}
extension View { func shimmering() -> some View { modifier(Shimmer()) } }

struct SkeletonCard: View {
    var image = false
    var lines = 3
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if image { RoundedRectangle(cornerRadius: 14).fill(Theme.card2).frame(height: 150) }
            RoundedRectangle(cornerRadius: 6).fill(Theme.card2).frame(width: 140, height: 14)
            ForEach(0..<lines, id: \.self) { i in RoundedRectangle(cornerRadius: 5).fill(Theme.card2).frame(maxWidth: i == lines - 1 ? 180 : .infinity).frame(height: 10) }
        }
        .padding(.vertical, 6)
        .shimmering()
        .clipShape(RoundedRectangle(cornerRadius: 14))
        .accessibilityLabel("Đang tải")
    }
}

/// Dòng "đang tải" nhỏ trong thẻ (tra dữ liệu quanh đây): sóng dò + chữ chạy sáng
struct Loading: View {
    let text: String
    var body: some View {
        HStack(spacing: 10) { SonarPulse(size: 20); ShimmerText(text: text, font: .caption) }
    }
}
