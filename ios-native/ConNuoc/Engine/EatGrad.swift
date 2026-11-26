import Foundation

/// Dải màu PHA LOÃNG ô nhiễm trên lớp "An toàn ăn cá" – bản Swift của `eatGrad()` trong src/osmtiles.js (giữ giống hệt;
/// test m1 kiểm mô hình bên JS). Chỉ dùng Foundation để chạy thử được bằng swiftc trên Linux.
///
/// Giá trị 0 = ít rủi ro · 1 = hạn chế · 2 = không nên ăn (kết quả eatAt của từng đoạn mẫu ~1,2 km), `base[đoạn][đỉnh]`
/// (nil = chưa tính). Lưu lượng ước theo bề rộng (Q ~ W^1,5). Chỗ nhánh T đổ vào dòng nhận R:
///  · hoà trộn hoàn toàn c_mix = (Q_T·c_T + Q_R·c_R) / (Q_T + Q_R);
///  · trên R: vệt nước nhánh chưa kịp hoà (~15 lần bề rộng nhánh, 300–1.500 m) + vùng hoà trộn (~10 lần bề rộng R, 0,5–4 km), xuôi dòng mạnh, ngược dòng (triều) ½;
///  · trên T: gần cửa nhánh tiến dần về c_mix.
/// Hai đoạn mẫu nối nhau trên cùng dòng nước: chuyển màu dần qua ~500 m thay vì đổi đột ngột.
enum EatGrad {
    static let LS = 500.0

    struct Line {
        let lat: [Double]
        let lon: [Double]
        /// bề rộng ước lượng (m)
        let w: Double
        /// chỗ nối đầu / cuối: [đoạn khác, đỉnh của nó, 1 = cùng dòng nước | 0 = nhánh đổ vào]
        let j0: [Int]?
        let j1: [Int]?
    }

    /// Bề rộng (m) theo tên trước (kênh/rạch đô thị OSM hay gắn waterway=river), rồi theo loại; sông nằm trong mặt nước lấy bề rộng mặt nước
    static func width(ww: String, name: String, ip: Int, polyW: Double?) -> Double {
        let n = name.lowercased()
        var d: Double
        if ["kênh", "kinh", "k."].contains(where: { n.hasPrefix($0) }) { d = 25 }
        else if ["rạch", "r.", "lạch", "ngòi", "mương"].contains(where: { n.hasPrefix($0) }) { d = 15 }
        else { d = ["river": 120, "canal": 25, "stream": 8, "drain": 4, "ditch": 3][ww] ?? 5 }
        if d == 120, ip >= 0, let pw = polyW { d = max(d, pw) }
        return d
    }

    static func field(_ lines: [Line], base: [[Double?]]) -> [[Double?]] {
        let M = 111320.0
        func cl(_ x: Double, _ a: Double, _ b: Double) -> Double { max(a, min(b, x)) }
        let cum: [[Double]] = lines.map { l in
            guard !l.lat.isEmpty else { return [] }
            var c = [0.0]
            let k = cos(l.lat[0] * .pi / 180)
            for i in 1..<l.lat.count {
                c.append(c[i - 1] + hypot((l.lat[i] - l.lat[i - 1]) * M, (l.lon[i] - l.lon[i - 1]) * M * k))
            }
            return c
        }
        let Q = lines.map { pow($0.w, 1.5) }
        func at(_ li: Int, _ vi: Int) -> Double? {
            guard li >= 0, li < base.count, vi >= 0, vi < base[li].count else { return nil }
            return base[li][vi]
        }
        // nhánh đổ vào từng đoạn: (đỉnh nhận, nhánh, đỉnh cửa nhánh)
        var inc = Array(repeating: [(Int, Int, Int)](), count: lines.count)
        for (li, l) in lines.enumerated() where !l.lat.isEmpty {
            for (jj, vi) in [(l.j0, 0), (l.j1, l.lat.count - 1)] {
                if let j = jj, j.count >= 3, j[2] == 0, j[0] >= 0, j[0] < lines.count { inc[j[0]].append((j[1], li, vi)) }
            }
        }
        var out: [[Double?]] = []
        out.reserveCapacity(lines.count)
        for (li, l) in lines.enumerated() {
            let n = l.lat.count, c = cum[li]
            let b: [Double?] = li < base.count ? base[li] : []
            guard n > 0, b.count == n else { out.append(Array(repeating: nil, count: n)); continue }
            var jt: [Int] = []
            if n > 1 { for i in 1..<n { if let x = b[i], let y = b[i - 1], x != y { jt.append(i) } } }
            var vs: [Double?] = []
            vs.reserveCapacity(n)
            for g in 0..<n {
                guard let s = b[g] else { vs.append(nil); continue }
                var v = s
                for i in jt {
                    let o = (g < i ? b[i] : b[i - 1]) ?? s
                    v += (o - s) * 0.5 * exp(-abs(c[i] - c[g]) / LS)
                }
                for (jj, vi) in [(l.j0, 0), (l.j1, n - 1)] {
                    guard let j = jj, j.count >= 3, let o = at(j[0], j[1]), let e = b[vi] else { continue }
                    let d = abs(c[g] - c[vi])
                    if j[2] != 0 { v += (o - e) * 0.5 * exp(-d / LS) }
                    else {
                        let mix = (Q[li] * e + Q[j[0]] * o) / (Q[li] + Q[j[0]])
                        v += (mix - e) * exp(-d / cl(10 * l.w, 200, 800))
                    }
                }
                for (vi, t, tv) in inc[li] {
                    guard vi >= 0, vi < n, let cT = at(t, tv), let cR = b[vi] else { continue }
                    let mix = (Q[t] * cT + Q[li] * cR) / (Q[t] + Q[li])
                    let d = abs(c[g] - c[vi]) / (g >= vi ? 1 : 0.5)
                    v += (mix - cR) * exp(-d / cl(10 * l.w, 500, 4000)) + (cT - mix) * 0.7 * exp(-d / cl(15 * lines[t].w, 300, 1500))
                }
                vs.append((cl(v, 0, 2) * 100).rounded() / 100)
            }
            out.append(vs)
        }
        return out
    }
}
