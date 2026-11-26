// Định dạng số, ngày, nhãn tiếng Việt – dùng chung mọi màn hình (Foundation, chạy được trên Linux).
import Foundation

enum Fmt {
    static let vi = Locale(identifier: "vi_VN")

    static func num(_ v: Double, digits: Int = 2) -> String {
        if v == v.rounded() && abs(v) < 1e9 { return String(Int(v)) }
        let f = NumberFormatter()
        f.locale = vi
        f.maximumFractionDigits = digits
        f.minimumFractionDigits = 0
        return f.string(from: NSNumber(value: v)) ?? String(v)
    }

    static func coord(_ v: Double) -> String { String(format: "%.5f", v) }

    static func km(_ v: Double?) -> String {
        guard let v = v else { return "—" }
        if v < 1 { return "\(Int((v * 1000).rounded())) m" }
        return num(v, digits: 1) + " km"
    }

    private static let isoFrac: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()
    private static let isoPlain: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime]
        return f
    }()
    private static let dayOnly: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone(identifier: "Asia/Ho_Chi_Minh")
        f.dateFormat = "yyyy-MM-dd"
        return f
    }()

    static func date(_ s: String?) -> Date? {
        guard let s = s, !s.isEmpty else { return nil }
        if let d = isoFrac.date(from: s) { return d }
        if let d = isoPlain.date(from: s) { return d }
        // Postgres: "2026-11-26 03:16:09.969+00" hoặc "2026-11-26T03:16:09.969+00:00"
        let t = s.replacingOccurrences(of: " ", with: "T")
        if let d = isoFrac.date(from: t) { return d }
        if let d = isoPlain.date(from: t) { return d }
        if t.count >= 10, let d = dayOnly.date(from: String(t.prefix(10))) { return d }
        return nil
    }

    static func ymd(_ d: Date) -> String { dayOnly.string(from: d) }

    /// "26/11/2026" (+ " 10:15" nếu có giờ)
    static func day(_ s: String?, time: Bool = false) -> String {
        guard let d = date(s) else { return s ?? "—" }
        let f = DateFormatter()
        f.locale = vi
        f.timeZone = TimeZone(identifier: "Asia/Ho_Chi_Minh")
        f.dateFormat = time && (s ?? "").count > 10 ? "dd/MM/yyyy HH:mm" : "dd/MM/yyyy"
        return f.string(from: d)
    }

    /// "3 ngày trước", "2 giờ trước"
    static func ago(_ s: String?, now: Date = Date()) -> String {
        guard let d = date(s) else { return "—" }
        let sec = now.timeIntervalSince(d)
        if sec < 0 { return "sắp tới" }
        if sec < 3600 { return "\(max(1, Int(sec / 60))) phút trước" }
        if sec < 86400 { return "\(Int(sec / 3600)) giờ trước" }
        let days = Int(sec / 86400)
        if days < 60 { return "\(days) ngày trước" }
        return "\(days / 30) tháng trước"
    }

    static func ageDays(_ s: String?, now: Date = Date()) -> Double? {
        guard let d = date(s) else { return nil }
        return now.timeIntervalSince(d) / 86400
    }
}

struct ParamOption: Hashable {
    let code: String
    let name: String
}

