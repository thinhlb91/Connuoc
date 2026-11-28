import Foundation

// Các kiểu dữ liệu khớp với JSON do engine.js (src/ios-engine.js) trả về.

struct Catalog: Decodable {
    let waters: [WaterType]
    let methods: [FishingMethod]
    let fish: [Fish]
    let habs: [Habitat]
}

struct Habitat: Decodable, Identifiable, Hashable {
    let key: String
    let name: String
    let icon: String
    let water: String
    let desc: String?
    var id: String { key }
}

struct WaterType: Decodable, Identifiable, Hashable {
    let key: String
    let name: String
    let desc: String
    let icon: String
    let color: String
    var id: String { key }
}

struct FishingMethod: Decodable, Identifiable, Hashable {
    let key: String
    let name: String
    let waters: [String]
    let gear: String
    let how: String
    var id: String { key }
}

struct Fish: Decodable, Identifiable, Hashable {
    let key: String
    let name: String
    let waters: [String]
    let methods: [String]
    let bait: String
    let tempMin: Double
    let tempMax: Double
    let time: String
    let `where`: String
    let season: String
    let size: String
    let tide: String?
    var id: String { key }
}

struct Spot: Decodable, Identifiable, Hashable {
    let id: Int
    let name: String
    let kind: String
    let lat: Double
    let lon: Double
    let water: String
    let fish: [String]
    let note: String
    let season: String
    let `protected`: Bool
    let community: Bool
    let catches: Int
    let last: Double
}

struct CommunityCatch: Decodable, Identifiable, Hashable {
    let name: String
    let sci: String
    let fish: String?
    let t: Double
    let method: String?
    var id: String { "\(t)-\(name)" }
}

struct Score: Decodable, Hashable {
    let p: Int
    let label: String
    let color: String
}

struct DayItem: Decodable, Identifiable, Hashable {
    let index: Int
    let t: Double
    let label: String
    let date: String
    let p: Int
    let color: String
    let icon: String
    let sub: String
    var id: Int { index }
}

struct HourItem: Decodable, Identifiable, Hashable {
    let h: Int
    let p: Int
    let color: String
    let past: Bool
    var id: Int { h }
}

struct Window: Decodable, Hashable {
    let b: Int
    let e: Int
    let avg: Int
    let t: Double?
}

struct Reason: Decodable, Hashable {
    let v: Int
    let text: String
}

struct LayerInfo: Decodable, Hashable {
    let icon: String
    let name: String
    let range: String
    let why: String
}

struct SpeciesItem: Decodable, Identifiable, Hashable {
    let key: String
    let name: String
    let p: Int
    let label: String
    let color: String
    let layer: LayerInfo
    let reasons: [Reason]
    let bait: String
    let setting: String?
    let bite: String?
    let best: Window?
    var id: String { key }
}

struct ConNuocInfo: Decodable, Hashable {
    let n: String
    let s: String
    let d: String
    let lvl: Int
}

struct SolWindow: Decodable, Hashable {
    let t: Double
    let major: Bool
}

struct Astro: Decodable, Hashable {
    let sunrise: Double
    let sunset: Double
    let moonrise: Double?
    let moonset: Double?
    let moonPhase: Double
    let moonIllum: Double
    let moonName: String
    let moonIcon: String
    let lunarDay: Int
    let conNuoc: ConNuocInfo
    let solunar: [SolWindow]
}

struct WeatherNow: Decodable, Hashable {
    let temp: Double?
    let feels: Double?
    let hum: Double?
    let rain: Double?
    let rainProb: Double?
    let wind: Double?
    let gust: Double?
    let windDir: Double?
    let cloud: Double?
    let pressure: Double?
    let code: Double?
    let desc: String
    let icon: String
    let waterTemp: Double?
    let wave: Double?
}

struct TideExtreme: Decodable, Hashable {
    let t: Double
    let h: Double
    let high: Bool
}

struct TideInfo: Decodable, Hashable {
    let extremes: [TideExtreme]
    let hourly: [Double?]
    let shiftMin: Int?
}

struct KttvEvent: Decodable, Hashable {
    let t: Double
    let high: Bool
    let h: Double
    let edge: Bool
}

struct KttvDay: Decodable, Hashable {
    let t: Double
    let events: [KttvEvent]
}

struct KttvCalib: Decodable, Hashable {
    let ok: Bool
    let min: Int
    let n: Int
    let sd: Double?
    let station: String?
}

struct KttvInfo: Decodable, Hashable {
    let station: String
    let km: Double
    let far: Bool
    let issued: Double?
    let stale: Bool
    let url: String
    let today: [KttvEvent]
    let next: [KttvDay]
    let calib: KttvCalib?
}

