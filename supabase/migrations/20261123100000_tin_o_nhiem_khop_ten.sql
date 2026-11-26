-- Tra tin ô nhiễm theo tên: khớp NGUYÊN TỪ trên tiêu đề (trước: position() khớp cả chuỗi con, vd "tri an" trong "chi tri an…")
-- và cho phép khoá có loại vùng nước ("song lam", "kenh bac") – app gửi khoá này khi tên lõi ngắn (< 4 ký tự),
-- trước đây tên ngắn (sông Lam, sông Lừ, sông Mã, kênh Bắc…) bị bỏ qua hoàn toàn. water_keys (job ghi) có cả tên lõi lẫn tên kèm loại.
create or replace function public.pollution_for(p_lat double precision, p_lon double precision, p_key text default '',
                                                p_km double precision default 3, p_days int default 730)
returns table (id text, date date, title text, url text, source text, kinds text[], province text, place_text text,
               lat double precision, lon double precision, sources jsonb, dist_km double precision, match text)
language sql stable security invoker set search_path = public as $$
  with k as (select lower(trim(coalesce(p_key, ''))) as key, p_km / 100.0 as m),
       kr as (select key, m, '(^|[^a-z0-9])' || regexp_replace(key, '([^a-z0-9 ])', '\\\1', 'g') || '([^a-z0-9]|$)' as re from k)
  select n.id, n.date, n.title, n.url, n.source, n.kinds, n.province, n.place_text,
         coalesce(g.lat, n.lat), coalesce(g.lon, n.lon), n.sources, g.d,
         case when g.d <= p_km then 'gần' else 'tên' end
  from public.pollution_news n
  cross join kr k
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
       or (char_length(k.key) >= 4 and (k.key = any(n.water_keys)
           -- khớp tiêu đề, trừ khi tin nói về vùng nước tên DÀI hơn ("kênh Bắc" ≠ "kênh Bắc Hưng Hải")
           or (n.title_fold ~ k.re and not exists (select 1 from unnest(n.water_keys) w where w like k.key || ' %')))) )
  order by n.date desc
  limit 20
$$;
grant execute on function public.pollution_for(double precision, double precision, text, double precision, int) to anon, authenticated;
