// MapKit GIẢ (stub) – chữ ký MapKit cho SwiftUI (iOS 17: Map + MapContentBuilder) để kiểm kiểu app trên Linux.
// MapKit thật tái xuất CoreLocation; phần SwiftUI của MapKit chỉ có khi tệp import cả SwiftUI (ở đây mọi tệp dùng Map đều import).
@_exported import CoreLocation
import SwiftUI

// MARK: - Kiểu MapKit cổ điển

public struct MKCoordinateSpan {
    public var latitudeDelta: CLLocationDegrees
    public var longitudeDelta: CLLocationDegrees
    public init() { latitudeDelta = 0; longitudeDelta = 0 }
    public init(latitudeDelta: CLLocationDegrees, longitudeDelta: CLLocationDegrees) { self.latitudeDelta = latitudeDelta; self.longitudeDelta = longitudeDelta }
}

public struct MKCoordinateRegion {
    public var center: CLLocationCoordinate2D
    public var span: MKCoordinateSpan
    public init() { center = CLLocationCoordinate2D(); span = MKCoordinateSpan() }
    public init(center: CLLocationCoordinate2D, span: MKCoordinateSpan) { self.center = center; self.span = span }
    public init(center centerCoordinate: CLLocationCoordinate2D, latitudinalMeters: CLLocationDistance, longitudinalMeters: CLLocationDistance) {
        center = centerCoordinate; span = MKCoordinateSpan()
    }
    public init(_ rect: MKMapRect) { center = CLLocationCoordinate2D(); span = MKCoordinateSpan() }
}

public struct MKMapPoint {
    public var x: Double
    public var y: Double
    public init() { x = 0; y = 0 }
    public init(x: Double, y: Double) { self.x = x; self.y = y }
    public init(_ coordinate: CLLocationCoordinate2D) { x = 0; y = 0 }
    public var coordinate: CLLocationCoordinate2D { fatalError() }
}

public struct MKMapSize {
    public var width: Double
    public var height: Double
    public init() { width = 0; height = 0 }
    public init(width: Double, height: Double) { self.width = width; self.height = height }
}

public struct MKMapRect {
    public var origin: MKMapPoint
    public var size: MKMapSize
    public init() { origin = MKMapPoint(); size = MKMapSize() }
    public init(origin: MKMapPoint, size: MKMapSize) { self.origin = origin; self.size = size }
    public init(x: Double, y: Double, width: Double, height: Double) { origin = MKMapPoint(); size = MKMapSize() }
}

// MARK: - Camera

public struct MapCamera: Equatable {
    public var centerCoordinate: CLLocationCoordinate2D
    public var distance: Double
    public var heading: Double
    public var pitch: Double
    public init(centerCoordinate: CLLocationCoordinate2D, distance: Double, heading: Double = 0, pitch: Double = 0) {
        self.centerCoordinate = centerCoordinate; self.distance = distance; self.heading = heading; self.pitch = pitch
    }
    public static func == (a: MapCamera, b: MapCamera) -> Bool { true }
}

public struct MapCameraPosition: Equatable {
    public static func == (a: MapCameraPosition, b: MapCameraPosition) -> Bool { true }
    public static var automatic: MapCameraPosition { fatalError() }
    public static func region(_ region: MKCoordinateRegion) -> MapCameraPosition { fatalError() }
    public static func rect(_ rect: MKMapRect) -> MapCameraPosition { fatalError() }
    public static func camera(_ camera: MapCamera) -> MapCameraPosition { fatalError() }
    public static func userLocation(followsHeading: Bool = false, fallback: MapCameraPosition) -> MapCameraPosition { fatalError() }
    public var positionedByUser: Bool { fatalError() }
    public var region: MKCoordinateRegion? { fatalError() }
    public var rect: MKMapRect? { fatalError() }
    public var camera: MapCamera? { fatalError() }
}

public struct MapCameraBounds {
    public init(centerCoordinateBounds: MKCoordinateRegion, minimumDistance: Double? = nil, maximumDistance: Double? = nil) {}
    public init(minimumDistance: Double? = nil, maximumDistance: Double? = nil) {}
}

public struct MapCameraUpdateContext {
    public var camera: MapCamera { fatalError() }
    public var region: MKCoordinateRegion { fatalError() }
    public var rect: MKMapRect { fatalError() }
}

public enum MapCameraUpdateFrequency: Sendable { case continuous, onEnd }

public struct MapInteractionModes: OptionSet, Sendable {
    public let rawValue: Int
    public init(rawValue: Int) { self.rawValue = rawValue }
    public static let pan = MapInteractionModes(rawValue: 1)
    public static let zoom = MapInteractionModes(rawValue: 2)
    public static let rotate = MapInteractionModes(rawValue: 4)
    public static let pitch = MapInteractionModes(rawValue: 8)
    public static let all = MapInteractionModes(rawValue: 15)
}

// MARK: - MapContent & builder

