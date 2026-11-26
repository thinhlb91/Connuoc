-- Chuỗi số đo của TRẠM QUAN TRẮC CÔNG KHAI (27/11/2026): lưu MỌI lượt lấy về vào CSDL riêng của Con Nước
-- → vẽ biểu đồ diễn biến ô nhiễm theo giai đoạn, không phụ thuộc nguồn bên thứ 3 còn hay mất.
-- 1 dòng = 1 trạm × 1 thời điểm, mọi thông số trong v (gọn hơn bảng measurements ~10 lần).
-- Job tools/stations_sync.js ghi (mỗi giờ, mỗi nguồn theo nhịp riêng). Áp 1 lần: Supabase → SQL Editor → dán toàn bộ → Run. Chạy lại không sao.
create table if not exists public.mstation_readings(
  station_id text not null references public.monitoring_stations(id) on delete cascade,
  at timestamptz not null,                       -- thời điểm đo (trạm tự động: làm tròn về đầu khung 1–24 giờ)
  v jsonb not null,                              -- {thông số: giá trị} theo đơn vị chuẩn của Con Nước
  kind text not null default 'thuc_do' check (kind in ('thuc_do','ban_tin')),
  source text not null,                          -- mã bộ chuyển đổi (hcm, cantho, kttv_hydro, mkdc_wq…)
  primary key(station_id,at));
create index if not exists mstation_readings_src_at on public.mstation_readings(source,at desc);
alter table public.mstation_readings enable row level security;
drop policy if exists mstation_readings_read on public.mstation_readings;
create policy mstation_readings_read on public.mstation_readings for select to anon, authenticated using (true);

-- chuyển số đo trạm công khai đã lưu trước đây (bảng measurements, có mstation_id) sang bảng chuỗi
insert into public.mstation_readings(station_id,at,v,kind,source)
select m.mstation_id,m.at,jsonb_object_agg(m.param,m.value),'thuc_do',s.source
from public.measurements m join public.monitoring_stations s on s.id=m.mstation_id
where m.mstation_id is not null
group by m.mstation_id,m.at,s.source
on conflict do nothing;

-- giữ CSDL gọn: trạm tự động quá p_days ngày chỉ giữ 1 lượt / 6 giờ (00, 06, 12, 18 giờ UTC); số đo định kỳ giữ hết
create or replace function public.mstation_thin(p_days int default 180)
returns int language plpgsql as $$
declare k int;
begin
  delete from public.mstation_readings r using public.monitoring_stations s
  where s.id=r.station_id and s.kind in ('chat_luong_tu_dong','man','muc_nuoc','trieu','khi_tuong_thuy_van','nuoc_duoi_dat')
    and r.at < now()-make_interval(days=>greatest(p_days,30))
    and (extract(hour from r.at at time zone 'UTC')::int % 6 <> 0 or extract(minute from r.at at time zone 'UTC')::int <> 0);
  get diagnostics k = row_count;
  return k;
end $$;
grant execute on function public.mstation_thin(int) to service_role;