struct DepthInfo: Decodable, Hashable {
    let d: Double
    let at: Double
    let now: Double?
    let tideAdjusted: Bool
    let ranges: [[Double]]?
}

struct Forecast: Decodable {
    let day: Int
    let t: Double
    let isToday: Bool
    let heroTime: Double
    let selTime: Double
    let hero: Score
    let days: [DayItem]
    let hours: [HourItem]
    let best: [Window]
    let species: [SpeciesItem]
    let common: Bool
    let astro: Astro
    let weather: WeatherNow?
    let online: Bool
    let coastal: Bool
    let tide: TideInfo?
    let kttv: KttvInfo?
    let depth: DepthInfo?
    // các thẻ giống web
    let alerts: [String]
    let wxCard: WxCard?
    let waterCard: WaterCard
    let tideCard: TideCard
    let shoreCard: ShoreCard?
    let moonWins: [MoonWin]
    let sun: SunInfo
    let spotInfo: SpotInfoCard?
    let advice: [Advice]
    let hourDetail: HourDetail
    let commonNames: [String]
    let manual: ManualCond
}

struct WxCard: Decodable {
    let icon: String
    let desc: String
    let temp: Double?
    let feels: Double?
    let at: Double?
    let wind: Double?
    let dir: String
    let gust: Double?
    let pressure: Double?
    let trend: String
    let dp: Double
    let rain6: Double
    let cloud: Double?
    let hum: Double?
    let daily: String?
}

struct WaterCard: Decodable {
    let wt: Double?
    let src: String
    let wave: Double?
    let period: Double?
    let prefs: [String]
    let note: String?
}

struct TideNow: Decodable { let up: Bool; let h: Double }
struct TideNext: Decodable, Hashable { let t: Double; let high: Bool; let h: Double; let otherDay: Bool }
struct TideStation: Decodable { let name: String; let km: Double; let url: String }

struct TideCard: Decodable {
    let ld: Int
    let cn: String
    let cnDesc: String
    let fresh: Bool
    let freshTidal: Bool?   // nước ngọt nhưng ở vùng triều (kênh rạch ĐBSCL, TP.HCM) → vẫn hiện giờ triều
    let has: Bool
    let online: Bool
    let current: TideNow?
    let next: [TideNext]
    let station: TideStation?
}

// Câu lure bờ biển (src/shore.js → ios-engine shoreCard)
struct ShoreSafety: Decodable { let lv: Int; let label: String; let color: String; let why: [String] }
struct ShoreLine: Decodable, Hashable { let k: String; let v: String; let info: String }
struct ShoreHour: Decodable, Hashable { let h: Int; let lv: Int; let color: String; let eff: Double?; let p: Int? }
struct ShoreLure: Decodable, Hashable {
    let key: String
    let name: String
    let type: String
    let why: String
    let weight: String
    let color: String
    let retrieve: String
    let spot: String
    let leader: String
    enum CodingKeys: String, CodingKey { case key, name, type, why, weight, color, retrieve, spot = "where", leader }
}
struct ShoreCard: Decodable {
    let habName: String
    let safety: ShoreSafety
    let lines: [ShoreLine]
    let hours: [ShoreHour]
    let wins: [Window]
    let lures: [ShoreLure]
}

struct MoonWin: Decodable, Hashable { let major: Bool; let b: Double; let e: Double }

struct SunInfo: Decodable {
    let sunrise: Double
    let sunset: Double
    let dawn: Double?
    let dusk: Double?
    let goldenEnd: Double?
    let golden: Double?
}

struct SpotInfoCard: Decodable {
    let id: Int
    let name: String
    let kind: String
    let note: String
    let season: String
    let fish: [String]
}

struct AdviceBite: Decodable, Hashable {
    let name: String
    let desc: String
    let signals: [BiteSignal]
    let note: String?
}

struct Advice: Decodable, Identifiable {
    let key: String
    let name: String
    let p: Int
    let color: String
    let label: String
    let best: Window?
    let layer: String
    let setting: String?
    let feed: String
    let bite: AdviceBite?
    let bait: String
    let fit: [String]
    let alt: [String]
    let `where`: String
    let tide: String?
    var id: String { key }
}

struct HourSpecies: Decodable, Identifiable {
    let key: String
    let name: String
    let p: Int
    let label: String
    let color: String
    let layer: String
    let setting: String?
    let bite: String?
    let pos: [Reason]
    let neg: [Reason]
    var id: String { key }
}

struct HourDetail: Decodable {
    let h: Int
    let p: Int
    let label: String
    let color: String
    let cond: String
    let common: Bool
    let n: Int
    let per: [HourSpecies]
}

struct ManualCond: Codable, Equatable {
    var sky: String
    var wind: String
    var pres: String
    var wt: String
}

