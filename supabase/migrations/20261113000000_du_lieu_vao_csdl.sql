-- Con Nước – đưa TOÀN BỘ dữ liệu ra khỏi GitHub vào CSDL (GitHub chỉ còn code).
-- Các job GitHub Actions đọc trạng thái cũ từ đây (tools/db_sync.js pull), chạy, rồi ghi lại (push) – không commit JSON nữa.
-- App đọc thẳng từ đây (khoá publishable, chỉ đọc).
-- Áp dụng: dán vào SQL Editor → Run (hoặc supabase db push). Chạy lại nhiều lần vẫn an toàn.

-- 1) Ảnh chụp dữ liệu dùng nguyên khối: thủy triều KTTV, độ mặn, loài ≤ 6 tháng, ô ghi nhận cá, lưu vực
create table if not exists public.app_data (
  key        text primary key check (key ~ '^[a-z0-9_]{2,40}$'),   -- kttv, salinity, fresh, occ_vn, basins
  data       jsonb not null,
  source     text,
  updated_at timestamptz not null default now()
);

-- 2) Tin thả cá tái tạo (cùng job RSS với tin ô nhiễm)
create table if not exists public.stocking_news (
  id          text primary key,
  date        date not null,
  title       text not null,
  url         text not null,
  source      text,
  province    text,
  place_text  text,
  lat         double precision check (lat is null or lat between 6 and 24),
  lon         double precision check (lon is null or lon between 102 and 118),
  species     text[] not null default '{}',
  raw         jsonb not null,                 -- bản ghi đầy đủ (job đọc lại để gộp tin trùng)
  updated_at  timestamptz not null default now()
);
create index if not exists stocking_news_date on public.stocking_news (date desc);

-- bản ghi đầy đủ cho tin ô nhiễm (job đọc lại: nơi, loài, số lượng, nhiều báo cùng đưa tin…)
alter table public.pollution_news add column if not exists raw jsonb;

-- 3) Trạng thái nội bộ của job (cache toạ độ, tin đã gộp, bảng địa danh tay) – app không đọc
create table if not exists public.job_state (
  key        text primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_data      enable row level security;
alter table public.stocking_news enable row level security;
alter table public.job_state     enable row level security;
drop policy if exists "doc du lieu app" on public.app_data;
create policy "doc du lieu app" on public.app_data for select to anon, authenticated using (true);
drop policy if exists "doc tin tha ca" on public.stocking_news;
create policy "doc tin tha ca" on public.stocking_news for select to anon, authenticated using (true);
-- job_state: không có policy → anon/authenticated không đọc, không ghi (chỉ khoá service role của job)
revoke all on public.job_state from anon, authenticated;
revoke insert, update, delete on public.app_data, public.stocking_news from anon, authenticated;
grant select on public.app_data, public.stocking_news to anon, authenticated;

-- 4) RSS tin ô nhiễm sinh trực tiếp từ CSDL (thay data/onhiem.xml):
--    <CN_SUPABASE_URL>/rest/v1/rpc/pollution_rss?apikey=<khoá publishable>
do $$ begin
  if not exists (select 1 from pg_type where typname = 'application/rss+xml') then
    create domain "application/rss+xml" as text;
  end if;
end $$;
create or replace function public.xmlescape_text(t text) returns text language sql immutable parallel safe as $$
  select replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;')
$$;
create or replace function public.pollution_rss() returns "application/rss+xml"
language sql stable security invoker set search_path = public as $$
  select '<?xml version="1.0" encoding="UTF-8"?>' || chr(10) ||
    '<rss version="2.0"><channel><title>Con Nước – tin ô nhiễm nguồn nước</title><link>https://thinhlebaodn.github.io/Fishing/</link>' ||
    '<description>Tin cá chết, xả thải, nước đen, tảo nở hoa ở kênh, rạch, sông, hồ Việt Nam – tổng hợp tự động từ báo chí (tiêu đề + link bài gốc).</description><language>vi</language>' ||
    '<lastBuildDate>' || to_char(now() at time zone 'UTC', 'Dy, DD Mon YYYY HH24:MI:SS "GMT"') || '</lastBuildDate>' ||
    coalesce((select string_agg(
      '<item><title>' || xmlescape_text(n.title) || '</title><link>' || xmlescape_text(n.url) || '</link>' ||
      '<guid isPermaLink="false">' || xmlescape_text(n.id) || '</guid>' ||
      '<pubDate>' || to_char(n.date, 'Dy, DD Mon YYYY') || ' 00:00:00 +0700</pubDate>' ||
      '<category>' || xmlescape_text(array_to_string(n.kinds, ', ')) || '</category>' ||
      '<source url="' || xmlescape_text(n.url) || '">' || xmlescape_text(coalesce(n.source, '')) || '</source>' ||
      '<description>' || xmlescape_text(concat_ws(' · ', nullif(array_to_string(n.kinds, ', '), ''), n.place_text, n.province)) || '</description></item>',
      chr(10) order by n.date desc)
     from (select * from public.pollution_news order by date desc limit 100) n), '') ||
    '</channel></rss>'
$$;
grant execute on function public.pollution_rss() to anon, authenticated;
grant execute on function public.xmlescape_text(text) to anon, authenticated;
