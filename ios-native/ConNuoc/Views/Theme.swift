import SwiftUI

enum Theme {
    static let bg = Color(hex: "#0A1020")
    static let bg2 = Color(hex: "#0E1528")
    static let card = Color(hex: "#131B2E")
    static let card2 = Color(hex: "#1A2440")
    static let line = Color(hex: "#22304E")
    static let text = Color(hex: "#EEF2FA")
    static let mute = Color(hex: "#8C97B2")
    static let teal = Color(hex: "#4FE3C1")
    static let sun = Color(hex: "#FFC36B")
    static let coral = Color(hex: "#FF8A65")
    static let sky = Color(hex: "#7CC8FF")
}

extension Color {
    init(hex: String) {
        var s = hex.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.hasPrefix("#") { s.removeFirst() }
        var v: UInt64 = 0
        Scanner(string: s).scanHexInt64(&v)
        let r, g, b, a: Double
        if s.count == 8 {
            r = Double((v >> 24) & 0xFF) / 255; g = Double((v >> 16) & 0xFF) / 255; b = Double((v >> 8) & 0xFF) / 255; a = Double(v & 0xFF) / 255
        } else {
            r = Double((v >> 16) & 0xFF) / 255; g = Double((v >> 8) & 0xFF) / 255; b = Double(v & 0xFF) / 255; a = 1
        }
        self.init(.sRGB, red: r, green: g, blue: b, opacity: a)
    }
}

/// Thẻ nền tối bo góc – khối cơ bản của mọi màn hình.
struct Card<Content: View>: View {
    var title: String?
    @ViewBuilder var content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let title { Text(title).font(.headline).foregroundStyle(Theme.text) }
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(Theme.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}

/// Nút bấm có phản hồi tức thì (mờ + thu nhỏ khi chạm) và rung nhẹ.
struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .opacity(configuration.isPressed ? 0.6 : 1)
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

struct Chip: View {
    let text: String
    var on: Bool = false
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(text).font(.subheadline.weight(.semibold))
                .padding(.horizontal, 12).padding(.vertical, 8)
                .foregroundStyle(on ? Theme.bg : Theme.text)
                .background(on ? Theme.teal : Theme.card2, in: Capsule())
        }
        .buttonStyle(PressStyle())
        .sensoryFeedback(.selection, trigger: on)
    }
}

struct PrimaryButton: View {
    let title: String
    var ghost = false
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(title).font(.body.weight(.bold)).frame(maxWidth: .infinity).padding(.vertical, 14)
                .foregroundStyle(ghost ? Theme.text : Theme.bg)
                .background(ghost ? Theme.card2 : Theme.teal, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(PressStyle())
    }
}

/// Bố cục tự xuống dòng cho các chip.
struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, rowH: CGFloat = 0, maxX: CGFloat = 0
        for v in subviews {
            let s = v.sizeThatFits(.unspecified)
            if x > 0 && x + s.width > w { x = 0; y += rowH + spacing; rowH = 0 }
            x += s.width + spacing; rowH = max(rowH, s.height); maxX = max(maxX, x)
        }
        return CGSize(width: w == .infinity ? maxX : w, height: y + rowH)
    }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = b.minX, y = b.minY, rowH: CGFloat = 0
        for v in subviews {
            let s = v.sizeThatFits(.unspecified)
            if x > b.minX && x + s.width > b.maxX { x = b.minX; y += rowH + spacing; rowH = 0 }
            v.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(s))
            x += s.width + spacing; rowH = max(rowH, s.height)
        }
    }
}

enum Fmt {
    static func hm(_ ms: Double?) -> String {
        guard let ms, ms > 0 else { return "—" }
        let f = DateFormatter(); f.dateFormat = "HH:mm"
        return f.string(from: Date(timeIntervalSince1970: ms / 1000))
    }
    static func hm(_ d: Date) -> String { hm(d.timeIntervalSince1970 * 1000) }
    static func dateTime(_ ms: Double) -> String {
        let f = DateFormatter(); f.locale = Locale(identifier: "vi_VN"); f.dateFormat = "dd/MM/yyyy HH:mm"
        return f.string(from: Date(timeIntervalSince1970: ms / 1000))
    }
    static func date(_ ms: Double) -> String {
        let f = DateFormatter(); f.locale = Locale(identifier: "vi_VN"); f.dateFormat = "dd/MM/yyyy"
        return f.string(from: Date(timeIntervalSince1970: ms / 1000))
    }
    static func num(_ v: Double?, _ digits: Int = 0) -> String {
        guard let v else { return "—" }
        return String(format: "%.\(digits)f", v).replacingOccurrences(of: ".", with: ",")
    }
    static func km(_ v: Double) -> String { v < 10 ? "\(num(v, 1)) km" : "\(Int(v.rounded())) km" }
    static func window(_ w: Window) -> String { String(format: "%02d:00–%02d:00", w.b, w.e % 24) }
}

struct Tag: View {
    let text: String
    var body: some View {
        Text(text).font(.caption.weight(.semibold)).foregroundStyle(Theme.text)
            .padding(.horizontal, 10).padding(.vertical, 6).background(Theme.card2, in: Capsule())
    }
}

struct KV: View {
    let k: String
    let v: String
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(k).font(.caption2).foregroundStyle(Theme.mute)
            Text(v).font(.subheadline.bold()).foregroundStyle(Theme.text)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct Warn: View {
    let text: String
    var body: some View {
        Text(text).font(.caption).foregroundStyle(Theme.text)
            .padding(10).frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.coral.opacity(0.14), in: RoundedRectangle(cornerRadius: 12))
    }
}

extension Fmt {
    static func dayMonth(_ ms: Double) -> String {
        let f = DateFormatter(); f.dateFormat = "dd/MM"
        return f.string(from: Date(timeIntervalSince1970: ms / 1000))
    }
}

/// Nút "Đóng" cho màn hình mở dạng sheet.
struct CloseButton: ViewModifier {
    @Environment(\.dismiss) private var dismiss
    func body(content: Content) -> some View {
        content.toolbar { ToolbarItem(placement: .cancellationAction) { Button("Đóng") { dismiss() } } }
    }
}

extension View {
    func closeButton() -> some View { modifier(CloseButton()) }
}
