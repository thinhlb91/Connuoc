#!/usr/bin/env bash
# Chạy 1 job dữ liệu Con Nước trên máy chủ riêng (thay cho GitHub Actions).
#   run-job.sh <job>      job: pollution-rss | pollution-zones | kttv-tide | stocking-rss | fresh-species | occ-map
#                              | hydrorivers | ref | calib | intel | alerts | stations | selftest
# Mỗi lượt: khoá chống chạy trùng (flock) → cập nhật code (git pull, lỗi thì dùng bản đang có) → chép code sang thư mục
# làm việc riêng của job, xoá dữ liệu tạm (như máy GitHub mới tinh) → chạy các bước như workflow → ghi log.
set -uo pipefail
JOB=${1:?Dùng: run-job.sh <job>}
BASE=${CONNUOC_HOME:-/opt/connuoc}
REPO=$BASE/repo WORK=$BASE/work/$JOB CACHE=$BASE/cache LOGD=${CONNUOC_LOG:-/var/log/connuoc}
ENVF=${CONNUOC_ENV:-/etc/connuoc.env}
# chạy bằng root (vd. "sudo connuoc-job …") → tự chuyển sang người dùng connuoc: tránh tạo log / khoá / git thuộc root
# (lỗi 26/11/2026: "Permission denied" log + "flock: Bad file descriptor" ở lượt sau). Bỏ qua: CONNUOC_ALLOW_ROOT=1
if [ "$(id -u)" = 0 ] && [ "${CONNUOC_ALLOW_ROOT:-0}" != 1 ] && id -u "${CONNUOC_USER:-connuoc}" >/dev/null 2>&1; then
  exec sudo -u "${CONNUOC_USER:-connuoc}" --preserve-env=FORCE,REPROCESS,REEXTRACT,CONNUOC_HOME,CONNUOC_LOG,CONNUOC_ENV,CONNUOC_NO_PULL,CONNUOC_MODE "$0" "$@"
fi
mkdir -p "$LOGD" "$CACHE" "$BASE/work" "$BASE/state"
LOG=$LOGD/$JOB.log
exec >>"$LOG" 2>&1
exec 9>"$BASE/state/$JOB.lock"
if ! flock -n 9; then echo "$(date '+%F %T') · $JOB đang chạy – bỏ lượt này"; exit 0; fi
echo; echo "===== $(date '+%F %T') · bắt đầu $JOB"
[ -f "$ENVF" ] && { set -a; . "$ENVF"; set +a; }
export NODE_NO_WARNINGS=1
need_key(){ [ -n "${SUPABASE_SERVICE_ROLE_KEY:-}" ] || { echo "Thiếu SUPABASE_SERVICE_ROLE_KEY trong $ENVF"; exit 1; }
  [ -n "${CN_SUPABASE_URL:-${SUPABASE_URL:-}}" ] || { echo "Thiếu CN_SUPABASE_URL trong $ENVF (xem server/config.js)"; exit 1; }; }

# code mới nhất (không bắt buộc: mất mạng tới git thì chạy bằng bản đang có)
if [ -d "$REPO/.git" ] && [ "${CONNUOC_NO_PULL:-0}" != 1 ]; then
  timeout 120 git -C "$REPO" pull -q --ff-only || echo "· git pull lỗi – dùng code đang có ($(git -C "$REPO" log -1 --format='%h %cs'))"
fi
# bản sao run-job.sh mà cron gọi ($0) cũng tự cập nhật theo repo – thay tệp mới (inode mới), lượt đang chạy không bị ảnh hưởng
if [ -f "$REPO/ops/oracle/run-job.sh" ] && ! cmp -s "$REPO/ops/oracle/run-job.sh" "$0"; then install -m 755 "$REPO/ops/oracle/run-job.sh" "$0" 2>/dev/null && echo "· đã cập nhật $0"; fi
[ -f "$REPO/tools/db_sync.js" ] || { echo "Không thấy code ở $REPO"; exit 1; }
mkdir -p "$WORK"
rsync -a --delete --exclude .git --exclude node_modules --exclude /data --exclude /tides "$REPO/" "$WORK/" || { echo "Không chép được code sang $WORK (thiếu rsync?)"; exit 1; }
rm -rf "$WORK/data" "$WORK/tides"
cd "$WORK"

