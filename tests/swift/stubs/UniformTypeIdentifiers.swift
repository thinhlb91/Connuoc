// UniformTypeIdentifiers GIẢ (stub) – chữ ký UTType theo SDK iOS 17, chỉ để kiểm kiểu trên Linux.
@_exported import Foundation

public struct UTType: Hashable, Sendable, CustomStringConvertible {
    public init?(_ identifier: String) {}
    public init?(filenameExtension: String) {}
    public init?(filenameExtension: String, conformingTo supertype: UTType) {}
    public var identifier: String { fatalError() }
    public var preferredFilenameExtension: String? { fatalError() }
    public var description: String { fatalError() }
    public func conforms(to type: UTType) -> Bool { fatalError() }

    public static var item: UTType { fatalError() }
    public static var data: UTType { fatalError() }
    public static var content: UTType { fatalError() }
    public static var text: UTType { fatalError() }
    public static var plainText: UTType { fatalError() }
    public static var utf8PlainText: UTType { fatalError() }
    public static var commaSeparatedText: UTType { fatalError() }
    public static var tabSeparatedText: UTType { fatalError() }
    public static var json: UTType { fatalError() }
    public static var pdf: UTType { fatalError() }
    public static var image: UTType { fatalError() }
    public static var png: UTType { fatalError() }
    public static var jpeg: UTType { fatalError() }
    public static var url: UTType { fatalError() }
}
