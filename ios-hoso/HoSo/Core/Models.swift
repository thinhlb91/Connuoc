// Mô hình dữ liệu khớp JSON của máy chủ /v2 (server/intel/app.js, routes.js). Giải mã bằng convertFromSnakeCase.
// Hầu hết trường là tuỳ chọn: máy chủ cũ / CSDL chưa áp migration vẫn giải mã được. Test h2 giải mã toàn bộ JSON mẫu (tests/fixtures/hoso).
import Foundation

// MARK: - Sự kiện

struct EventItem: Codable, Identifiable, Hashable {
    let id: String
    let title: String
    let date: String?
    let kinds: [String]?
    let province: String?
    let placeText: String?
    let lat: Double?
    let lon: Double?
    let status: String?
    let locStatus: String?
    let locConfidence: Double?
    let extract: String?
    let km: Double?
    let url: String?
    let publisher: String?
    let level: String?
    let levelText: String?
    let createdAt: String?

    var kindsText: String { (kinds ?? []).joined(separator: ", ") }
    var located: Bool { lat != nil && lon != nil }
    var serious: Bool { (kinds ?? []).contains { $0.contains("xả thải") || $0.contains("nước đen") || $0.contains("cá chết") } }
}

struct EventsPage: Codable {
    let total: Int
    let offset: Int?
    let events: [EventItem]
}

struct DocumentItem: Codable, Identifiable, Hashable {
    let id: String
    let url: String
    let publisher: String?
    let title: String?
    let excerpt: String?
    let sha256: String?
    let publishedAt: String?
    let collectedAt: String?
    let datasetId: String?
}

struct LocCandidate: Codable, Identifiable, Hashable {
    let id: Int
    let lat: Double
    let lon: Double
    let label: String?
    let score: Double?
    let why: [String]?
    let status: String?
    let source: String?
}

struct Provenance: Codable, Hashable {
    let sourceType: String?
    let evidenceLabel: String?
    let locationLabel: String?
}

struct EventDetail: Codable {
    let event: EventItem
    let water: String?
    let documents: [DocumentItem]
    let candidates: [LocCandidate]
    let duplicates: [EventItem]
    let related: [EventItem]
    let cases: [CaseSummary]
    let provenance: Provenance?
}

struct EventCreateResult: Codable {
    let event: EventItem
    let duplicates: [EventItem]
    let note: String?
}

// MARK: - Hôm nay

struct NationalStats: Codable, Hashable {
    let segments: Int?
    let high: Int?
    let mid: Int?
    let highResOnly: Int?
    let highResOnlyPct: Double?
    let at: String?
    let modelVersion: String?
}

struct EventCounts: Codable {
    let total: Int
    let d7: Int
    let d30: Int
    let seriousD30: Int?
    let locatedPct: Double?
    let recent: [EventItem]
}

struct CaseCounts: Codable {
    let total: Int
    let byState: [String: Int]
    let open: Int
    let recent: [CaseSummary]
}

struct WatchSummary: Codable, Identifiable, Hashable {
    let id: Int
    let label: String
    let lat: Double
    let lon: Double
    let kind: String?
    let radiusKm: Double?
    let attention: Bool
    let summary: String
    let items: Int?
}

struct AlertCounts: Codable {
    let unread: Int
    let recent: [AlertItem]
}

struct ReviewCounts: Codable {
    let locations: Int
    let measurements: Int
}

struct Freshness: Codable {
    let eventsLast: String?
    let salinityIssued: String?
    let mapUpdated: String?
}

struct Overview: Codable {
    let generated: String
    let owner: String?
    let device: Bool?
    let national: NationalStats?
    let events: EventCounts
    let near: [EventItem]?
    let cases: CaseCounts
    let watches: [WatchSummary]
    let alerts: AlertCounts
    let review: ReviewCounts?
    let freshness: Freshness?
}

// MARK: - Đánh giá v2

struct Dimension: Codable, Hashable {
    let state: String
    let level: Int?
    let n: Int?
    let located: Int?
    let resOnly: Bool?
    let cls: String?
    let why: [String]?
}

struct Dimensions: Codable, Hashable {
    let pressure: Dimension?
    let events: Dimension?
    let observed: Dimension?
    let measured: Dimension?
}

