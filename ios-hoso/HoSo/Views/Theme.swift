// Màu, nhãn mức và các thành phần nhỏ dùng lại (thẻ, huy hiệu, dòng khoá–giá trị, trạng thái tải / lỗi).
// Quy ước: chuỗi ghép bằng `+` thì viết Text(verbatim: …) – Text(_:) có nhiều overload nhận chuỗi, ghép dài trong
// @ViewBuilder dễ gây lỗi "unable to type-check this expression in reasonable time" (hiển thị y hệt Text(chuỗi)).
import SwiftUI

enum Theme {
    static let accent = Color("AccentColor")
    static let high = Color(red: 0.90, green: 0.33, blue: 0.29)
    static let mid = Color(red: 0.96, green: 0.62, blue: 0.25)
    static let verify = Color(red: 0.93, green: 0.80, blue: 0.30)
    static let low = Color(red: 0.24, green: 0.72, blue: 0.60)
    static let unknown = Color.gray

    static func level(_ lv: Int?, needsEvidence: Bool = false) -> Color {
        guard let lv = lv else { return unknown }
        if needsEvidence { return verify }
        if lv >= 2 { return high }
        if lv == 1 { return mid }
        return low
    }

    static func evidence(_ state: String?) -> Color {
        switch state ?? "" {
        case "verified": return low
        case "disputed": return Color.purple
        case "observed": return Color.blue
        case "inferred": return mid
        default: return unknown
        }
    }

    static func caseState(_ s: String) -> Color {
        switch s {
        case "moi", "sang_loc": return Color.blue
        case "dinh_vi", "can_xac_minh": return mid
        case "theo_doi": return low
        default: return unknown
        }
    }

    static func station(_ s: String?) -> Color {
        switch s ?? "" {
        case "binh_thuong": return low
        case "tre": return mid
        case "mat_ket_noi": return high
        default: return unknown
        }
    }
}

struct Badge: View {
    let text: String
    var color: Color = Theme.accent
    var filled = false

    var body: some View {
        Text(text)
            .font(.caption2.weight(.semibold))
            .padding(.horizontal, 7)
            .padding(.vertical, 3)
            .foregroundStyle(filled ? Color.white : color)
            .background(filled ? color : color.opacity(0.14))
            .clipShape(Capsule())
    }
}

struct LevelBadge: View {
    let level: Int?
    var label: String? = nil
    var needsEvidence = false

    var body: some View {
        let t = label ?? Labels.level(level)
        Badge(text: needsEvidence ? t + " · cần xác minh" : t, color: Theme.level(level, needsEvidence: needsEvidence), filled: level != nil)
    }
}

struct EvidenceBadge: View {
    let state: String?
    var body: some View {
        Badge(text: Labels.of(Labels.evidence, state), color: Theme.evidence(state))
    }
}

struct Card<Content: View>: View {
    let title: String?
    let content: Content

    init(_ title: String? = nil, @ViewBuilder content: () -> Content) {
        self.title = title
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let t = title {
                Text(t).font(.subheadline.weight(.semibold)).foregroundStyle(.secondary)
            }
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(Color(.secondarySystemGroupedBackground))
        .clipShape(RoundedRectangle(cornerRadius: 14))
    }
}

struct KV: View {
    let k: String
    let v: String
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(k).foregroundStyle(.secondary)
            Spacer(minLength: 12)
            Text(v).multilineTextAlignment(.trailing)
        }
        .font(.subheadline)
    }
}

struct Bullet: View {
    let text: String
    var symbol = "circle.fill"
    var color: Color = .secondary
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Image(systemName: symbol).font(.system(size: 6)).foregroundStyle(color)
            Text(text).font(.subheadline).fixedSize(horizontal: false, vertical: true)
        }
    }
}

struct Note: View {
    let text: String
    var body: some View {
        Text(text)
            .font(.footnote)
            .foregroundStyle(.secondary)
            .padding(10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.accent.opacity(0.08))
            .overlay(Rectangle().fill(Theme.accent).frame(width: 3), alignment: .leading)
            .clipShape(RoundedRectangle(cornerRadius: 6))
    }
}

struct LoadStatus: View {
    let loading: Bool
    let error: String?
    let retry: () -> Void

    var body: some View {
        if let e = error {
            VStack(spacing: 10) {
                Image(systemName: "exclamationmark.triangle").font(.title2).foregroundStyle(Theme.mid)
                Text(e).font(.subheadline).multilineTextAlignment(.center)
                Button("Thử lại", action: retry).buttonStyle(.bordered)
            }
            .padding()
            .frame(maxWidth: .infinity)
        } else if loading {
            ProgressView("Đang tải…").padding().frame(maxWidth: .infinity)
        }
    }
}

/// Chia sẻ tệp / link qua bảng chia sẻ hệ thống
struct ShareSheet: UIViewControllerRepresentable {
    let items: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }
    func updateUIViewController(_ vc: UIActivityViewController, context: Context) {}
}

struct SharePayload: Identifiable {
    let id = UUID()
    let items: [Any]
}

extension View {
    func shareSheet(_ payload: Binding<SharePayload?>) -> some View {
        sheet(item: payload) { p in ShareSheet(items: p.items) }
    }
}