@MainActor @preconcurrency
public protocol MapContent {
    associatedtype Body: MapContent
    @MapContentBuilder @MainActor @preconcurrency var body: Self.Body { get }
}
extension MapContent where Body == Never {
    public var body: Never { fatalError() }
}
extension Never: MapContent {}
extension Optional: MapContent where Wrapped: MapContent {}
extension _ConditionalContent: MapContent where TrueContent: MapContent, FalseContent: MapContent {}

public struct _TupleMapContent<T>: MapContent { public typealias Body = Never }
public struct EmptyMapContent: MapContent { public typealias Body = Never; public init() {} }

@resultBuilder
public struct MapContentBuilder {
    public static func buildExpression<Content: MapContent>(_ content: Content) -> Content { content }
    public static func buildBlock() -> EmptyMapContent { EmptyMapContent() }
    public static func buildBlock<Content: MapContent>(_ content: Content) -> Content { content }
    public static func buildBlock<each Content: MapContent>(_ content: repeat each Content) -> _TupleMapContent<(repeat each Content)> { fatalError() }
    public static func buildIf<Content: MapContent>(_ content: Content?) -> Content? { content }
    public static func buildEither<T: MapContent, F: MapContent>(first: T) -> _ConditionalContent<T, F> { fatalError() }
    public static func buildEither<T: MapContent, F: MapContent>(second: F) -> _ConditionalContent<T, F> { fatalError() }
}

extension ForEach: MapContent where Content: MapContent { public typealias Body = Never }
extension ForEach where ID == Data.Element.ID, Content: MapContent, Data.Element: Identifiable {
    public init(_ data: Data, @MapContentBuilder content: @escaping (Data.Element) -> Content) { fatalError() }
}
extension ForEach where Content: MapContent {
    public init(_ data: Data, id: KeyPath<Data.Element, ID>, @MapContentBuilder content: @escaping (Data.Element) -> Content) { fatalError() }
}

extension MapContent {
    public func annotationTitles(_ visibility: Visibility) -> some MapContent { self }
    public func annotationSubtitles(_ visibility: Visibility) -> some MapContent { self }
    public func tag<V: Hashable>(_ tag: V) -> some MapContent { self }
}

public enum MKOverlayLevel: Int, Sendable { case aboveRoads = 0, aboveLabels = 1 }

// MARK: - Nội dung bản đồ

public struct MapPolyline: MapContent {
    public typealias Body = Never
    public struct ContourStyle: Equatable, Sendable {
        public static let straight = ContourStyle()
        public static let geodesic = ContourStyle()
    }
    public init(coordinates: [CLLocationCoordinate2D], contourStyle: MapPolyline.ContourStyle = .straight) {}
    public init(points: [MKMapPoint], contourStyle: MapPolyline.ContourStyle = .straight) {}
    public func stroke<S: ShapeStyle>(_ style: S, lineWidth: CGFloat) -> MapPolyline { self }
    public func stroke<S: ShapeStyle>(_ style: S, style strokeStyle: StrokeStyle) -> MapPolyline { self }
    public func strokeStyle(style: StrokeStyle) -> MapPolyline { self }
    public func mapOverlayLevel(level: MKOverlayLevel) -> MapPolyline { self }
}

public struct MapPolygon: MapContent {
    public typealias Body = Never
    public init(coordinates: [CLLocationCoordinate2D]) {}
    public init(points: [MKMapPoint]) {}
    public func foregroundStyle<S: ShapeStyle>(_ style: S) -> MapPolygon { self }
    public func stroke<S: ShapeStyle>(_ style: S, lineWidth: CGFloat) -> MapPolygon { self }
    public func stroke<S: ShapeStyle>(_ style: S, style strokeStyle: StrokeStyle) -> MapPolygon { self }
    public func strokeStyle(style: StrokeStyle) -> MapPolygon { self }
    public func mapOverlayLevel(level: MKOverlayLevel) -> MapPolygon { self }
}

public struct MapCircle: MapContent {
    public typealias Body = Never
    public init(center: CLLocationCoordinate2D, radius: CLLocationDistance) {}
    public func foregroundStyle<S: ShapeStyle>(_ style: S) -> MapCircle { self }
    public func stroke<S: ShapeStyle>(_ style: S, lineWidth: CGFloat) -> MapCircle { self }
    public func stroke<S: ShapeStyle>(_ style: S, style strokeStyle: StrokeStyle) -> MapCircle { self }
    public func strokeStyle(style: StrokeStyle) -> MapCircle { self }
    public func mapOverlayLevel(level: MKOverlayLevel) -> MapCircle { self }
}

public struct Annotation<Label: View, Content: View>: MapContent {
    public typealias Body = Never
    public init(coordinate: CLLocationCoordinate2D, anchor: UnitPoint = .center,
                @ViewBuilder content: () -> Content, @ViewBuilder label: () -> Label) {}
}
extension Annotation where Label == Text {
    public init(_ titleKey: LocalizedStringKey, coordinate: CLLocationCoordinate2D, anchor: UnitPoint = .center, @ViewBuilder content: () -> Content) {}
    @_disfavoredOverload
    public init<S: StringProtocol>(_ title: S, coordinate: CLLocationCoordinate2D, anchor: UnitPoint = .center, @ViewBuilder content: () -> Content) {}
}