struct EatVerdict: Codable, Hashable {
    let level: Int?
    let label: String?
}

struct Assessment: Codable, Hashable {
    let version: String?
    let level: Int?
    let label: String
    let state: String
    let needsEvidence: Bool?
    let dims: Dimensions?
    let notes: [String]?
    let caveat: String?
    let id: String?
    let eat: EatVerdict?
}

// MARK: - Thẻ điểm, mặn

struct SalinityLatest: Codable, Hashable {
    let value: Double
    let unit: String?
    let at: String
}

struct SalinityTrend: Codable, Hashable {
    let delta: Double
    let days: Int
    let dir: String
    let text: String
}

struct SalinityCoverage: Codable, Hashable {
    let pointsMonth: Int
    let pointsTotal: Int
}

struct ValuePoint: Codable, Hashable {
    let at: String
    let value: Double
}

struct SalinityBrief: Codable, Hashable {
    let available: Bool
    let interpolated: Bool?
    let station: String?
    let lat: Double?
    let lon: Double?
    let km: Double?
    let latest: SalinityLatest?
    let ageDays: Double?
    let trend: SalinityTrend?
    let coverage: SalinityCoverage?
    let level: Int?
    let label: String?
    let warnings: [String]?
    let series: [ValuePoint]?
    let check: String?
    let note: String?
    let why: String?
}

struct BriefEvent: Codable, Hashable {
    let id: String?
    let title: String
    let date: String
    let kinds: [String]?
    let km: Double?
    let located: Bool?
    let url: String?
}

struct BriefMeasurement: Codable, Hashable {
    let param: String
    let value: Double
    let unit: String?
    let at: String
    let km: Double?
    let ageDays: Double?
    let lab: String?
}

struct Feature: Codable, Hashable {
    let id: Int?
    let cat: String?
    let kind: String
    let name: String?
    let lat: Double
    let lon: Double
    let km: Double?
}

struct PointBrief: Codable {
    let lat: Double
    let lon: Double
    let name: String?
    let generated: String?
    let assessmentId: String?
    let assessment: Assessment?
    let attention: [String]
    let events: [BriefEvent]
    let measurements: [BriefMeasurement]
    let salinity: SalinityBrief?
    let features: [Feature]
    let stations: [MStation]?
    let checks: [String]
    let unknowns: [String]
    let summary: String
    let note: String?
}

// MARK: - Bản đồ

struct SegmentSource: Codable, Hashable {
    let kind: String
    let kindVi: String?
    let name: String?
    let lat: Double?
    let lon: Double?
    let pct: Double?
    let side: String?
    let label: String?
}

struct Segment: Codable, Identifiable, Hashable {
    let id: String
    let name: String?
    let ww: String?
    let rawLevel: Int?
    let level: Int
    let label: String?
    let state: String?
    let resOnly: Bool?
    let needsEvidence: Bool?
    let tidal: Bool?
    let q: Double?
    let pts: [[Double]]
    let sources: [SegmentSource]?
}

struct SampleMarker: Codable, Hashable {
    let key: String
    let lat: Double
    let lon: Double
    let at: String
    let `class`: String?
    let healthOk: Bool?
    let params: Int?
    let values: [String: Double]?
    let lab: String?
}

struct SalinityMarker: Codable, Hashable {
    let name: String?
    let lat: Double
    let lon: Double
    let value: Double
    let at: String
    let ageDays: Double?
}

struct ObservationMarker: Codable, Hashable {
    let id: Int?
    let lat: Double
    let lon: Double
    let level: Int?
    let at: String
}

struct MapLegend: Codable, Hashable {
    let segments: String?
    let attribution: String?
}

struct MapData: Codable {
    let bbox: [Double]?
    let notes: [String]?
    let events: [EventItem]?
    let segments: [Segment]?
    let sources: [SegmentSource]?
    let receptors: [Feature]?
    let structures: [Feature]?
    let measurements: [SampleMarker]?
    let salinity: [SalinityMarker]?
    let observations: [ObservationMarker]?
    let watches: [WatchItem]?
    let stations: [Station]?
    let mstations: [MStation]?
    let segmentsUpdated: String?
    let legend: MapLegend?
}

