-- App "Hồ Sơ Con Nước" (26/11/2026): trạm & tình trạng trạm, luật cảnh báo, giả thuyết + việc trong hồ sơ.
-- Áp 1 lần: Supabase → SQL Editor → dán toàn bộ → Run. Chạy lại không sao (if not exists).
-- Chưa áp thì app vẫn chạy: các phần Trạm / Cảnh báo / Giả thuyết – Việc báo "CSDL chưa áp migration 20261126120000".

-- 1) trạm đo / cảm biến của người dùng (owner = chủ khoá API hoặc "dev:<mã thiết bị băm>")
create table if not exists public.stations(
  id bigint generated always as identity primary key, owner text not null, name text not null,
  kind text not null default 'cam_bien' check (kind in ('cam_bien','tram_tay','lab','khac')),
  lat double precision not null, lon double precision not null, geom extensions.geography(Point,4326),
  params text[] not null default '{}', interval_min integer not null default 60 check (interval_min between 1 and 10080),
  calibration_due date, last_seen timestamptz, battery real, signal real, notes text,
  active boolean not null default true, created_at timestamptz default now());
create index if not exists stations_owner on public.stations(owner);
drop trigger if exists stations_geom on public.stations;
create trigger stations_geom before insert or update of lat,lon on public.stations for each row execute function public.intel_set_geom();

-- 2) số đo gắn trạm
alter table public.measurements add column if not exists station_id bigint references public.stations(id) on delete set null;
create index if not exists measurements_station on public.measurements(station_id,at desc);

-- 3) luật cảnh báo + lần kích hoạt
create table if not exists public.alert_rules(
  id bigint generated always as identity primary key, owner text not null, name text not null,
  kind text not null check (kind in ('nguong','thieu_du_lieu','su_kien','man')),
  watch_id bigint references public.watches(id) on delete cascade, station_id bigint references public.stations(id) on delete cascade,
  param text, op text check (op is null or op in ('gt','lt')), value double precision,
  window_min integer not null default 0, min_count integer not null default 2, radius_km real not null default 10,
  channel text not null default 'app' check (channel in ('app','ntfy','webhook')), target text check (target is null or target like 'https://%'),
  active boolean not null default true, last_state boolean not null default false, last_fired timestamptz, last_eval timestamptz,
  created_at timestamptz default now());
create index if not exists alert_rules_owner on public.alert_rules(owner);
create table if not exists public.alerts(
  id bigint generated always as identity primary key, rule_id bigint references public.alert_rules(id) on delete cascade, owner text not null,
  at timestamptz not null default now(), level smallint not null default 1, title text not null, detail jsonb, read boolean not null default false);
create index if not exists alerts_owner on public.alerts(owner,at desc);

-- 4) hồ sơ: giả thuyết cạnh tranh + trạng thái việc (do người dùng sửa; phần tự sinh nằm trong dossier)
alter table public.cases add column if not exists extra jsonb not null default '{}'::jsonb;

-- 5) RLS: chỉ service role (máy chủ) – giống các bảng lớp bằng chứng
alter table public.stations enable row level security;
alter table public.alert_rules enable row level security;
alter table public.alerts enable row level security;
