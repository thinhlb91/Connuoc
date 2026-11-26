-- Trạm quan trắc CÔNG KHAI (26/11/2026): gom mọi trạm đo nước công bố công khai (KTTV, NAWAPI, MRC, cổng tỉnh, OSM…) về 1 bảng.
-- Khác bảng "stations" (trạm do người dùng khai báo). Job tools/stations_sync.js nạp – mỗi nguồn 1 bộ chuyển đổi (tools/stations/*.js).
-- Áp 1 lần: Supabase → SQL Editor → dán toàn bộ → Run. Chạy lại không sao.
create table if not exists public.monitoring_stations(
  id text primary key,                          -- "<nguồn>:<mã trạm>"
  source text not null,                         -- mã bộ chuyển đổi (kttv_tide, kttv_salinity, osm, mrc…)
  dataset_id text references public.datasets(id),
  code text, name text not null,
  kind text not null default 'khac' check (kind in ('chat_luong_tu_dong','chat_luong_dinh_ky','muc_nuoc','trieu','man','nuoc_duoi_dat','xa_thai','khi_tuong_thuy_van','khac')),
  operator text, province text, water_body text,
  lat double precision not null, lon double precision not null, geom extensions.geography(Point,4326),
  loc_quality text,                             -- 'chinh_xac' | 'xap_xi' (vd. toạ độ lấy từ Wikipedia / địa danh)
  params text[] not null default '{}',
  url text,                                     -- trang gốc của trạm / nguồn
  status text not null default 'khong_ro' check (status in ('hoat_dong','ngung','khong_ro')),
  last_seen timestamptz,                        -- lần cuối nguồn có số liệu
  latest jsonb,                                 -- {param:{value,unit,at,kind}} – số liệu mới nhất nguồn công bố
  meta jsonb, updated_at timestamptz not null default now());
create index if not exists monitoring_stations_src on public.monitoring_stations(source);
create index if not exists monitoring_stations_ll on public.monitoring_stations(lat,lon);
drop trigger if exists monitoring_stations_geom on public.monitoring_stations;
create trigger monitoring_stations_geom before insert or update of lat,lon on public.monitoring_stations for each row execute function public.intel_set_geom();
-- số đo của trạm công khai đi vào measurements (status 'published') kèm mã trạm
alter table public.measurements add column if not exists mstation_id text references public.monitoring_stations(id) on delete set null;
create index if not exists measurements_mstation on public.measurements(mstation_id,at desc);
alter table public.monitoring_stations enable row level security;
-- đọc công khai như datasets / standards (chỉ metadata trạm + số liệu nguồn đã công bố)
drop policy if exists monitoring_stations_read on public.monitoring_stations;
create policy monitoring_stations_read on public.monitoring_stations for select to anon, authenticated using (true);