public struct Marker<Label: View>: MapContent {
    public typealias Body = Never
    public init(coordinate: CLLocationCoordinate2D, @ViewBuilder label: () -> Label) {}
}
extension Marker where Label == Text {
    public init(_ titleKey: LocalizedStringKey, coordinate: CLLocationCoordinate2D) {}
    @_disfavoredOverload public init<S: StringProtocol>(_ title: S, coordinate: CLLocationCoordinate2D) {}
}
extension Marker where Label == SwiftUI.Label<Text, Image> {
    public init(_ titleKey: LocalizedStringKey, systemImage: String, coordinate: CLLocationCoordinate2D) {}
    @_disfavoredOverload public init<S: StringProtocol>(_ title: S, systemImage: String, coordinate: CLLocationCoordinate2D) {}
    public init(_ titleKey: LocalizedStringKey, image: String, coordinate: CLLocationCoordinate2D) {}
    public init(_ titleKey: LocalizedStringKey, monogram: Text, coordinate: CLLocationCoordinate2D) {}
}

public struct UserLocation {
    public var location: CLLocation? { fatalError() }
}
public struct _DefaultUserAnnotationContent: View { public typealias Body = Never }
public struct UserAnnotation<Content: View>: MapContent {
    public typealias Body = Never
    public init(anchor: UnitPoint = .center, @ViewBuilder content: @escaping (UserLocation) -> Content) {}
}
extension UserAnnotation where Content == _DefaultUserAnnotationContent {
    public init(anchor: UnitPoint = .center) {}
}

// MARK: - Map (View)

public struct MapContentView<SelectedValue: Hashable, Content: MapContent>: View { public typealias Body = Never }

public struct Map<Content: View>: View {
    public typealias Body = Never
}
extension Map {
    public init<C: MapContent>(position: Binding<MapCameraPosition>, bounds: MapCameraBounds? = nil,
                               interactionModes: MapInteractionModes = .all, scope: Namespace.ID? = nil,
                               @MapContentBuilder content: () -> C) where Content == MapContentView<Never, C> {}
    public init<C: MapContent>(initialPosition: MapCameraPosition, bounds: MapCameraBounds? = nil,
                               interactionModes: MapInteractionModes = .all, scope: Namespace.ID? = nil,
                               @MapContentBuilder content: () -> C) where Content == MapContentView<Never, C> {}
    public init(position: Binding<MapCameraPosition>, bounds: MapCameraBounds? = nil,
                interactionModes: MapInteractionModes = .all, scope: Namespace.ID? = nil) where Content == MapContentView<Never, EmptyMapContent> {}
    public init(initialPosition: MapCameraPosition, bounds: MapCameraBounds? = nil,
                interactionModes: MapInteractionModes = .all, scope: Namespace.ID? = nil) where Content == MapContentView<Never, EmptyMapContent> {}
    public init<SelectedValue: Hashable, C: MapContent>(position: Binding<MapCameraPosition>, bounds: MapCameraBounds? = nil,
                                                        interactionModes: MapInteractionModes = .all, selection: Binding<SelectedValue?>,
                                                        scope: Namespace.ID? = nil,
                                                        @MapContentBuilder content: () -> C) where Content == MapContentView<SelectedValue, C> {}
}

public struct MapProxy {
    public func convert(_ coordinate: CLLocationCoordinate2D, to coordinateSpace: some CoordinateSpaceProtocol) -> CGPoint? { fatalError() }
    public func convert(_ point: CGPoint, from coordinateSpace: some CoordinateSpaceProtocol) -> CLLocationCoordinate2D? { fatalError() }
    public var camera: MapCamera? { fatalError() }
    public var region: MKCoordinateRegion? { fatalError() }
}

public struct MapReader<Content: View>: View {
    public typealias Body = Never
    public init(scope: Namespace.ID? = nil, @ViewBuilder content: @escaping (MapProxy) -> Content) {}
}

public struct MapUserLocationButton: View { public typealias Body = Never; public init(scope: Namespace.ID? = nil) {} }
public struct MapCompass: View { public typealias Body = Never; public init(scope: Namespace.ID? = nil) {} }
public struct MapScaleView: View { public typealias Body = Never; public init(anchorEdge: HorizontalEdge = .leading, scope: Namespace.ID? = nil) {} }
public struct MapPitchToggle: View { public typealias Body = Never; public init(scope: Namespace.ID? = nil) {} }

public struct MapStyle {
    public static var standard: MapStyle { fatalError() }
    public static var imagery: MapStyle { fatalError() }
    public static var hybrid: MapStyle { fatalError() }
}

extension View {
    public func mapControls<Content: View>(@ViewBuilder _ content: () -> Content) -> some View { fatalError() }
    public func mapStyle(_ mapStyle: MapStyle) -> some View { fatalError() }
    public func onMapCameraChange(frequency: MapCameraUpdateFrequency = .onEnd, _ action: @escaping () -> Void) -> some View { fatalError() }
    public func onMapCameraChange(frequency: MapCameraUpdateFrequency = .onEnd, _ action: @escaping (MapCameraUpdateContext) -> Void) -> some View { fatalError() }
}
