-- Supabase SQL Editor에서 실행하세요. (여러 번 실행해도 안전합니다.)
-- 출석부(관리자가 확인한 실제 출석) · 회비 납부 · 입금 계좌 설정 기능용.
-- 기존 표(schedules, attendance, members, attendance_changes)의 데이터는 지우거나 바꾸지 않는다.
-- schedules 에는 "구분" 칸(kind)만 새로 붙인다. 기존 일정은 모두 '연습'으로 시작하며,
-- 공식 일정은 일정 수정 화면에서 구분을 바꿔 주면 된다.

create extension if not exists pgcrypto;

-- 1) 일정 구분: '연습' 또는 '공식'
alter table schedules add column if not exists kind text not null default '연습';

-- 2) 출석부: 관리자가 실제로 참석을 확인한 사람 (행이 있으면 출석)
create table if not exists attendance_checks (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references schedules(id) on delete cascade,
  member_name text not null,
  checked_by text not null,
  created_at timestamptz not null default now(),
  unique (schedule_id, member_name)
);

-- 3) 회비 납부: 단원이 직접 체크 (month 1~12 = 월 회비, 13 = 공연참가비)
create table if not exists dues_payments (
  id uuid primary key default gen_random_uuid(),
  member_name text not null,
  year int not null,
  month int not null check (month between 1 and 13),
  created_at timestamptz not null default now(),
  unique (member_name, year, month)
);

-- 4) 입금 계좌·금액 설정 (관리자가 수정) - key 하나에 JSON 하나
create table if not exists club_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

insert into club_settings (key, value) values (
  'dues',
  '{
    "duesBank": "농협", "duesAccount": "301-3777-4777-11", "monthlyFee": 20000,
    "concertBank": "농협", "concertAccount": "302-1761-7786-51", "concertFee": 50000,
    "supportBank": "농협", "supportAccount": "301-0255-9375-51"
  }'::jsonb
) on conflict (key) do nothing;

-- 이 앱은 로그인 없이 이름+파트만으로 동작하므로, 기존 표들과 같이 RLS는 "누구나 읽기/쓰기"로 열어둔다.
alter table attendance_checks enable row level security;
alter table dues_payments enable row level security;
alter table club_settings enable row level security;

drop policy if exists "public all attendance_checks" on attendance_checks;
drop policy if exists "public all dues_payments" on dues_payments;
drop policy if exists "public all club_settings" on club_settings;
create policy "public all attendance_checks" on attendance_checks for all using (true) with check (true);
create policy "public all dues_payments" on dues_payments for all using (true) with check (true);
create policy "public all club_settings" on club_settings for all using (true) with check (true);

-- 실시간 구독용 (이미 추가되어 있으면 건너뜀)
do $$
declare t text;
begin
  foreach t in array array['attendance_checks', 'dues_payments', 'club_settings'] loop
    if not exists (
      select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table %I', t);
    end if;
  end loop;
end $$;