struct NearSpot: Decodable, Hashable { let id: Int; let km: Double }
struct MapSpotList: Decodable {
    let ids: [Int]
    let near: [NearSpot]
    let total: Int
    let latest: Double
}

struct NearWater: Decodable, Identifiable, Hashable {
    let name: String
    let kind: String
    let hab: String
    let km: Double
    let lat: Double
    let lon: Double
    var id: String { "\(name)|\(kind)|\(lat),\(lon)" }
}

struct GuideItem: Decodable, Hashable { let k: String?; let v: String }
struct GuideCard: Decodable, Identifiable, Hashable {
    let title: String
    let items: [GuideItem]
    var id: String { title }
}

struct FishCardInfo: Decodable {
    let lines: [GuideItem]
    let spots: [String]
}

struct PhotoCredit: Decodable, Identifiable {
    let key: String
    let name: String
    let artist: String?
    let license: String?
    let source: String?
    let page: String?
    var id: String { key }
}

struct FishLayer: Decodable, Hashable {
    let icon: String
    let name: String
    let range: String
    let usual: Bool
}

struct MethodInfo: Decodable, Hashable {
    let key: String
    let name: String
    let how: String
    let gear: String
}

struct BiteSignal: Decodable, Hashable {
    let method: String
    let text: String
}

struct BiteInfo: Decodable, Hashable {
    let name: String
    let icon: String
    let desc: String
    let note: String?
    let signals: [BiteSignal]
}

struct SpotRef: Decodable, Hashable, Identifiable {
    let id: Int
    let name: String
}

struct FishDetail: Decodable {
    let key: String
    let name: String
    let sci: String?
    let links: String?
    let waters: [String]
    let size: String
    let time: String?
    let tempMin: Double
    let tempMax: Double
    let bait: String
    let `where`: String
    let season: String
    let tide: String?
    let feed: String?
    let diet: String?
    let predator: Bool
    let layers: [FishLayer]
    let methods: [MethodInfo]
    let bite: BiteInfo?
    let spots: [SpotRef]
}

struct FishPhoto: Decodable, Hashable {
    let url: String
    let artist: String
    let license: String
    let source: String
    let page: String?
}

// MARK: - "Ở đây có cá gì?"

struct Evidence: Decodable, Identifiable, Hashable {
    let key: String
    let name: String
    let conf: String
    let color: String
    let tags: [String]
    let fresh: Bool
    let last: Double
    let oldY: Int
    let sources: Int
    var id: String { key }
}

struct HabOption: Decodable, Identifiable, Hashable {
    let key: String
    let name: String
    let icon: String
    var id: String { key }
}

struct StockEvent: Decodable, Hashable {
    let date: Double?
    let place: String
    let province: String
    let count: String?
    let species: [String]
    let url: String?
    let source: String?
    let exact: Bool
}

struct OtherSpecies: Decodable, Hashable {
    let name: String
    let vn: String
    let count: Int
    let img: String?
}

struct HereInfo: Decodable {
    let loading: Bool
    let name: String
    let hab: String?
    let habSrc: String?
    let habWhy: String?
    let habs: [HabOption]
    let habDesc: String?
    let inland: Bool
    let suggestWater: String?
    let list: [Evidence]
    let fresh: Int
    let snap: String
    let myFish: [String]
    let stock: [StockEvent]
    let others: [OtherSpecies]
    let sources: [String]
}

// MARK: - Bản đồ: vùng nước, dòng chảy, ghi nhận, ô nhiễm, cộng đồng

struct WaterLine: Decodable {
    let g: [[Double]]
    let ww: String
    let name: String
    let kind: String
    let hab: String
    /// chỉ số mặt nước chứa đoạn (−1 / nil: ngoài) – đường tim sông trong mặt nước không vẽ nét, chỉ dùng tô dải màu
    let ip: Int?
    /// chỗ nối đầu / cuối: [đoạn khác, đỉnh của nó, 1 = cùng dòng nước | 0 = nhánh đổ vào]
    let j0: [Int]?
    let j1: [Int]?
}

struct WaterPoly: Decodable {
    let rings: [[[Double]]]
    let name: String
    let kind: String
    let hab: String
    /// bề rộng ước lượng (m)
    let w: Double?
}

struct WaterTiles: Decodable {
    let bad: Int
    let lines: [WaterLine]
    let polys: [WaterPoly]
}

struct WFRow: Decodable, Hashable, Identifiable {
    let key: String
    let name: String
    let count: Int
    let last: String
    let predicted: Bool
    var id: String { key }
}

struct WFInfo: Decodable, Hashable {
    let n: Int
    let inat: Int
    let gbif: Int
    let rows: [WFRow]
}

struct NewsItem: Decodable, Hashable {
    let date: Double?
    let kinds: [String]
    let title: String
    let url: String?
    let source: String?
    let `where`: String
}

