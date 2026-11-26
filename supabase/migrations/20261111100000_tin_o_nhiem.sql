-- Con Nước – CSDL tin ô nhiễm nguồn nước (cá chết, xả thải, nước đen, tảo nở hoa…)
-- Job GitHub Actions "Tin ô nhiễm nguồn nước" đọc RSS báo chí mỗi ngày → ghi vào đây (khoá service role, bỏ qua RLS).
-- App chỉ ĐỌC: bấm vào một kênh/rạch/sông/hồ → gọi hàm pollution_for(lat, lon, tên) → các tin liên quan.
-- Chỉ lưu tiêu đề, link, nguồn, ngày, nơi, loại sự cố – không chép nội dung bài báo.
-- Áp dụng: supabase db push (hoặc dán vào SQL Editor → Run). Chạy lại nhiều lần vẫn an toàn.

create table if not exists public.pollution_news (
  id          text primary key,                 -- khoá từ tiêu đề đã bỏ dấu
  date        date not null,
  title       text not null,
  url         text not null,
  source      text,
  kinds       text[] not null default '{}',     -- cá chết / xả thải / nước đen, hôi / tảo nở hoa / rác, ô nhiễm
  province    text,
  place_text  text,                             -- nơi nhắc đầu tiên, vd "kênh Nhiêu Lộc"
  water_keys  text[] not null default '{}',     -- tên vùng nước đã bỏ dấu, bỏ chữ loại: "nhieu loc", "xuyen tam"
  title_fold  text not null default '',         -- tiêu đề bỏ dấu (tra theo tên)
  lat         double precision check (lat is null or lat between 6 and 24),
  lon         double precision check (lon is null or lon between 102 and 118),
  geo_via     text,                             -- toạ độ lấy từ đâu (điểm câu / khảo sát / Wikipedia / bảng tay)
  species     text[] not null default '{}',
  sources     jsonb not null default '[]',      -- các báo cùng đưa tin
  read_body   boolean not null default false,
  first_seen  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists pollution_news_date on public.pollution_news (date desc);
create index if not exists pollution_news_geo on public.pollution_news (lat, lon) where lat is not null;
create index if not exists pollution_news_keys on public.pollution_news using gin (water_keys);

-- Nhật ký mỗi lần job chạy (xem job có chạy đều không)
create table if not exists public.pollution_runs (
  id         bigint generated always as identity primary key,
  ran_at     timestamptz not null default now(),
  feeds_ok   int, feeds_fail int, items int, added int, total int,
  note       text
);

alter table public.pollution_news enable row level security;
alter table public.pollution_runs enable row level security;
drop policy if exists "doc tin o nhiem" on public.pollution_news;
create policy "doc tin o nhiem" on public.pollution_news for select to anon, authenticated using (true);
drop policy if exists "doc nhat ky job" on public.pollution_runs;
create policy "doc nhat ky job" on public.pollution_runs for select to anon, authenticated using (true);
revoke insert, update, delete on public.pollution_news, public.pollution_runs from anon, authenticated;
grant select on public.pollution_news, public.pollution_runs to anon, authenticated;

-- Tra cứu cho một vùng nước: tin có toạ độ trong p_km quanh điểm bấm, HOẶC trùng tên vùng nước (bỏ dấu, bỏ chữ kênh/rạch/sông…)
create or replace function public.pollution_for(p_lat double precision, p_lon double precision, p_key text default '',
                                                p_km double precision default 3, p_days int default 730)
returns table (id text, date date, title text, url text, source text, kinds text[], province text, place_text text,
               lat double precision, lon double precision, sources jsonb, dist_km double precision, match text)
language sql stable security invoker set search_path = public as $$
  with k as (select lower(trim(coalesce(p_key, ''))) as key)
  select n.id, n.date, n.title, n.url, n.source, n.kinds, n.province, n.place_text, n.lat, n.lon, n.sources,
         case when n.lat is null then null else
           6371 * 2 * asin(sqrt(power(sin(radians(n.lat - p_lat) / 2), 2)
             + cos(radians(p_lat)) * cos(radians(n.lat)) * power(sin(radians(n.lon - p_lon) / 2), 2))) end as dist_km,
         case when n.lat is not null and abs(n.lat - p_lat) < p_km / 100.0 and abs(n.lon - p_lon) < p_km / 100.0
                   and 6371 * 2 * asin(sqrt(power(sin(radians(n.lat - p_lat) / 2), 2)
                     + cos(radians(p_lat)) * cos(radians(n.lat)) * power(sin(radians(n.lon - p_lon) / 2), 2))) <= p_km
              then 'gần' else 'tên' end as match
  from public.pollution_news n, k
  where n.date >= current_date - p_days
    and ( (n.lat is not null and abs(n.lat - p_lat) < p_km / 100.0 and abs(n.lon - p_lon) < p_km / 100.0
           and 6371 * 2 * asin(sqrt(power(sin(radians(n.lat - p_lat) / 2), 2)
             + cos(radians(p_lat)) * cos(radians(n.lat)) * power(sin(radians(n.lon - p_lon) / 2), 2))) <= p_km)
       or (char_length(k.key) >= 4 and (k.key = any(n.water_keys) or position(k.key in n.title_fold) > 0)) )
  order by n.date desc
  limit 20
$$;
grant execute on function public.pollution_for(double precision, double precision, text, double precision, int) to anon, authenticated;
