-- ================= M1 – KHO BẰNG CHỨNG (Evidence & Context Layer) =================
-- Chỉ THÊM bảng mới, không đổi bảng đang chạy (app_data, pollution_news… giữ nguyên cho app hiện tại).
-- Nguyên tắc: không ghi đè (lịch sử bằng bản ghi mới có valid_from) · mọi bản ghi có nguồn (dataset_id) · trạng thái
-- observed / inferred / verified / disputed / unknown · RLS bật, chỉ service role (máy chủ) ghi; công khai chỉ đọc datasets, standards.
create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- ---------- M0: giấy phép, khoá API, nhật ký ----------
create table if not exists public.datasets(
  id text primary key, name text not null, owner text, license text, url text, attribution text,
  commercial text check (commercial in ('yes','no','check')), redistribute text, notes text, updated_at timestamptz default now());
create table if not exists public.api_keys(
  id bigint generated always as identity primary key, key_hash text unique not null, owner text not null,
  scopes text[] not null default '{read}', day_limit int not null default 5000, active boolean not null default true,
  created_at timestamptz default now(), note text);
create table if not exists public.audit_log(
  id bigint generated always as identity primary key, at timestamptz not null default now(), actor text not null,
  action text not null, entity text, entity_id text, detail jsonb);
create index if not exists audit_log_entity on public.audit_log(entity,entity_id);

-- ---------- tài liệu nguồn (tin báo…): chỉ tiêu đề + đoạn trích ngắn + liên kết, KHÔNG toàn văn ----------
create table if not exists public.documents(
  id text primary key, dataset_id text references public.datasets(id), url text not null, publisher text, title text,
  excerpt text check (excerpt is null or char_length(excerpt)<=500), published_at date, collected_at timestamptz default now(), sha256 text);

-- ---------- sự kiện ----------
create table if not exists public.events(
  id text primary key, kinds text[] not null default '{}', title text not null, occurred_on date, province text, place_text text,
  status text not null default 'observed' check (status in ('observed','inferred','verified','disputed','unknown')),
  lat double precision, lon double precision, geom extensions.geography(Point,4326), loc_status text default 'none'
    check (loc_status in ('none','auto','review','approved','rejected')), loc_confidence real, created_at timestamptz default now(), updated_at timestamptz default now());
create table if not exists public.event_documents(event_id text references public.events(id) on delete cascade, document_id text references public.documents(id) on delete cascade,
  primary key(event_id,document_id));
-- vị trí ỨNG VIÊN cho sự kiện (M2): mỗi ứng viên có điểm tin cậy + lý do, người duyệt chọn
create table if not exists public.event_locations(
  id bigint generated always as identity primary key, event_id text references public.events(id) on delete cascade,
  lat double precision not null, lon double precision not null, geom extensions.geography(Point,4326), label text, water_type text,
  score real not null, why text[], source text, status text not null default 'candidate' check (status in ('candidate','auto','approved','rejected')),
  reviewer text, reviewed_at timestamptz, created_at timestamptz default now());
create index if not exists event_locations_ev on public.event_locations(event_id);

-- ---------- thực thể địa danh, công trình, đối tượng chịu ảnh hưởng, nguồn thải ----------
create table if not exists public.entities(
  id bigint generated always as identity primary key, kind text not null, name text not null, name_fold text not null, province text,
  osm_id text, lat double precision, lon double precision, geom extensions.geography(Geometry,4326), dataset_id text references public.datasets(id));
create index if not exists entities_trgm on public.entities using gin(name_fold extensions.gin_trgm_ops);
create table if not exists public.structures(
  id bigint generated always as identity primary key, kind text not null check (kind in ('dam','weir','sluice_gate','lock_gate','pumping_station','hydropower')),
  name text, osm_id text unique, lat double precision not null, lon double precision not null, geom extensions.geography(Point,4326), dataset_id text references public.datasets(id));
create table if not exists public.receptors(
  id bigint generated always as identity primary key, kind text not null check (kind in ('water_intake','aquaculture','bathing','fishing_spot','farm','other')),
  name text, owner text, osm_id text unique, lat double precision not null, lon double precision not null, geom extensions.geography(Point,4326),
  dataset_id text references public.datasets(id), created_at timestamptz default now());
create table if not exists public.sources(
  id bigint generated always as identity primary key, kind text not null, name text, osm_id text unique, ha real, load_w real,
  lat double precision not null, lon double precision not null, geom extensions.geography(Point,4326), dataset_id text references public.datasets(id));

