// Hợp đồng JSON máy chủ /v2 ↔ app iOS "Hồ Sơ Con Nước": giải mã mọi JSON mẫu (tests/fixtures/hoso, do h1 sinh) bằng đúng
// mô hình của app (ios-hoso/HoSo/Core) + kiểm vài giá trị then chốt. Chạy bởi tests/h2.test.js (đổi tên thành main.swift khi biên dịch).
import Foundation

let dir = CommandLine.arguments[1]
var pass = 0
var fail = 0

func load<T: Decodable>(_ name: String, _ t: T.Type) -> T? {
    let url = URL(fileURLWithPath: dir).appendingPathComponent(name + ".json")
    guard let data = try? Data(contentsOf: url) else { print("  ✗ thiếu tệp \(name).json"); fail += 1; return nil }
    do { return try APIClient.decoder().decode(T.self, from: data) }
    catch { print("  ✗ \(name): \(error)"); fail += 1; return nil }
}
func check<T: Decodable>(_ name: String, _ t: T.Type, _ desc: String, _ ok: (T) -> Bool) {
    guard let v = load(name, t) else { return }
    if ok(v) { pass += 1; print("  ✓ \(name) – \(desc)") } else { fail += 1; print("  ✗ \(name) – \(desc)") }
}

check("overview", Overview.self, "thống kê + sự kiện + quanh tôi") { $0.events.d7 == 2 && $0.national?.highResOnlyPct == 64.6 && ($0.near ?? []).count == 2 && $0.review == nil }
check("events", EventsPage.self, "danh sách có link bài gốc") { $0.total == 2 && $0.events[0].url != nil }
check("event_detail", EventDetail.self, "tài liệu + trùng lặp + nguồn gốc") { $0.documents.count == 1 && $0.duplicates.first?.level == "co_the" && $0.provenance?.locationLabel == "Đã duyệt" }
check("event_create", EventCreateResult.self, "sự kiện nhập tay") { $0.event.locStatus == "auto" }
check("map", MapData.self, "đoạn sông v2 + lớp") { ($0.segments ?? []).contains { $0.needsEvidence == true && $0.level == 1 && $0.rawLevel == 2 } && ($0.structures ?? []).count == 2 && ($0.salinity ?? []).count >= 1 }
check("area", AreaResult.self, "vùng vẽ") { $0.mode == "polygon" && $0.areaKm2 > 1 && $0.limits.count >= 3 }
check("brief", PointBrief.self, "thẻ điểm") { $0.assessmentId != nil && $0.assessment?.dims?.pressure?.level == 2 && !$0.checks.isEmpty }
check("salinity", SalinityBrief.self, "mặn không nội suy, có xu hướng") { $0.available && $0.interpolated == false && $0.trend?.dir == "tang" && ($0.coverage?.pointsMonth ?? 0) >= 3 }
check("measurements", MeasurementsPage.self, "số đo + thông số") { !$0.params.isEmpty && $0.measurements.allSatisfy { $0.status != "pending" } }
check("series", Series.self, "chuỗi bản tin mặn") { $0.points.count == 4 && $0.points[0].kind == "ban_tin" }
check("series_bod", Series.self, "ngưỡng QCVN BOD5") { $0.thresholds.A?.hi == 4 && $0.thresholds.C?.hi == 10 }
check("pending", PendingMeasurements.self, "số đo chờ duyệt") { $0.measurements.count == 2 }
check("standards", StandardsList.self, "danh mục chuẩn") { $0.rows.count >= 40 }
check("stations", StationsPage.self, "trạm + tình trạng") { $0.stations[0].health?.calibration == "qua_han" && ($0.stations[0].health?.gapsWeek ?? 0) >= 1 }
check("station_detail", StationDetail.self, "chi tiết trạm") { !$0.latest.isEmpty }
check("watches", WatchesPage.self, "điểm theo dõi") { $0.watches.count == 1 }
check("watch_brief", WatchBrief.self, "thẻ điểm theo dõi + bản tin") { !$0.digest.items.isEmpty }
check("alerts", AlertsPage.self, "cảnh báo + luật") { $0.alerts.count == 3 && $0.rules.count == 3 && $0.alerts.contains { $0.detail?["streak"] != nil } }
check("cases", CasesPage.self, "danh sách hồ sơ") { $0.cases.count == 1 }
check("case_create", CaseCreated.self, "hồ sơ mới: giả thuyết + đập") { ($0.dossier.hypotheses ?? []).count >= 3 && ($0.dossier.flow?.flags ?? []).contains("nguon_sau_cong_trinh") }
check("case_detail", CaseDetail.self, "giả thuyết, việc, bước kế tiếp, nhật ký") { ($0.view?.hypotheses.count ?? 0) >= 4 && ($0.view?.tasks.contains { $0.custom == true } ?? false) && !($0.next ?? []).isEmpty && !$0.activity.isEmpty }
check("case_item", CaseItemResult.self, "đính kèm") { $0.item.kind == "note" }
check("share", ShareResult.self, "link chia sẻ") { $0.url.hasPrefix("/v2/share/") }
check("import", ImportResult.self, "nộp CSV") { $0.added == 1 }
check("readings", ImportResult.self, "đẩy số đo trạm") { $0.added == 3 && $0.status == "pending" }
check("review", ReviewPending.self, "hàng chờ duyệt vị trí") { $0.pending.count == 1 && $0.pending[0].candidates.count == 1 }
check("model_card", ModelCard.self, "thẻ mô hình") { $0.cards.count >= 4 && !$0.notDoing.isEmpty }
check("datasets", DatasetsPage.self, "giấy phép dữ liệu") { $0.datasets.count >= 10 }
check("audit", AuditPage.self, "nhật ký") { !$0.log.isEmpty }
check("mstations", MStationsPage.self, "trạm quan trắc công khai quanh điểm") { $0.stations.first?.km ?? 99 < 1 && ($0.stations.first?.latest?["do"]?.kind == "thuc_do") }
check("mstation_summary", MStationSummary.self, "tóm tắt trạm theo nguồn") { $0.total >= 5 && !$0.kinds.isEmpty }
check("mstation_detail", MStationDetail.self, "chi tiết trạm công khai") { $0.measurements.count == 2 && !$0.params.isEmpty && $0.seriesStored == 2 }
check("mstation_history_wqi", MStationHistory.self, "diễn biến WQI theo tháng (TP.HCM)") { $0.param == "wqi" && $0.bucket == "month" && $0.series.count >= 33 }
check("mstation_history", MStationHistory.self, "diễn biến trạm theo giai đoạn") { $0.param == "cod" && $0.series.count >= 6 && !$0.levels.isEmpty && $0.trend?.assessment == "xau_di" && $0.levelTrend != nil && $0.thresholds != nil }
check("pollution_map", PollutionMap.self, "bản đồ ô nhiễm theo số đo") { $0.lines.contains { $0.state == "verified" && $0.basis?.cls == "D" } && $0.lines.contains { $0.state == "verified" } && !$0.stations.isEmpty && ($0.legend?.order?.count ?? 0) == 5 }
// định dạng
let okDate = Fmt.date("2026-11-26T03:16:09.969Z") != nil && Fmt.date("2026-11-26 03:16:09.969+00") != nil && Fmt.date("2026-11-26") != nil
if okDate && Fmt.km(0.45) == "450 m" { pass += 1; print("  ✓ Fmt: ngày ISO/Postgres/ngày trơn, khoảng cách") } else { fail += 1; print("  ✗ Fmt ngày / khoảng cách") }
print("\n\(pass) đạt, \(fail) lỗi")
exit(fail == 0 ? 0 : 1)
