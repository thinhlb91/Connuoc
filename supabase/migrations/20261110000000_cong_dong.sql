-- Con Nước – cơ sở dữ liệu chia sẻ pha bắt cộng đồng (Supabase)
-- Áp dụng bằng Supabase CLI: supabase db push   (hoặc dán vào SQL Editor → Run). Chạy lại nhiều lần vẫn an toàn.
--
-- Nguyên tắc:
--  • Người dùng ẩn danh (Supabase Anonymous sign-in), không cần email hay mật khẩu.
--  • Chỉ lưu: loài, số lượng, kích thước, phương thức, mồi, giờ câu (làm tròn giờ), con nước,
--    và vị trí ĐÃ LÀM MỜ theo ô lưới 1/3/5 km (app làm mờ trước khi gửi).
--    Không lưu ảnh, ghi chú, tên hay toạ độ chính xác.
--  • Ai cũng xem được pha bắt 60 ngày gần nhất; chỉ người đăng xoá được bài của mình.
--  • Không ai đọc được user_id của người khác (chống lần theo một người qua nhiều bài).
--  • Tối đa 20 lần chia sẻ mỗi 24 giờ cho mỗi người; 3 báo cáo sai/spam thì bài bị ẩn.

create table if not exists public.shared_catches (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  caught_at  timestamptz not null,
  fish       text not null check (fish ~ '^[a-z0-9_]{2,24}$'),
  method     text check (method is null or method ~ '^[a-z0-9_]{1,24}$'),
  bait       text check (bait is null or char_length(bait) <= 60),
  cnt        smallint not null default 1 check (cnt between 1 and 200),
  len_cm     real check (len_cm is null or len_cm between 1 and 400),
  wt_kg      real check (wt_kg is null or wt_kg between 0.01 and 500),
  lat        double precision not null check (lat between 6 and 24),
  lon        double precision not null check (lon between 102 and 118),
  blur_km    smallint not null check (blur_km in (1, 3, 5)),
  con_nuoc   text check (con_nuoc is null or char_length(con_nuoc) <= 30),
  tide       text check (tide is null or char_length(tide) <= 30),
  reports    smallint not null default 0
);
create index if not exists shared_catches_geo_time on public.shared_catches (caught_at desc, lat, lon);
create index if not exists shared_catches_user_time on public.shared_catches (user_id, created_at desc);

create table if not exists public.catch_reports (
  catch_id   uuid not null references public.shared_catches(id) on delete cascade,
  user_id    uuid not null,
  created_at timestamptz not null default now(),
  primary key (catch_id, user_id)
);

-- Ép user_id/created_at/reports theo máy chủ và giới hạn 20 bài / 24 giờ
create or replace function public.shared_catches_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Cần đăng nhập ẩn danh'; end if;
  new.user_id := auth.uid();
  new.created_at := now();
  new.reports := 0;
  new.caught_at := date_trunc('hour', new.caught_at);
  if (select count(*) from public.shared_catches
      where user_id = new.user_id and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'Quá 20 lần chia sẻ trong 24 giờ' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists shared_catches_before_insert on public.shared_catches;
create trigger shared_catches_before_insert before insert on public.shared_catches
  for each row execute function public.shared_catches_before_insert();

-- Quyền: chỉ cột công khai được đọc; không có quyền sửa (muốn sửa thì xoá rồi đăng lại)
alter table public.shared_catches enable row level security;
alter table public.catch_reports enable row level security;
revoke all on public.shared_catches from anon, authenticated;
revoke all on public.catch_reports from anon, authenticated;
grant select (id, created_at, caught_at, fish, method, bait, cnt, len_cm, wt_kg, lat, lon, blur_km, con_nuoc, tide)
  on public.shared_catches to anon, authenticated;
grant insert (caught_at, fish, method, bait, cnt, len_cm, wt_kg, lat, lon, blur_km, con_nuoc, tide)
  on public.shared_catches to authenticated;
grant delete on public.shared_catches to authenticated;

drop policy if exists "xem 60 ngay" on public.shared_catches;
create policy "xem 60 ngay" on public.shared_catches for select to anon, authenticated
  using (caught_at > now() - interval '60 days' and reports < 3);
drop policy if exists "dang cua minh" on public.shared_catches;
create policy "dang cua minh" on public.shared_catches for insert to authenticated
  with check (caught_at between now() - interval '30 days' and now() + interval '1 day');
drop policy if exists "xoa cua minh" on public.shared_catches;
create policy "xoa cua minh" on public.shared_catches for delete to authenticated
  using (user_id = auth.uid());

-- Báo cáo sai/spam: mỗi người 1 lần mỗi bài, không tự báo cáo bài mình
create or replace function public.report_catch(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Cần đăng nhập ẩn danh'; end if;
  if exists (select 1 from public.shared_catches where id = p_id and user_id = auth.uid()) then return; end if;
  insert into public.catch_reports (catch_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
  update public.shared_catches set reports = (select count(*) from public.catch_reports where catch_id = p_id)
    where id = p_id;
end $$;
revoke all on function public.report_catch(uuid) from public, anon;
grant execute on function public.report_catch(uuid) to authenticated;
