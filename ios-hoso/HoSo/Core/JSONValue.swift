// Giá trị JSON bất kỳ – cho các phần máy chủ trả về có cấu trúc thay đổi (chi tiết cảnh báo, nhật ký…).
// Chỉ dùng Foundation: biên dịch được cả trên Linux (test h2 giải mã JSON mẫu của máy chủ).
import Foundation

enum JSONValue: Codable, Hashable {
    case string(String)
    case number(Double)
    case bool(Bool)
    case object([String: JSONValue])
    case array([JSONValue])
    case null

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .null; return }
        if let b = try? c.decode(Bool.self) { self = .bool(b); return }
        if let n = try? c.decode(Double.self) { self = .number(n); return }
        if let s = try? c.decode(String.self) { self = .string(s); return }
        if let a = try? c.decode([JSONValue].self) { self = .array(a); return }
        if let o = try? c.decode([String: JSONValue].self) { self = .object(o); return }
        throw DecodingError.dataCorruptedError(in: c, debugDescription: "JSON không hợp lệ")
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .string(let s): try c.encode(s)
        case .number(let n): try c.encode(n)
        case .bool(let b): try c.encode(b)
        case .object(let o): try c.encode(o)
        case .array(let a): try c.encode(a)
        case .null: try c.encodeNil()
        }
    }

    /// chữ ngắn gọn để hiển thị
    var text: String {
        switch self {
        case .string(let s): return s
        case .number(let n): return Fmt.num(n)
        case .bool(let b): return b ? "có" : "không"
        case .null: return "—"
        case .array(let a): return a.map { $0.text }.joined(separator: ", ")
        case .object(let o): return o.keys.sorted().map { "\($0): \(o[$0]!.text)" }.joined(separator: " · ")
        }
    }

    subscript(key: String) -> JSONValue? {
        if case .object(let o) = self { return o[key] }
        return nil
    }
}
