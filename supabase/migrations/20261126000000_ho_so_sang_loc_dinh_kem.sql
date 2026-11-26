-- Hồ sơ sự cố (M5) – 26/11/2026: thêm trạng thái "Sàng lọc" (sang_loc), "Lưu trữ" (luu_tru) và bảng tài liệu đính kèm case_items.
-- Tài liệu đính kèm KHÔNG lưu nội dung tệp: chỉ tên, liên kết, SHA-256, kích thước, loại – đủ để chứng minh tài liệu không bị sửa.
-- Chạy được nhiều lần (idempotent). Áp: Supabase → SQL Editor → dán toàn bộ → Run.

-- 1) ràng buộc trạng thái hồ sơ (tên ràng buộc tự sinh của Postgres: cases_state_check)
alter table public.cases drop constraint if exists cases_state_check;
alter table public.cases add constraint cases_state_check
  check (state in ('moi','sang_loc','dinh_vi','can_xac_minh','theo_doi','dong','luu_tru'));

-- 2) tài liệu đính kèm
create table if not exists public.case_items(
  id bigint generated always as identity primary key,
  case_id text not null references public.cases(id) on delete cascade,
  kind text not null check (kind in ('url','file','note')),
  title text, url text, note text,
  sha256 text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  bytes bigint, mime text, added_by text, at timestamptz not null default now());
create index if not exists case_items_case on public.case_items(case_id, at);

-- chỉ máy chủ (service role) đọc / ghi – như các bảng lớp bằng chứng khác
alter table public.case_items enable row level security;
revoke all on public.case_items from anon, authenticated;