-- ---------- quan sát (Ống kính có đồng ý, người báo) và số đo ----------
create table if not exists public.observations(
  id bigint generated always as identity primary key, at timestamptz not null default now(), lat double precision not null, lon double precision not null,
  geom extensions.geography(Point,4326), level smallint check (level between 0 and 4), signs text[], water_color text, trash_pct real, smell text,
  source text not null default 'lens', consent boolean not null check (consent), dataset_id text references public.datasets(id) default 'user-obs');
create table if not exists public.standards(
  code text not null, param text not null, unit text not null, water text not null default 'song' check (water in ('song','ho','all')),
  class text not null check (class in ('A','B','C','D','LIMIT')), op text not null check (op in ('le','ge','range','gt','lt')),
  v1 double precision, v2 double precision, note text, ref text not null default 'QCVN 08:2023/BTNMT', effective date default '2023-06-15',
  primary key(code,water,class));
create table if not exists public.measurements(
  id bigint generated always as identity primary key, param text not null, value double precision not null, unit text not null,
  at timestamptz not null, lat double precision not null, lon double precision not null, geom extensions.geography(Point,4326), water text default 'song',
  method text, lab text, sample_id text, submitted_by text, dataset_id text references public.datasets(id),
  status text not null default 'pending' check (status in ('pending','approved','rejected','published')),
  reviewer text, review_note text, reviewed_at timestamptz, created_at timestamptz default now(), unique(sample_id,param));

-- ---------- đánh giá có phiên bản (KHÔNG ghi đè: chỉ thêm bản ghi khi thay đổi) ----------
create table if not exists public.assessments(
  id bigint generated always as identity primary key, subject_type text not null check (subject_type in ('segment','point','event','national')),
  subject_key text not null, level smallint, label text, state text not null check (state in ('observed','inferred','verified','disputed','unknown')),
  dims jsonb, inputs jsonb, model_version text not null, lat double precision, lon double precision, valid_from timestamptz not null default now(), hash text);
create index if not exists assessments_subject on public.assessments(subject_type,subject_key,valid_from desc);

-- ---------- hồ sơ sự cố (M5) và theo dõi theo điểm (M7) ----------
create table if not exists public.cases(
  id text primary key, event_id text references public.events(id), title text not null,
  state text not null default 'moi' check (state in ('moi','dinh_vi','can_xac_minh','theo_doi','dong')), owner text,
  dossier jsonb, created_at timestamptz default now(), updated_at timestamptz default now());
create table if not exists public.case_activity(
  id bigint generated always as identity primary key, case_id text references public.cases(id) on delete cascade, at timestamptz not null default now(),
  actor text not null, action text not null, from_state text, to_state text, note text);
create table if not exists public.watches(
  id bigint generated always as identity primary key, owner text not null, label text not null, kind text default 'other',
  lat double precision not null, lon double precision not null, radius_km real not null default 10, email text, last_digest timestamptz,
  active boolean not null default true, created_at timestamptz default now());

-- ---------- toạ độ → geography tự động ----------
create or replace function public.intel_set_geom() returns trigger language plpgsql as $$
begin if new.lat is not null and new.lon is not null then new.geom := extensions.st_setsrid(extensions.st_makepoint(new.lon,new.lat),4326)::extensions.geography; end if; return new; end $$;
do $$ declare t text; begin
  foreach t in array array['events','event_locations','structures','receptors','sources','observations','measurements'] loop
    execute format('drop trigger if exists %I_geom on public.%I',t,t);
    execute format('create trigger %I_geom before insert or update of lat,lon on public.%I for each row execute function public.intel_set_geom()',t,t);
    execute format('create index if not exists %I_gix on public.%I using gist(geom)',t,t);
  end loop; end $$;

-- truy vấn theo bán kính (máy chủ gọi qua /rest/v1/rpc)
create or replace function public.intel_events_near(p_lat double precision,p_lon double precision,p_km double precision,p_since date default null)
returns setof public.events language sql stable as $$
  select * from public.events where geom is not null
   and extensions.st_dwithin(geom, extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography, p_km*1000)
   and (p_since is null or occurred_on>=p_since) order by occurred_on desc limit 200 $$;
create or replace function public.intel_measurements_near(p_lat double precision,p_lon double precision,p_km double precision)
returns setof public.measurements language sql stable as $$
  select * from public.measurements where status in ('approved','published')
   and extensions.st_dwithin(geom, extensions.st_setsrid(extensions.st_makepoint(p_lon,p_lat),4326)::extensions.geography, p_km*1000)
   order by at desc limit 500 $$;

-- ---------- RLS: chỉ service role ghi/đọc; công khai đọc datasets, standards ----------
do $$ declare t text; begin
  foreach t in array array['datasets','api_keys','audit_log','documents','events','event_documents','event_locations','entities','structures','receptors','sources',
    'observations','standards','measurements','assessments','cases','case_activity','watches'] loop
    execute format('alter table public.%I enable row level security',t);
  end loop; end $$;
