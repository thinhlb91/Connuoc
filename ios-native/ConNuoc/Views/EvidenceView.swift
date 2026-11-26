import SwiftUI
import WebKit

/// Lớp bằng chứng (thử nghiệm): mở trang công cụ /v2/ui của máy chủ Con Nước ngay trong app, kèm vị trí đang xem.
/// Trang tự hỏi khoá API (lưu trong WebView của máy), có: đánh giá điểm, sự kiện → hồ sơ, duyệt vị trí, theo dõi điểm, nộp số đo.
struct EvidenceView: View {
    let place: Place?
    @State private var url: URL?

    var body: some View {
        Group {
            if let url { EvidenceWeb(url: url) }
            else { Loading(text: "Đang mở công cụ…").padding(16) }
        }
        .background(Theme.bg.ignoresSafeArea())
        .navigationTitle("Lớp bằng chứng")
        .navigationBarTitleDisplayMode(.inline)
        .task { url = await Self.makeURL(place) }
    }

    static func makeURL(_ p: Place?) async -> URL? {
        // địa chỉ máy chủ hiện hành (engine đọc từ CSDL); lỗi thì dùng địa chỉ mặc định
        // (mặc định là chỗ giữ chỗ – workflow build chèn địa chỉ thật, xem server/config.js)
        var base: String = "__CN_API_URL__"
        if let s = await Engine.shared.callAsync("apiBase"), s.hasPrefix("http") { base = s }
        guard base.hasPrefix("http") else { return nil }
        var c = URLComponents(string: base + "/v2/ui")
        if let p {
            let lat: String = String(format: "%.5f", p.lat)
            let lon: String = String(format: "%.5f", p.lon)
            c?.queryItems = [URLQueryItem(name: "lat", value: lat), URLQueryItem(name: "lon", value: lon), URLQueryItem(name: "name", value: p.name)]
        }
        return c?.url
    }
}

/// WKWebView tối giản (giữ khoá API trong bộ nhớ web mặc định của app; cho phép trang hỏi vị trí GPS)
struct EvidenceWeb: UIViewRepresentable {
    let url: URL
    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .default()
        let w = WKWebView(frame: .zero, configuration: cfg)
        w.isOpaque = false
        w.backgroundColor = .clear
        w.allowsBackForwardNavigationGestures = true
        w.load(URLRequest(url: url))
        return w
    }
    func updateUIView(_ w: WKWebView, context: Context) {}
}
