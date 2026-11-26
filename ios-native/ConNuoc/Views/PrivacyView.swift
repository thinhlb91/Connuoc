import SwiftUI
import UIKit

/// Chính sách quyền riêng tư – đọc privacy.html đóng gói trong app (cùng tệp với app Android), không cần mạng.
struct PrivacyView: View {
    @State private var text: AttributedString?

    var body: some View {
        ScrollView {
            Group {
                if let text { Text(text).textSelection(.enabled) }
                else { SkeletonCard(lines: 8).padding(16) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(16)
        }
        .background(Theme.bg.ignoresSafeArea())
        .navigationTitle("Quyền riêng tư")
        .navigationBarTitleDisplayMode(.inline)
        .task { text = Self.load() }
    }

    @MainActor
    static func load() -> AttributedString {
        guard let url = Bundle.main.url(forResource: "privacy", withExtension: "html"),
              var html = try? String(contentsOf: url, encoding: .utf8) else {
            return AttributedString("Không đọc được chính sách quyền riêng tư.")
        }
        // bỏ CSS của trang (biến màu, phông) – tự tô màu theo giao diện app
        html = html.replacingOccurrences(of: #"<style[\s\S]*?</style>"#, with: "", options: .regularExpression)
        html = "<div style=\"font-family:-apple-system;font-size:16px\">" + html + "</div>"
        guard let data = html.data(using: .utf8),
              let ns = try? NSMutableAttributedString(data: data, options: [.documentType: NSAttributedString.DocumentType.html, .characterEncoding: String.Encoding.utf8.rawValue], documentAttributes: nil)
        else { return AttributedString("Không đọc được chính sách quyền riêng tư.") }
        let all = NSRange(location: 0, length: ns.length)
        ns.addAttribute(.foregroundColor, value: UIColor(Theme.text), range: all)
        ns.enumerateAttribute(.link, in: all) { v, r, _ in
            if v != nil { ns.addAttribute(.foregroundColor, value: UIColor(Theme.teal), range: r) }
        }
        return (try? AttributedString(ns, including: \.uiKit)) ?? AttributedString(ns.string)
    }
}