struct SegmentSummary: Codable, Hashable {
    let n: Int
    let high: Int
    let mid: Int
    let needsEvidence: Int
    let names: [String]
}

struct AreaResult: Codable {
    let mode: String
    let polygon: [[Double]]
    let areaKm2: Double
    let events: [EventItem]
    let measurements: [SampleMarker]
    let receptors: [Feature]
    let structures: [Feature]
    let observations: [ObservationMarker]
    let watches: [WatchItem]
    let stations: [StationRef]
    let mstations: [MStation]?
    let sources: [SegmentSource]
    let segments: SegmentSummary
    let method: String
    let limits: [String]
}

struct StationRef: Codable, Hashable {
    let id: Int
    let name: String
    let lat: Double
    let lon: Double
}

// MARK: - Số đo

struct Measurement: Codable, Identifiable, Hashable {
    let id: Int
    let param: String
    let name: String?
    let value: Double
    let unit: String
    let at: String
    let lat: Double
    let lon: Double
    let water: String?
    let method: String?
    let lab: String?
    let sampleId: String?
    let status: String
    let stationId: Int?
    let datasetId: String?
    let kind: String?
    let km: Double?
}

struct ParamCount: Codable, Hashable, Identifiable {
    let code: String
    let name: String
    let n: Int
    var id: String { code }
}

struct MeasurementsPage: Codable {
    let total: Int
    let params: [ParamCount]
    let measurements: [Measurement]
}

struct LimitRange: Codable, Hashable {
    let lo: Double?
    let hi: Double?
}

struct Thresholds: Codable, Hashable {
    let op: String?
    let A: LimitRange?
    let B: LimitRange?
    let C: LimitRange?
    let health: Double?
    let ref: String?
}

struct SeriesPoint: Codable, Hashable {
    let at: String
    let value: Double
    let status: String?
    let kind: String?
    let lab: String?
    let km: Double?
    let stationId: Int?
}

struct Series: Codable {
    let param: String
    let name: String
    let unit: String
    let water: String?
    let thresholds: Thresholds
    let points: [SeriesPoint]
    let lastUpdated: String?
    let note: String?
}

struct PendingMeasurements: Codable {
    let measurements: [Measurement]
}

struct ImportResult: Codable {
    let added: Int
    let errors: [String]
    let ids: [Int]?
    let status: String?
    let note: String?
}

struct StandardRow: Codable, Hashable, Identifiable {
    let code: String
    let name: String
    let unit: String
    let table: String
    let tableText: String?
    let op: String?
    let A: String?
    let B: String?
    let C: String?
    let health: String?
    var id: String { table + "|" + code }
}

struct StandardsList: Codable {
    let ref: String
    let effective: String?
    let rows: [StandardRow]
    let note: String?
}

// MARK: - Trạm

struct StationHealth: Codable, Hashable {
    let status: String
    let statusText: String?
    let lastSeen: String?
    let lateMin: Int?
    let gapsWeek: Int?
    let longestGapH: Double?
    let coverageWeek: Double?
    let readingsWeek: Int?
    let calibration: String?
    let battery: Double?
    let signal: Double?
    let warnings: [String]
}

struct Station: Codable, Identifiable, Hashable {
    let id: Int
    let name: String
    let lat: Double
    let lon: Double
    let kind: String?
    let params: [String]?
    let intervalMin: Int?
    let calibrationDue: String?
    let notes: String?
    let lastSeen: String?
    let battery: Double?
    let signal: Double?
    let health: StationHealth?
}

struct StationsPage: Codable {
    let stations: [Station]
}

struct StationDetail: Codable {
    let station: Station
    let latest: [Measurement]
}

struct StationCreated: Codable {
    let station: Station
}

// MARK: - Theo dõi, cảnh báo

struct WatchItem: Codable, Identifiable, Hashable {
    let id: Int
    let label: String
    let lat: Double
    let lon: Double
    let kind: String?
    let radiusKm: Double?
}

struct WatchesPage: Codable {
    let watches: [WatchItem]
}

struct DigestItem: Codable, Hashable {
    let k: String
    let pri: Int
    let t: String
    let `where`: String?
    let check: String?
    let url: String?
}

