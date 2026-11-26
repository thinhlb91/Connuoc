#!/usr/bin/env bash
# Chuẩn bị dữ liệu OSM cho tools/pollution_zones_build.js (cần osmium-tool: apt-get install osmium-tool).
#   tools/pollution_zones_prep.sh <vietnam.osm.pbf> <thư mục ra>
# → <ra>/ways.opl (sông kênh, có toạ độ nút) và <ra>/src.geojsonseq (khu công nghiệp, bãi rác, XLNT, điểm xả, khu dân cư)
set -euo pipefail
PBF=$1; OUT=$2; mkdir -p "$OUT"
osmium tags-filter "$PBF" w/waterway=river,canal,stream,tidal_channel,drain,ditch -o "$OUT/ww.pbf" -O
osmium add-locations-to-ways "$OUT/ww.pbf" -o "$OUT/ww_loc.pbf" -O
osmium cat "$OUT/ww_loc.pbf" -t way -f opl,add_metadata=false,locations_on_ways=true -o "$OUT/ways.opl" -O
osmium tags-filter "$PBF" wr/landuse=industrial,landfill,residential nwr/amenity=waste_disposal nwr/man_made=wastewater_plant,outfall -o "$OUT/src.pbf" -O
osmium export "$OUT/src.pbf" --geometry-types=point,polygon -a type,id -f geojsonseq -o "$OUT/src.geojsonseq" -O
# lớp bằng chứng (tools/intel_load.js): công trình (đập, cống, âu, trạm bơm, nhà máy điện) + đối tượng (nhà máy nước, ao nuôi, bãi tắm)
osmium tags-filter "$PBF" nwr/waterway=dam,weir,sluice_gate,lock_gate nwr/man_made=water_works,water_intake,pumping_station nwr/landuse=aquaculture nwr/power=plant nwr/leisure=swimming_area -o "$OUT/fx.pbf" -O
osmium export "$OUT/fx.pbf" --geometry-types=point,linestring,polygon -a type,id -f geojsonseq -o "$OUT/fx.geojsonseq" -O
rm -f "$OUT/ww.pbf" "$OUT/ww_loc.pbf" "$OUT/src.pbf" "$OUT/fx.pbf"
ls -la "$OUT"