/// Nhãn tiếng Việt cho mã của máy chủ
enum Labels {
    static let caseState: [String: String] = ["moi": "Mới", "sang_loc": "Sàng lọc", "dinh_vi": "Đang định vị", "can_xac_minh": "Cần xác minh",
                                              "theo_doi": "Theo dõi", "dong": "Đóng", "luu_tru": "Lưu trữ"]
    static let caseOrder: [String] = ["moi", "sang_loc", "dinh_vi", "can_xac_minh", "theo_doi", "dong", "luu_tru"]
    static let locStatus: [String: String] = ["none": "Chưa định vị", "auto": "Suy luận (tự định vị)", "review": "Chờ duyệt", "approved": "Đã duyệt", "rejected": "Không xác định được"]
    static let evidence: [String: String] = ["observed": "Quan sát", "inferred": "Suy luận", "verified": "Đã xác minh", "disputed": "Mâu thuẫn", "unknown": "Không đủ dữ liệu"]
    static let extract: [String: String] = ["noi_cu_the": "Có tên nơi cụ thể", "chi_tinh": "Chỉ nêu tỉnh", "khong_noi": "Không nêu nơi"]
    static let featureKind: [String: String] = ["dam": "Đập", "weir": "Đập dâng", "sluice_gate": "Cống", "lock_gate": "Âu thuyền", "pumping_station": "Trạm bơm",
                                                "hydropower": "Thuỷ điện", "water_intake": "Điểm lấy nước", "aquaculture": "Ao / vùng nuôi", "bathing": "Bãi tắm",
                                                "fishing_spot": "Điểm câu", "farm": "Trang trại", "other": "Khác", "theo_doi": "Điểm theo dõi",
                                                "industrial": "Khu/cụm công nghiệp", "landfill": "Bãi rác", "wwtp": "Nhà máy XLNT", "outfall": "Điểm xả thải",
                                                "residential": "Khu dân cư", "news": "Tin ô nhiễm"]
    static let mstationKind: [String: String] = ["chat_luong_tu_dong": "Chất lượng nước – tự động", "chat_luong_dinh_ky": "Chất lượng nước – định kỳ",
                                                 "muc_nuoc": "Mực nước / lưu lượng", "trieu": "Thuỷ triều", "man": "Độ mặn", "nuoc_duoi_dat": "Nước dưới đất",
                                                 "xa_thai": "Giám sát xả thải", "khi_tuong_thuy_van": "Khí tượng thuỷ văn", "khac": "Khác"]
    static let valueKind: [String: String] = ["thuc_do": "thực đo", "ban_tin": "bản tin", "du_bao": "dự báo", "cho_duyet": "chờ duyệt", "chua_kiem_chung": "nguồn công bố, chưa kiểm chứng"]
    static let polState: [String: String] = ["verified": "Đo trực tiếp (trạm trên đoạn, ≤ 12 tháng)", "estimated": "Ước lượng: mô hình hiệu chỉnh theo trạm gần",
                                             "inferred": "Theo mô hình nguồn thải (chưa có số đo gần)", "measured_old": "Chủ yếu số đo cũ (> 12 tháng) – tham khảo",
                                             "unknown": "Không đủ dữ liệu – KHÔNG phải sạch"]
    static let watchKind: [String: String] = ["water_intake": "Điểm lấy nước", "aquaculture": "Ao / vùng nuôi", "farm": "Trang trại", "site": "Dự án / nhà máy", "other": "Khác"]
    static let stationKind: [String: String] = ["cam_bien": "Cảm biến tự động", "tram_tay": "Trạm đo tay", "lab": "Phòng thí nghiệm", "khac": "Khác"]
    static let stationStatus: [String: String] = ["chua_co_du_lieu": "Chưa có dữ liệu", "binh_thuong": "Bình thường", "tre": "Gửi trễ", "mat_ket_noi": "Mất kết nối"]
    static let measKind: [String: String] = ["thuc_do": "Thực đo (đã duyệt)", "cho_duyet": "Chờ duyệt", "ban_tin": "Bản tin (Smax kỳ)"]
    static let hypStatus: [String: String] = ["mo": "Đang mở", "ung_ho": "Được ủng hộ", "bac_bo": "Bị bác bỏ", "chua_ro": "Chưa rõ"]
    static let ruleKind: [String: String] = ["nguong": "Vượt ngưỡng kéo dài", "thieu_du_lieu": "Thiếu dữ liệu", "su_kien": "Sự kiện mới quanh điểm", "man": "Độ mặn"]
    static let levels: [String] = ["Thấp", "Trung bình", "Cao"]
    static let eventKinds: [String] = ["cá chết", "xả thải", "nước đen, hôi", "rác, ô nhiễm", "khác"]
    static let params: [ParamOption] = [ParamOption(code: "do", name: "DO"), ParamOption(code: "ph", name: "pH"), ParamOption(code: "bod5", name: "BOD5"),
                                         ParamOption(code: "cod", name: "COD"), ParamOption(code: "nh4", name: "Amoni NH4+"), ParamOption(code: "tss", name: "TSS"),
                                         ParamOption(code: "coliform", name: "Coliform"), ParamOption(code: "salinity", name: "Độ mặn"),
                                         ParamOption(code: "turbidity", name: "Độ đục"), ParamOption(code: "temp", name: "Nhiệt độ"),
                                         ParamOption(code: "ec", name: "EC"), ParamOption(code: "tds", name: "TDS")]

    static func of(_ dict: [String: String], _ key: String?) -> String {
        guard let k = key else { return "—" }
        return dict[k] ?? k
    }
    static func level(_ lv: Int?) -> String {
        guard let lv = lv, lv >= 0, lv < levels.count else { return "Không đủ dữ liệu" }
        return levels[lv]
    }
}