struct Digest: Codable {
    let since: String?
    let items: [DigestItem]
    let summary: String
    let note: String?
}

struct WatchBrief: Codable {
    let watch: WatchItem
    let brief: PointBrief
    let digest: Digest
}

struct AlertItem: Codable, Identifiable, Hashable {
    let id: Int
    let ruleId: Int?
    let at: String
    let level: Int
    let title: String
    let detail: JSONValue?
    let read: Bool
}

struct AlertRule: Codable, Identifiable, Hashable {
    let id: Int
    let kind: String
    let kindText: String?
    let name: String
    let watchId: Int?
    let stationId: Int?
    let param: String?
    let op: String?
    let value: Double?
    let windowMin: Int?
    let minCount: Int?
    let radiusKm: Double?
    let channel: String?
    let active: Bool
    let lastState: Bool?
    let lastFired: String?
    let lastEval: String?
}

struct AlertsPage: Codable {
    let alerts: [AlertItem]
    let rules: [AlertRule]
}

struct RuleCreated: Codable {
    let rule: AlertRule
}

// MARK: - Hồ sơ sự cố

struct CaseSummary: Codable, Identifiable, Hashable {
    let id: String
    let eventId: String?
    let title: String
    let state: String
    let owner: String?
    let createdAt: String?
    let updatedAt: String?
}

struct CasesPage: Codable {
    let cases: [CaseSummary]
}

struct DossierLocation: Codable, Hashable {
    let lat: Double
    let lon: Double
    let status: String?
    let confidence: Double?
}

struct DossierEvent: Codable, Hashable {
    let id: String
    let title: String
    let kinds: [String]?
    let date: String?
    let province: String?
    let location: DossierLocation?
}

struct TimelineItem: Codable, Hashable {
    let date: String
    let kinds: [String]?
    let title: String
    let url: String?
    let source: String?
    let `where`: String?
    let id: String?
}

struct UpstreamItem: Codable, Hashable {
    let name: String?
    let kind: String?
    let dist: String?
    let label: String?
    let blocked: String?
}

struct DownstreamItem: Codable, Hashable {
    let name: String?
    let kind: String?
    let dist: String?
}

struct DossierFlow: Codable, Hashable {
    let tidal: Bool?
    let upKm: Double?
    let downKm: Double?
    let verdict: String?
    let confidence: String?
    let flags: [String]?
    let flagText: [String]?
}

struct Hypothesis: Codable, Identifiable, Hashable {
    let id: String
    let text: String
    let basis: [String]?
    let test: String?
    let status: String
    let statusText: String?
    let auto: Bool?
    let notes: [HypothesisNote]?
}

struct HypothesisNote: Codable, Hashable {
    let at: String
    let by: String?
    let side: String
    let text: String
}

struct DossierMeasurement: Codable, Hashable {
    let at: String
    let `class`: String?
    let health: String?
    let values: [String: Double]?
}

struct ChecklistItem: Codable, Hashable {
    let k: String
    let t: String
    let done: Bool
    let hint: String?
}

struct SamplingPoint: Codable, Hashable {
    let role: String
    let name: String
    let lat: Double
    let lon: Double
    let why: String
    let params: String?
}

struct Dossier: Codable {
    let version: String?
    let generated: String?
    let event: DossierEvent
    let candidates: [LocCandidate]?
    let timeline: [TimelineItem]
    let upstream: [UpstreamItem]
    let downstream: [DownstreamItem]
    let structures: [DownstreamItem]?
    let flow: DossierFlow?
    let hypotheses: [Hypothesis]?
    let measurements: [DossierMeasurement]?
    let assessment: Assessment?
    let checklist: [ChecklistItem]
    let sampling: [SamplingPoint]
    let unknowns: [String]
    let disclaimer: String?
}

struct CaseRecord: Codable, Identifiable {
    let id: String
    let eventId: String?
    let title: String
    let state: String
    let owner: String?
    let dossier: Dossier?
    let createdAt: String?
    let updatedAt: String?
}

struct CaseActivity: Codable, Identifiable, Hashable {
    let id: Int
    let actor: String
    let action: String
    let fromState: String?
    let toState: String?
    let note: String?
    let at: String?
    let createdAt: String?
}

