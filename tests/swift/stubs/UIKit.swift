// UIKit GIẢ (stub) – chữ ký theo SDK iOS 17, chỉ để kiểm kiểu trên Linux.
// Kèm vài thứ Darwin có sẵn mà Foundation/Linux thiếu (CoreGraphics CGLineCap…, URL security-scoped) – UIKit thật
// tái xuất CoreGraphics và Foundation nên app iOS thấy chúng qua `import SwiftUI`.
@_exported import Foundation

// MARK: CoreGraphics (CGFloat/CGPoint/CGSize/CGRect đã có trong Foundation Linux)
public enum CGLineCap: Int32, Sendable { case butt = 0, round = 1, square = 2 }
public enum CGLineJoin: Int32, Sendable { case miter = 0, round = 1, bevel = 2 }

// MARK: Foundation trên Darwin có, Linux không
extension URL {
    public func startAccessingSecurityScopedResource() -> Bool { fatalError() }
    public func stopAccessingSecurityScopedResource() {}
}

/// Có trên Darwin (iOS 16+), Linux chưa có. Text(LocalizedStringResource) là 1 overload nhận chuỗi literal nữa → giữ để
/// trình kiểm kiểu tốn công như SDK thật (bắt lỗi "unable to type-check this expression in reasonable time").
public struct LocalizedStringResource: ExpressibleByStringInterpolation, Hashable, Sendable {
    public init(stringLiteral value: String) {}
    public init(stringInterpolation: StringInterpolation) {}
    public struct StringInterpolation: StringInterpolationProtocol {
        public init(literalCapacity: Int, interpolationCount: Int) {}
        public mutating func appendLiteral(_ literal: String) {}
        public mutating func appendInterpolation(_ string: String) {}
        public mutating func appendInterpolation<T: BinaryInteger>(_ value: T) {}
        public mutating func appendInterpolation<T: BinaryFloatingPoint>(_ value: T) {}
        public mutating func appendInterpolation(_ value: LocalizedStringResource) {}
    }
}

// MARK: UIKit
@MainActor open class UIResponder: NSObject {}

open class UIViewController: UIResponder {
    public override init() { super.init() }
    public init(nibName nibNameOrNil: String?, bundle nibBundleOrNil: Bundle?) { super.init() }
    open func present(_ viewControllerToPresent: UIViewController, animated flag: Bool, completion: (() -> Void)? = nil) {}
    open func dismiss(animated flag: Bool, completion: (() -> Void)? = nil) {}
}

open class UIActivity: NSObject {}

open class UIActivityViewController: UIViewController {
    public init(activityItems: [Any], applicationActivities: [UIActivity]?) { super.init() }
    open var excludedActivityTypes: [UIActivity.ActivityType]?
    public typealias CompletionWithItemsHandler = (UIActivity.ActivityType?, Bool, [Any]?, Error?) -> Void
    open var completionWithItemsHandler: CompletionWithItemsHandler?
}

extension UIActivity {
    public struct ActivityType: Hashable, RawRepresentable, Sendable {
        public var rawValue: String
        public init(rawValue: String) { self.rawValue = rawValue }
        public init(_ rawValue: String) { self.rawValue = rawValue }
    }
}

open class UIColor: NSObject {
    public init(red: CGFloat, green: CGFloat, blue: CGFloat, alpha: CGFloat) { super.init() }
    public init(white: CGFloat, alpha: CGFloat) { super.init() }
    public convenience init?(named name: String) { self.init(white: 0, alpha: 0) }
    open class var systemBackground: UIColor { fatalError() }
    open class var secondarySystemBackground: UIColor { fatalError() }
    open class var tertiarySystemBackground: UIColor { fatalError() }
    open class var systemGroupedBackground: UIColor { fatalError() }
    open class var secondarySystemGroupedBackground: UIColor { fatalError() }
    open class var tertiarySystemGroupedBackground: UIColor { fatalError() }
    open class var label: UIColor { fatalError() }
    open class var secondaryLabel: UIColor { fatalError() }
    open class var separator: UIColor { fatalError() }
    open class var systemFill: UIColor { fatalError() }
    open class var systemGray6: UIColor { fatalError() }
    open class var black: UIColor { fatalError() }
    open class var white: UIColor { fatalError() }
    open class var clear: UIColor { fatalError() }
}

open class UIImage: NSObject {
    public init?(named name: String) { super.init() }
    public init?(systemName name: String) { super.init() }
}

public enum UIKeyboardType: Int, Sendable {
    case `default` = 0
    case asciiCapable = 1
    case numbersAndPunctuation = 2
    case URL = 3
    case numberPad = 4
    case phonePad = 5
    case namePhonePad = 6
    case emailAddress = 7
    case decimalPad = 8
    case twitter = 9
    case webSearch = 10
    case asciiCapableNumberPad = 11
}

open class UIApplication: UIResponder {
    open class var shared: UIApplication { fatalError() }
    public static let openSettingsURLString: String = "app-settings:"
    open func open(_ url: URL, options: [OpenExternalURLOptionsKey: Any] = [:], completionHandler completion: ((Bool) -> Void)? = nil) {}
    public struct OpenExternalURLOptionsKey: Hashable, RawRepresentable, Sendable {
        public var rawValue: String
        public init(rawValue: String) { self.rawValue = rawValue }
    }
}
