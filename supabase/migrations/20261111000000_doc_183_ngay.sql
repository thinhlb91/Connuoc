-- Cho phép đọc pha bắt cộng đồng trong 183 ngày (≈ 6 tháng) để làm bằng chứng "loài có ở đây" còn mới.
-- Bản đồ cộng đồng trong app vẫn chỉ hiện 30 ngày; vị trí vẫn là tâm ô lưới đã làm mờ.
-- Áp dụng: supabase db push   (hoặc dán vào SQL Editor → Run)
drop policy if exists "xem 60 ngay" on public.shared_catches;
drop policy if exists "xem 183 ngay" on public.shared_catches;
create policy "xem 183 ngay" on public.shared_catches for select to anon, authenticated
  using (caught_at > now() - interval '183 days' and reports < 3);