struct CaseItemRecord: Codable, Identifiable, Hashable {
    let id: Int
    let kind: String
    let url: String?
    let title: String?
    let note: String?
    let sha256: String?
    let bytes: Int?
    let addedBy: String?
    let at: String?
    let createdAt: String?
}

struct CaseTask: Codable, Identifiable, Hashable {
    let k: String
    let t: String
    let hint: String?
    let autoDone: Bool?
    let custom: Bool?
    let done: Bool
    let note: String?
    let assignee: String?
    let due: String?
    let by: String?
    let at: String?
    var id: String { k }
}

struct CaseView: Codable {
    let hypotheses: [Hypothesis]
    let tasks: [CaseTask]
}

struct NextState: Codable, Hashable, Identifiable {
    let state: String
    let text: String
    var id: String { state }
}

struct CaseDetail: Codable {
    let `case`: CaseRecord
    let activity: [CaseActivity]
    let items: [CaseItemRecord]
    let view: CaseView?
    let next: [NextState]?
    let stateText: String?
}

struct CaseCreated: Codable {
    let `case`: CaseRecord
    let dossier: Dossier
}

struct CaseViewResult: Codable {
    let view: CaseView
}

struct CaseItemResult: Codable {
    let item: CaseItemRecord
}

struct ShareResult: Codable {
    let token: String
    let expires: String
    let days: Int
    let url: String
    let pdf: String
}

struct StateResult: Codable {
    let id: String
    let from: String?
    let to: String
}

// MARK: - Duyệt

struct ReviewEvent: Codable, Identifiable, Hashable {
    let id: String
    let title: String
    let kinds: [String]?
    let occurredOn: String?
    let province: String?
    let candidates: [LocCandidate]
}

struct ReviewPending: Codable {
    let pending: [ReviewEvent]
}

// MARK: - Minh bạch

struct ModelCardItem: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let version: String
    let purpose: String
    let inputs: [String]
    let rules: [String]
    let validated: [String]
    let notValidated: [String]
    let lastReview: String?
}

struct ModelCardLive: Codable, Hashable {
    let segments: Int?
    let high: Int?
    let mid: Int?
    let highResOnly: Int?
    let highResOnlyPct: Double?
    let note: String?
}

struct ModelCard: Codable {
    let generated: String?
    let cards: [ModelCardItem]
    let live: ModelCardLive?
    let notDoing: [String]
}

struct DatasetItem: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let owner: String?
    let license: String?
    let url: String?
    let attribution: String?
    let commercial: String?
    let redistribute: String?
    let notes: String?
}

struct DatasetsPage: Codable {
    let datasets: [DatasetItem]
}

struct AuditEntry: Codable, Identifiable, Hashable {
    let id: Int
    let actor: String
    let action: String
    let entity: String?
    let entityId: String?
    let at: String?
}

struct AuditPage: Codable {
    let log: [AuditEntry]
}

struct HealthInfo: Codable {
    let ok: Bool
    let version: String?
    let db: Bool?
}

struct OkResult: Codable {
    let ok: Bool?
}

// MARK: - Trạm quan trắc công khai (KTTV, OSM, MRC, cổng tỉnh…)

struct LatestValue: Codable, Hashable {
    let value: Double
    let unit: String?
    let at: String?
    let kind: String?
}

struct MStation: Codable, Identifiable, Hashable {
    let id: String
    let source: String
    let name: String
    let kind: String
    let kindText: String?
    let `operator`: String?
    let province: String?
    let waterBody: String?
    let lat: Double
    let lon: Double
    let locQuality: String?
    let params: [String]?
    let url: String?
    let status: String?
    let lastSeen: String?
    let latest: [String: LatestValue]?
    let datasetId: String?
    let alsoIn: [String]?
    let km: Double?
    let ageDays: Double?
    let quality: StationQuality?
}

struct MStationsPage: Codable {
    let total: Int
    let bySource: [String: Int]?
    let stations: [MStation]
}

struct MStationDetail: Codable {
    let station: MStation
    let meta: JSONValue?
    let measurements: [Measurement]
    let params: [ParamCount]
    let seriesStored: Int?
    let seriesPolicy: String?
    let note: String?
}