struct Salinity: Decodable, Hashable {
    let station: String
    let river: String
    let km: Double
    let gl: Double?
    let label: String
    let color: String
    let issued: Double?
}

struct RiskInfo: Decodable, Hashable {
    let label: String
    let color: String
    let why: [String]
    let partial: Bool
    let flow: Bool
    let model: RiskModel?
}

/// Chi tiết mô hình lan truyền: lưu lượng pha loãng, phần đóng góp từng nguồn
struct RiskModel: Decodable, Hashable {
    let Q: Double
    let qsrc: String
    let Id: Double
    let Ip: Double
    let parts: [RiskPart]
}

struct RiskPart: Decodable, Hashable {
    let name: String
    let ic: String
    let dir: String
    let tt: String
    let pct: Int
}

struct ResInfo: Decodable, Hashable { let n: Int; let ha: Double }

struct WaterQuality: Decodable, Hashable {
    let news: [NewsItem]
    let db: Bool
    let flow: Bool
    let salinity: Salinity?
    let risk: RiskInfo?
}

struct EatInfo: Decodable, Hashable {
    let level: Int
    let label: String
    let color: String
    let text: String
    let reasons: [String]
}

struct OccCount: Decodable, Hashable {
    let records: Int
    let other: Int
}

struct WaterInfo: Decodable {
    let lat: Double
    let lon: Double
    let hab: String
    let habName: String
    let habIcon: String
    let water: String
    let name: String
    let kind: String
    let R: Double
    let occ: OccCount
    let list: [Evidence]
    let fresh: Int
    let wf: WFInfo?
    let quality: WaterQuality
    let eat: EatInfo
}

struct FlowSource: Decodable, Hashable {
    let icon: String
    let name: String
    let along: Double
    let side: String
    let off: Double?
    let url: String?
    let path: [[Double]]
}

/// Nguồn thải góp ≥ 1% vào chỉ số tại chỗ bấm – ghim trên bản đồ
struct FlowMark: Decodable, Hashable {
    let icon: String
    let name: String
    let lat: Double
    let lon: Double
    let pct: Int
    let dir: String
}

struct FlowNews: Decodable, Hashable {
    let name: String
    let url: String?
}

struct FlowInfo: Decodable {
    let error: String?
    let none: Bool?
    let hab: String?
    let name: String?
    let kind: String?
    let line: Bool?
    let g: [[Double]]?
    let tidal: Bool?
    let verdict: Score2?
    let upKm: Double?
    let downKm: Double?
    let tribs: [String]?
    let here: [FlowNews]?
    let sources: [FlowSource]?
    let up: [[[Double]]]?
    let down: [[[Double]]]?
    let res: ResInfo?
    let model: RiskModel?
    let snap: [Double]?
    let snapD: Double?
    let marks: [FlowMark]?
}

struct Score2: Decodable, Hashable {
    let label: String
    let color: String
}

struct OccMarker: Decodable, Identifiable, Hashable {
    let id: Int
    let lat: Double
    let lon: Double
    let n: Int
    let fresh: Bool
}

struct OccRow: Decodable, Identifiable, Hashable {
    let key: String
    let name: String
    let count: Int
    let last: Double
    let year: Bool
    let fresh: Bool
    var id: String { key }
}

struct OccInfo: Decodable {
    let cells: Int
    let inat: Int
    let gbif: Int
    let other: Int
    let updated: Double?
    let rows: [OccRow]
}

struct PolMarker: Decodable, Hashable {
    let lat: Double
    let lon: Double
    let name: String
    let type: String
    let title: String
    let date: Double?
    let kinds: [String]
    let url: String?
}

struct SalMarker: Decodable, Hashable {
    let lat: Double
    let lon: Double
    let station: String
    let river: String
    let gl: Double?
    let label: String
    let color: String
}

struct WQData: Decodable {
    let pol: [PolMarker]
    let sal: [SalMarker]
}

// MARK: - Bảng vùng nước chia nhỏ (hiện dần)

struct WaterFishInfo: Decodable {
    let R: Double
    let water: String
    let occ: OccCount
    let list: [Evidence]
    let fresh: Int
    let wf: WFInfo?
}

struct WaterNewsInfo: Decodable {
    let news: [NewsItem]
    let db: Bool
    let salinity: Salinity?
}

/// Chế độ "An toàn ăn cá": kết luận tại 1 điểm mẫu (0 rủi ro thấp hơn · 1 hạn chế ăn · 2 không nên ăn)
struct EatMark: Decodable {
    let lv: Int
    let risk: String?
}

struct WaterRiskInfo: Decodable {
    let flow: Bool
    let news: [NewsItem]?
    let risk: RiskInfo?
    let eat: EatInfo
}