drop policy if exists datasets_read on public.datasets;
create policy datasets_read on public.datasets for select using (true);
drop policy if exists standards_read on public.standards;
create policy standards_read on public.standards for select using (true);
revoke execute on function public.intel_events_near(double precision,double precision,double precision,date) from anon, authenticated;
revoke execute on function public.intel_measurements_near(double precision,double precision,double precision) from anon, authenticated;

-- ---------- QCVN 08:2023/BTNMT – trích nguyên văn Bảng 1, 2 (sông, suối, kênh, mương, khe, rạch), 3 (hồ, ao, đầm) ----------
-- op: le ≤ v1 · ge ≥ v1 · range v1–v2 · LIMIT = giá trị giới hạn sức khoẻ (Bảng 1, vượt là không đạt)
insert into public.standards(code,param,unit,water,class,op,v1,v2,note) values
 ('ph','pH','-','song','A','range',6.5,8.5,null),('ph','pH','-','song','B','range',6.0,8.5,null),('ph','pH','-','song','C','range',6.0,8.5,null),
 ('bod5','BOD5','mg/L','song','A','le',4,null,null),('bod5','BOD5','mg/L','song','B','le',6,null,null),('bod5','BOD5','mg/L','song','C','le',10,null,null),
 ('cod','COD','mg/L','song','A','le',10,null,null),('cod','COD','mg/L','song','B','le',15,null,null),('cod','COD','mg/L','song','C','le',20,null,null),
 ('toc','TOC','mg/L','song','A','le',4,null,null),('toc','TOC','mg/L','song','B','le',6,null,null),('toc','TOC','mg/L','song','C','le',8,null,null),
 ('tss','TSS','mg/L','song','A','le',25,null,null),('tss','TSS','mg/L','song','B','le',100,null,null),('tss','TSS','mg/L','song','C','gt',100,null,'>100 và không có rác nổi; có rác nổi → D'),
 ('do','DO','mg/L','song','A','ge',6.0,null,null),('do','DO','mg/L','song','B','ge',5.0,null,null),('do','DO','mg/L','song','C','ge',4.0,null,null),
 ('tp','Tổng Phosphor','mg/L','song','A','le',0.1,null,null),('tp','Tổng Phosphor','mg/L','song','B','le',0.3,null,null),('tp','Tổng Phosphor','mg/L','song','C','le',0.5,null,null),
 ('tn','Tổng Nitơ','mg/L','song','A','le',0.6,null,null),('tn','Tổng Nitơ','mg/L','song','B','le',1.5,null,null),('tn','Tổng Nitơ','mg/L','song','C','le',2.0,null,null),
 ('coliform','Tổng Coliform','CFU/100mL','song','A','le',1000,null,null),('coliform','Tổng Coliform','CFU/100mL','song','B','le',5000,null,null),('coliform','Tổng Coliform','CFU/100mL','song','C','le',7500,null,null),
 ('coliform_th','Coliform chịu nhiệt','CFU/100mL','song','A','le',200,null,null),('coliform_th','Coliform chịu nhiệt','CFU/100mL','song','B','le',1000,null,null),('coliform_th','Coliform chịu nhiệt','CFU/100mL','song','C','le',1500,null,null),
 ('ph','pH','-','ho','A','range',6.5,8.5,null),('ph','pH','-','ho','B','range',6.0,8.5,null),('ph','pH','-','ho','C','range',6.0,8.5,null),
 ('bod5','BOD5','mg/L','ho','A','le',4,null,null),('bod5','BOD5','mg/L','ho','B','le',6,null,null),('bod5','BOD5','mg/L','ho','C','le',10,null,null),
 ('cod','COD','mg/L','ho','A','le',10,null,null),('cod','COD','mg/L','ho','B','le',15,null,null),('cod','COD','mg/L','ho','C','le',20,null,null),
 ('toc','TOC','mg/L','ho','A','le',4,null,null),('toc','TOC','mg/L','ho','B','le',6,null,null),('toc','TOC','mg/L','ho','C','le',8,null,null),
 ('tss','TSS','mg/L','ho','A','le',5,null,null),('tss','TSS','mg/L','ho','B','le',15,null,null),('tss','TSS','mg/L','ho','C','gt',15,null,'>15 và không có rác nổi; có rác nổi → D'),
 ('do','DO','mg/L','ho','A','ge',6.0,null,null),('do','DO','mg/L','ho','B','ge',5.0,null,null),('do','DO','mg/L','ho','C','ge',4.0,null,null),
 ('tp','Tổng Phosphor','mg/L','ho','A','le',0.1,null,null),('tp','Tổng Phosphor','mg/L','ho','B','le',0.3,null,null),('tp','Tổng Phosphor','mg/L','ho','C','le',0.5,null,null),
 ('tn','Tổng Nitơ','mg/L','ho','A','le',0.6,null,null),('tn','Tổng Nitơ','mg/L','ho','B','le',1.5,null,null),('tn','Tổng Nitơ','mg/L','ho','C','le',2.0,null,null),
 ('chla','Chlorophyll a','mg/m3','ho','A','le',14,null,'áp dụng sau 03 năm kể từ ban hành'),('chla','Chlorophyll a','mg/m3','ho','B','le',35,null,null),('chla','Chlorophyll a','mg/m3','ho','C','le',70,null,null),
 ('coliform','Tổng Coliform','CFU/100mL','ho','A','le',1000,null,null),('coliform','Tổng Coliform','CFU/100mL','ho','B','le',5000,null,null),('coliform','Tổng Coliform','CFU/100mL','ho','C','le',7500,null,null),
 ('coliform_th','Coliform chịu nhiệt','CFU/100mL','ho','A','le',200,null,null),('coliform_th','Coliform chịu nhiệt','CFU/100mL','ho','B','le',1000,null,null),('coliform_th','Coliform chịu nhiệt','CFU/100mL','ho','C','le',1500,null,null),
 ('no2','Nitrit (NO2- theo N)','mg/L','all','LIMIT','le',0.05,null,'Bảng 1'),('nh4','Amoni (NH4+ theo N)','mg/L','all','LIMIT','le',0.3,null,'Bảng 1'),
 ('cl','Chloride','mg/L','all','LIMIT','le',250,null,'Bảng 1'),('f','Fluoride','mg/L','all','LIMIT','le',1,null,'Bảng 1'),('cn','Cyanide','mg/L','all','LIMIT','le',0.01,null,'Bảng 1'),
 ('as','Arsenic (As)','mg/L','all','LIMIT','le',0.01,null,'Bảng 1'),('cd','Cadmi (Cd)','mg/L','all','LIMIT','le',0.005,null,'Bảng 1'),('pb','Chì (Pb)','mg/L','all','LIMIT','le',0.02,null,'Bảng 1'),
 ('cr6','Chromi (6+)','mg/L','all','LIMIT','le',0.01,null,'Bảng 1'),('cr','Tổng Chromi','mg/L','all','LIMIT','le',0.05,null,'Bảng 1'),('cu','Đồng (Cu)','mg/L','all','LIMIT','le',0.1,null,'Bảng 1'),
 ('zn','Kẽm (Zn)','mg/L','all','LIMIT','le',0.5,null,'Bảng 1'),('ni','Nickel (Ni)','mg/L','all','LIMIT','le',0.1,null,'Bảng 1'),('mn','Mangan (Mn)','mg/L','all','LIMIT','le',0.1,null,'Bảng 1'),
 ('hg','Thuỷ ngân (Hg)','mg/L','all','LIMIT','le',0.001,null,'Bảng 1'),('fe','Sắt (Fe)','mg/L','all','LIMIT','le',0.5,null,'Bảng 1'),('oil','Tổng dầu, mỡ','mg/L','all','LIMIT','le',5.0,null,'Bảng 1'),
 ('phenol','Tổng Phenol','mg/L','all','LIMIT','le',0.005,null,'Bảng 1'),('ecoli','E.coli','CFU/100mL','all','LIMIT','le',20,null,'Bảng 1')
on conflict (code,water,class) do update set param=excluded.param,unit=excluded.unit,op=excluded.op,v1=excluded.v1,v2=excluded.v2,note=excluded.note;

-- cố định search_path cho hàm (cảnh báo bảo mật Supabase: function_search_path_mutable) – mọi tên đã ghi đủ schema
alter function public.intel_set_geom() set search_path = '';
alter function public.intel_events_near(double precision,double precision,double precision,date) set search_path = '';
alter function public.intel_measurements_near(double precision,double precision,double precision) set search_path = '';

-- danh bạ tên sông kênh (tools/intel_load.js) làm lại toàn bộ mỗi lượt OSM mới
create or replace function public.intel_entities_reset() returns void language sql security invoker set search_path = '' as $$ delete from public.entities where dataset_id='osm' $$;
revoke execute on function public.intel_entities_reset() from anon, authenticated;

-- M7: đường dẫn nhận bản tin (ntfy.sh/<chủ đề riêng>, webhook…) – chỉ https
alter table public.watches add column if not exists notify_url text check (notify_url is null or notify_url like 'https://%');