# ---- chạy ở đâu: GitHub Actions là nơi chạy chính cho job nhẹ, Oracle chạy THAY khi GitHub không chạy được
# (hết hạn mức phút, lỗi, GitHub sập); job nặng (vùng ô nhiễm, nguồn thải OSM) Oracle chạy chính, GitHub chỉ chạy khi Oracle im lặng.
# Chế độ: fallback (chỉ chạy khi GitHub chưa chạy xong) · always (luôn chạy) · off. Đổi trong /etc/connuoc.env:
#   CONNUOC_MODE=always          → mọi job chạy trên Oracle, bỏ qua GitHub
#   CONNUOC_MODE_pollution_rss=always (tên job, '-' → '_')
# Chạy tay bỏ kiểm tra: FORCE=1 connuoc-job <job>
declare -A WF=([pollution-rss]=pollution-rss.yml [kttv-tide]=kttv-tide.yml [stocking-rss]=stocking-rss.yml [fresh-species]=fresh-species.yml [occ-map]=occ-map.yml)
declare -A WIN=([pollution-rss]=2 [kttv-tide]=1.2 [stocking-rss]=2 [fresh-species]=6 [occ-map]=6)        # giờ: cửa sổ tìm lượt GitHub
declare -A WAIT=([pollution-rss]=30 [kttv-tide]=25 [stocking-rss]=30 [fresh-species]=30 [occ-map]=60)   # phút: chờ GitHub đang chạy
MV="CONNUOC_MODE_${JOB//-/_}"; MODE=${!MV:-${CONNUOC_MODE:-}}
[ -n "$MODE" ] || { [ -n "${WF[$JOB]:-}" ] && MODE=fallback || MODE=always; }
beat(){ [ "$JOB" = selftest ] || timeout 60 node tools/runner_state.js beat "$JOB" "$1" || true; }
if [ "${FORCE:-0}" != 1 ]; then
  if [ "$MODE" = off ]; then echo "· chế độ off – bỏ"; exit 0; fi
  if [ "$MODE" = fallback ] && [ -n "${WF[$JOB]:-}" ]; then
    if timeout $(( ${WAIT[$JOB]} * 60 + 120 )) node tools/runner_state.js github "${WF[$JOB]}" "${WIN[$JOB]}" "${WAIT[$JOB]}"; then
      beat skip; echo "===== $(date '+%F %T') · $JOB: GitHub đã chạy – Oracle bỏ lượt"; exit 0; fi
  fi
  # vùng ô nhiễm: vừa tính xong (< 50 phút, vd. ngay sau lượt tin ô nhiễm) thì không tính lại
  if [ "$JOB" = pollution-zones ] && [ -f "$BASE/state/$JOB.last" ] && grep -q ' ok$' "$BASE/state/$JOB.last" && [ -n "$(find "$BASE/state/$JOB.last" -mmin -50)" ]; then
    beat skip; echo "· vừa tính xong lúc $(cut -d' ' -f1,2 "$BASE/state/$JOB.last") – bỏ lượt"; exit 0; fi
fi
echo "· chế độ $MODE – Oracle chạy"