/// diễn biến 1 trạm theo giai đoạn – chuỗi Con Nước tự lưu (GET /v2/mstations/:id/history)
struct MStationHistory: Codable {
    let station: MStation
    let range: String
    let bucket: String
    let param: String?
    let name: String?
    let unit: String?
    let thresholds: Thresholds?
    let params: [HistParam]
    let series: [HistBucket]
    let levels: [LevelBucket]
    let rounds: Int
    let total: Int
    let firstAt: String?
    let lastAt: String?
    let storedSince: String?
    let trend: HistTrend?
    let levelTrend: LevelTrend?
    let note: String?
}

struct HistParam: Codable, Hashable, Identifiable {
    let code: String
    let name: String
    let unit: String?
    let n: Int
    var id: String { code }
}

struct HistBucket: Codable, Hashable {
    let t: String
    let n: Int
    let avg: Double
    let min: Double
    let max: Double
}

struct LevelBucket: Codable, Hashable {
    let t: String
    let n: Int
    let low: Int
    let mid: Int
    let high: Int
    let worst: Int
    let cls: String?
}

struct HistTrend: Codable, Hashable {
    let fromAvg: Double
    let toAvg: Double
    let changePct: Int?
    let direction: String
    let assessment: String?
    let text: String
}

struct LevelTrend: Codable, Hashable {
    let highShareFrom: Double
    let highShareTo: Double
    let text: String
}

struct MSourceCount: Codable, Hashable, Identifiable {
    let id: String
    let n: Int
    let lastSeen: String?
    let datasetId: String?
}

struct MKindCount: Codable, Hashable, Identifiable {
    let id: String
    let text: String
    let n: Int
}

struct MStationSummary: Codable {
    let total: Int
    let sources: [MSourceCount]
    let kinds: [MKindCount]
}

// MARK: - Bản đồ ô nhiễm theo số đo + mô hình (/v2/pollution-map)

/// phân loại 1 trạm theo QCVN 08:2023 (từ số liệu thực đo nguồn công bố)
struct StationQuality: Codable, Hashable {
    let level: Int
    let label: String
    let cls: String?
    let wqi: Double?
    let healthOk: Bool?
    let exceed: [String]?
    let at: String?
    let ageDays: Int?
    let fresh: Bool
    let params: [String]?
    let method: String?
}

struct PolStation: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let lat: Double
    let lon: Double
    let level: Int
    let label: String
    let cls: String?
    let wqi: Double?
    let exceed: [String]?
    let at: String?
    let ageDays: Int?
    let fresh: Bool
    let method: String?
}

struct PolStationRef: Codable, Hashable {
    let stationId: String?
    let station: String?
    let km: Double?
    let at: String?
    let ageDays: Int?
    let cls: String?
    let level: Int?
    let fresh: Bool?
}

struct PolBasis: Codable, Hashable {
    let estimate: Double?
    let confidence: Double?
    let stations: [PolStationRef]?
    let how: String?
    let stationId: String?
    let station: String?
    let km: Double?
    let at: String?
    let ageDays: Int?
    let cls: String?
    let wqi: Double?
    let method: String?
    let exceed: [String]?
    let note: String?
    let model: Int?
    let resOnly: Bool?
}

struct PolLine: Codable, Identifiable, Hashable {
    let id: String
    let name: String?
    let kind: String?
    let level: Int?
    let label: String
    let state: String
    let needsEvidence: Bool?
    let basis: PolBasis?
    let pts: [[Double]]
}

struct PolPoly: Codable, Identifiable, Hashable {
    let id: String
    let name: String?
    let kind: String?
    let level: Int?
    let label: String
    let state: String
    let basis: PolBasis?
    let rings: [[[Double]]]
}

struct PolLegend: Codable, Hashable {
    let order: [String]?
    let method: String?
    let attribution: String?
}

struct PollutionMap: Codable {
    let z: Int?
    let generated: String?
    let lines: [PolLine]
    let polys: [PolPoly]
    let summary: [String: Int]?
    let stations: [PolStation]
    let legend: PolLegend?
}
