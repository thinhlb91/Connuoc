-- Con Nước – tin ô nhiễm: lưu HÌNH con kênh/rạch được nhắc trong bài (job tự tìm trên OpenStreetMap)
-- → bấm vào bất kỳ đoạn nào của kênh đó (kể cả kênh dài 20–30 km) đều ra tin; kênh trùng tên ở nơi khác không bị nhầm.
-- Áp dụng: supabase db push (hoặc dán vào SQL Editor → Run). Chạy lại nhiều lần vẫn an toàn.

alter table public.pollution_news
  add column if not exists geom    jsonb,             -- [[lat,lon],…] các điểm dọc kênh (cách nhau ≥ 150 m, ≤ 300 điểm)
  add column if not exists min_lat double precision,
  add column if not exists max_lat double precision,
  add column if not exists min_lon double precision,
  add column if not exists max_lon double precision;

create or replace function public.km_between(a_lat double precision, a_lon double precision, b_lat double precision, b_lon double precision)
returns double precision language sql immutable parallel safe as $$
  select 6371 * 2 * asin(sqrt(power(sin(radians(b_lat - a_lat) / 2), 2)
         + cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lon - a_lon) / 2), 2)))
$$;

-- Giữ nguyên chữ ký hàm cũ (app không phải đổi). lat/lon trả về = điểm của kênh GẦN chỗ bấm nhất (nếu có hình).
-- match: 'gần' = trong p_km quanh chỗ bấm; 'tên' = chỉ trùng tên (app tự xét xa/gần để báo "có thể là nơi khác").
create or replace function public.pollution_for(p_lat double precision, p_lon double precision, p_key text default '',
                                                p_km double precision default 3, p_days int default 730)
returns table (id text, date date, title text, url text, source text, kinds text[], province text, place_text text,
               lat double precision, lon double precision, sources jsonb, dist_km double precision, match text)
language sql stable security invoker set search_path = public as $$
  with k as (select lower(trim(coalesce(p_key, ''))) as key, p_km / 100.0 as m)
  select n.id, n.date, n.title, n.url, n.source, n.kinds, n.province, n.place_text,
         coalesce(g.lat, n.lat), coalesce(g.lon, n.lon), n.sources, g.d,
         case when g.d <= p_km then 'gần' else 'tên' end
  from public.pollution_news n
  cross join k
  left join lateral (
    select (pt->>0)::float8 as lat, (pt->>1)::float8 as lon, public.km_between(p_lat, p_lon, (pt->>0)::float8, (pt->>1)::float8) as d
    from jsonb_array_elements(case when n.geom is not null then n.geom
                                   when n.lat is not null then jsonb_build_array(jsonb_build_array(n.lat, n.lon))
                                   else '[]'::jsonb end) as pt
    where (n.min_lat is null and n.lat is not null and abs(n.lat - p_lat) < k.m and abs(n.lon - p_lon) < k.m)
       or (p_lat between n.min_lat - k.m and n.max_lat + k.m and p_lon between n.min_lon - k.m and n.max_lon + k.m)
    order by 3 limit 1
  ) g on true
  where n.date >= current_date - p_days
    and ( g.d <= p_km
       or (char_length(k.key) >= 4 and (k.key = any(n.water_keys) or position(k.key in n.title_fold) > 0)) )
  order by n.date desc
  limit 20
$$;
grant execute on function public.pollution_for(double precision, double precision, text, double precision, int) to anon, authenticated;
grant execute on function public.km_between(double precision, double precision, double precision, double precision) to anon, authenticated;
