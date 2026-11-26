import SwiftUI

/// Bộ nhớ ảnh loài: hỏi engine 1 lần cho mỗi loài (ảnh iNaturalist / Wikimedia Commons kèm tác giả, giấy phép).
@MainActor
@Observable
final class PhotoCache {
    static let shared = PhotoCache()
    private(set) var photos: [String: FishPhoto] = [:]
    @ObservationIgnored private var asked = Set<String>()

    func photo(_ k: String) -> FishPhoto? {
        if !asked.contains(k) {
            asked.insert(k)
            Task { if let p = await Engine.shared.photo(k) { photos[k] = p } }
        }
        return photos[k]
    }
}

/// Ảnh nhỏ của loài (ô vuông bo góc); chưa có ảnh thì hiện 🐟.
struct FishThumb: View {
    let key: String
    var size: CGFloat = 52
    private var cache = PhotoCache.shared

    init(key: String, size: CGFloat = 52) { self.key = key; self.size = size }

    var body: some View {
        Group {
            if let p = cache.photo(key), let u = URL(string: p.url) {
                AsyncImage(url: u, transaction: Transaction(animation: .easeOut(duration: 0.2))) { ph in
                    switch ph {
                    case .success(let img): img.resizable().scaledToFill()
                    default: placeholder
                    }
                }
            } else { placeholder }
        }
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: size * 0.22, style: .continuous))
    }

    private var placeholder: some View {
        Text("🐟").font(.system(size: size * 0.45)).frame(width: size, height: size).background(Theme.card2)
    }
}

/// Ảnh lớn + dòng ghi công (dùng ở trang thông tin loài).
struct FishHero: View {
    let key: String
    /// false: dòng ghi công chỉ là chữ (dùng trong hàng List – Link trong hàng làm cả hàng bấm vào là mở trình duyệt)
    let linkCredit: Bool
    private var cache = PhotoCache.shared
    init(key: String, linkCredit: Bool = true) { self.key = key; self.linkCredit = linkCredit }

    var body: some View {
        if let p = cache.photo(key), let u = URL(string: p.url) {
            VStack(alignment: .leading, spacing: 4) {
                AsyncImage(url: u) { ph in
                    switch ph {
                    case .success(let img): img.resizable().scaledToFill()
                    default: Rectangle().fill(Theme.card2).shimmering()
                    }
                }
                .frame(height: 210).frame(maxWidth: .infinity).clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                Group {
                    if linkCredit, let page = p.page, let pu = URL(string: page) {
                        Link("Ảnh: \(p.artist) · \(p.license) · \(p.source)", destination: pu)
                    } else {
                        Text("Ảnh: \(p.artist) · \(p.license) · \(p.source)")
                    }
                }
                .font(.caption2).foregroundStyle(Theme.mute).lineLimit(2)
            }
        }
    }
}

/// Chip loài cá có ảnh (như chip loài trên web)
struct FishChip: View {
    let key: String
    let name: String
    var badge: String? = nil
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                FishThumb(key: key, size: 28)
                Text(name).font(.subheadline.weight(.semibold))
                if let badge { Text(badge).font(.caption.bold()).foregroundStyle(Theme.teal) }
            }
            .padding(.leading, 3).padding(.trailing, 10).padding(.vertical, 3)
            .foregroundStyle(Theme.text)
            .background(Theme.card2, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }
}