# bộ nhớ cho job lớn: 75% RAM
HEAP=$(( $(awk '/MemTotal/{print $2}' /proc/meminfo) * 3 / 4 / 1024 ))
step(){ local t=$1; shift; echo "-- $(date '+%T') $*"; timeout "$t" "$@"; }
st=0
case "$JOB" in
  pollution-rss)
    need_key
    step 5m node tools/db_sync.js pull pollution geocache places_vn || st=1
    TOPIC=onhiem REPROCESS=${REPROCESS:-} step 25m node tools/stocking_rss.js || st=1
    [ $st = 0 ] && { step 5m node tools/db_sync.js push pollution geocache || st=1; }
    # lớp bằng chứng (M1, M2): tin → sự kiện, định vị tin chưa có toạ độ (≤ 30 tin/lượt). Lỗi ở đây không làm hỏng job chính.
    [ $st = 0 ] && { step 5m node tools/intel_sync.js events || echo '· intel events lỗi (không chặn)'; step 15m node tools/intel_sync.js geocode --limit 30 --propagate || echo '· intel geocode lỗi (không chặn)'; }
    # như workflow_run trên GitHub: quét tin xong thì tính lại vùng ô nhiễm (chạy nền, có khoá riêng)
    setsid nohup "$0" pollution-zones >/dev/null 2>&1 < /dev/null &
    ;;
  pollution-zones)
    OSM=$CACHE/osm
    # bản OSM Việt Nam tải lại sau 7 ngày (như cache theo tuần trên GitHub)
    # tải lại khi cũ > 6 ngày, hoặc thiếu fx.geojsonseq (công trình / đối tượng cho lớp bằng chứng – thêm 25/11/2026)
    if [ ! -s "$OSM/ways.opl" ] || [ ! -s "$OSM/fx.geojsonseq" ] || [ -n "$(find "$OSM/ways.opl" -mtime +6 2>/dev/null)" ]; then
      mkdir -p "$CACHE/tmp"
      if step 30m curl -fsSL --retry 4 -A "ConNuoc data job" -o "$CACHE/tmp/vietnam.osm.pbf" https://download.geofabrik.de/asia/vietnam-latest.osm.pbf; then
        step 40m bash tools/pollution_zones_prep.sh "$CACHE/tmp/vietnam.osm.pbf" "$CACHE/tmp/osm" && { rm -rf "$OSM"; mv "$CACHE/tmp/osm" "$OSM"; } || echo "· trích OSM lỗi – dùng bản cũ"
        rm -f "$CACHE/tmp/vietnam.osm.pbf"
      else echo "· tải OSM lỗi – dùng bản cũ"; fi
    fi
    [ -s "$OSM/ways.opl" ] || { echo "Chưa có dữ liệu OSM"; exit 1; }
    need_key
    step 80m node --max-old-space-size=$HEAP tools/pollution_zones_build.js "$OSM/ways.opl" "$OSM/src.geojsonseq" || st=1
    # M1: lịch sử – chỉ ghi các đoạn đổi mức (bản đồ pz_* bị ghi đè mỗi lượt)
    [ $st = 0 ] && { step 15m node tools/intel_sync.js history || echo '· intel history lỗi (không chặn)'; }
    # M1: công trình, đối tượng chịu ảnh hưởng, nguồn thải, danh bạ tên sông kênh (chỉ khi bản OSM có fx.geojsonseq – sau lượt prep mới)
    [ $st = 0 ] && [ -s "$OSM/fx.geojsonseq" ] && { step 20m node tools/intel_load.js "$OSM" || echo '· intel load lỗi (không chặn)'; }
    ;;
  kttv-tide)
    need_key
    step 5m node tools/db_sync.js pull kttv salinity geocache || st=1
    step 15m python3 tools/kttv_tide.py --out tides/kttv.json || st=1
    step 10m python3 tools/salinity_kttv.py || echo 'Chưa có bản tin mặn mới'
    [ $st = 0 ] && { step 5m node tools/db_sync.js push kttv salinity geocache || st=1; }
    [ $st = 0 ] && { step 5m node tools/intel_sync.js salinity || echo '· intel salinity lỗi (không chặn)'; }   # M1: chuỗi mặn theo mùa
    step 10m node tools/intel_sync.js digests || echo '· intel digests lỗi (không chặn)'   # M7: bản tin điểm theo dõi (1 lần/ngày sau bản tin triều/mặn)
    ;;
  stocking-rss)
    need_key
    step 5m node tools/db_sync.js pull stocking geocache places_vn || st=1
    REPROCESS=${REPROCESS:-} step 25m node tools/stocking_rss.js || st=1
    [ $st = 0 ] && { step 5m node tools/db_sync.js push stocking geocache || st=1; }
    ;;
  fresh-species)
    need_key
    step 5m node tools/db_sync.js pull fresh || st=1
    step 25m node tools/fresh_species.js --out data/fresh.json || st=1
    [ $st = 0 ] && { step 5m node tools/db_sync.js push fresh || st=1; }
    ;;
  occ-map)
    need_key
    step 5m node tools/db_sync.js pull occ_vn || st=1
    step 40m node tools/occ_build.js || st=1
    [ $st = 0 ] && { step 20m node tools/water_match.js || st=1; }
    [ $st = 0 ] && { step 5m node tools/db_sync.js push occ_vn water_species || st=1; }
    ;;
  hydrorivers)   # dữ liệu tĩnh – chỉ chạy tay khi đổi cách trích
    need_key
    T=$CACHE/hydrorivers; mkdir -p "$T"
    step 20m curl -fsSL -A "Mozilla/5.0 (ConNuoc data job)" -o "$T/hr.zip" https://data.hydrosheds.org/file/HydroRIVERS/HydroRIVERS_v10_as_shp.zip || st=1
    [ $st = 0 ] && { rm -rf "$T/x"; unzip -q "$T/hr.zip" -d "$T/x" && step 30m python3 tools/hydrorivers_build.py "$T/x/HydroRIVERS_v10_as_shp/HydroRIVERS_v10_as" || st=1; }
    [ $st = 0 ] && { step 10m node tools/app_data_push.js data/hydrorivers "HydroRIVERS v1.0 (HydroSHEDS, WWF) – CC-BY 4.0" || st=1; }
    ;;
  calib)         # hiệu chỉnh mô hình từ pha bắt thực tế (app_data.congdong → app_data.calib), kiểm định ngược
    need_key; step 10m node tools/calib_build.js || st=1 ;;
  ref)           # dữ liệu tham khảo refdata/ → CSDL app_data.ref (chạy tay sau khi sửa refdata/, hoặc để GitHub workflow lo)
    need_key; step 5m node tools/ref_build.js || st=1 ;;
  stations)      # trạm quan trắc CÔNG KHAI (KTTV, OSM, MRC, cổng tỉnh… – tools/stations/*.js) → monitoring_stations. Cần migration 20261126180000
    need_key
    # cantho (quantrac.cantho.gov.vn chặn IP máy Oracle) và osm (Overpass không trả lời máy Oracle) do GitHub Actions chạy – workflow stations.yml
    # chạy mỗi giờ: nguồn chưa tới nhịp (minHours trong tools/stations/*.js) tự bỏ lượt; chuỗi số đo → mstation_readings (migration 20261127090000)
    step 30m node tools/stations_sync.js --skip cantho,osm $( [ "${FORCE:-0}" = 1 ] && echo --force ) || echo '· stations lỗi (chưa áp migration 20261126180000 / 20261127090000?)'
    ;;
  stations-thin) # giữ CSDL gọn: chuỗi trạm tự động cũ hơn 180 ngày còn 1 lượt / 6 giờ (RPC mstation_thin)
    need_key
    step 10m node tools/stations_sync.js --thin 180 || st=1
    ;;
  alerts)        # app Hồ Sơ Con Nước: luật cảnh báo (30 phút/lần). Chưa áp migration 20261126120000 → bỏ qua, không lỗi
    need_key
    step 5m node tools/intel_sync.js alerts || echo '· alerts lỗi (chưa áp migration 20261126120000?)'
    ;;
  intel)         # chạy tay: nạp giấy phép + đồng bộ sự kiện + định vị + lịch sử + mặn (lớp bằng chứng)
    need_key
    for c in datasets events "geocode --limit 60 --propagate" history salinity; do step 20m node tools/intel_sync.js $c || st=1; done
    [ -s "$CACHE/osm/fx.geojsonseq" ] && { step 20m node tools/intel_load.js "$CACHE/osm" || st=1; }
    [ -s "$CACHE/osm/fx.geojsonseq" ] || echo '· chưa có fx.geojsonseq – lượt pollution-zones kế tiếp sẽ tải lại OSM (hoặc xoá $CACHE/osm/ways.opl để ép tải)' ;;
  selftest)      # kiểm tra máy đã đủ công cụ: chạy test job vùng ô nhiễm trên mạng kênh giả lập (không ghi CSDL)
    step 5m node tests/pz.test.js || st=1 ;;
  *) echo "Job không có: $JOB"; exit 2 ;;
esac
echo "===== $(date '+%F %T') · $JOB $([ $st = 0 ] && echo XONG || echo LỖI)"
echo "$(date '+%F %T') $([ $st = 0 ] && echo ok || echo LỖI)" > "$BASE/state/$JOB.last"
beat "$([ $st = 0 ] && echo ok || echo fail)"
[ $st = 0 ] || [ -z "${NOTIFY_URL:-}" ] || curl -fsS -m 20 -d "Con Nước: job $JOB lỗi lúc $(date '+%F %T')" "$NOTIFY_URL" >/dev/null || true
exit $st
