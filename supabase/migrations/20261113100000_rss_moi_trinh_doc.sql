-- RSS tin ô nhiễm: trả XML cho mọi trình đọc RSS (kể cả khi chúng gửi Accept: */*), không chỉ khi gửi application/rss+xml.
-- PostgREST: hàm trả kiểu domain "*/*" (bytea) = phản hồi thô, tự đặt Content-Type.
-- Áp dụng: dán vào SQL Editor → Run. Chạy lại nhiều lần vẫn an toàn.
do $$ begin
  if not exists (select 1 from pg_type where typname = '*/*') then
    create domain "*/*" as bytea;
  end if;
end $$;

drop function if exists public.pollution_rss();
create function public.pollution_rss() returns "*/*"
language plpgsql stable security invoker set search_path = public as $$
declare x text;
begin
  perform set_config('response.headers', '[{"Content-Type": "application/rss+xml; charset=utf-8"}, {"Cache-Control": "public, max-age=900"}]', true);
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
    '</channel></rss>' into x;
  return convert_to(x, 'UTF8');
end $$;
grant execute on function public.pollution_rss() to anon, authenticated;
