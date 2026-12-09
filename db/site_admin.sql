-- =====================================================================
-- 만석중앙교회 홈페이지 관리자(어드민) 추가분
--   - site_settings : 홈페이지에 보이는 자주 바뀌는 내용 (예배 시간, 연락처, 메인 문구, 인사말 …)
--   - site-media    : 관리자가 올리는 홈페이지 사진 (공개 버킷)
-- schema.sql 을 실행한 뒤 이 파일을 Supabase SQL Editor 에서 실행합니다. 여러 번 실행해도 안전합니다.
-- =====================================================================

create table if not exists public.site_settings (
  key         text primary key check (key ~ '^[a-z_]{1,40}$'),
  value       jsonb not null default '{}'::jsonb check (pg_column_size(value) < 200000),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id) on delete set null default auth.uid()
);

create or replace function public.touch_site_settings() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists touch_site_settings on public.site_settings;
create trigger touch_site_settings before insert or update on public.site_settings
  for each row execute function public.touch_site_settings();

alter table public.site_settings enable row level security;

-- 누구나 읽기 (홈페이지 방문자), 교역자·관리자만 쓰기
drop policy if exists site_settings_select on public.site_settings;
create policy site_settings_select on public.site_settings for select using (true);
drop policy if exists site_settings_write on public.site_settings;
create policy site_settings_write on public.site_settings for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert (key, value), update (key, value), delete on public.site_settings to authenticated;

-- 홈페이지 사진 저장소 (공개 · 사진만 · 10MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-media', 'site-media', true, 10485760, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "site media upload" on storage.objects;
create policy "site media upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'site-media' and public.is_staff());

drop policy if exists "site media delete" on storage.objects;
create policy "site media delete" on storage.objects for delete to authenticated
  using (bucket_id = 'site-media' and public.is_staff());

-- ---------------------------------------------------------------------
-- 관리자 아이디 계정 (ID/PW 로그인)
--   1) Supabase 대시보드 → Authentication → Users → Add user → Create new user
--        Email: manseok@manseokchurch.org   (홈페이지 로그인 아이디는 MANSEOK)
--        Password: 관리자 비밀번호   · Auto Confirm User: 체크
--   2) 아래 문장을 실행해 그 계정을 관리자로 지정
-- ---------------------------------------------------------------------
-- update public.profiles
--    set role = 'admin', name = '관리자', title = '관리자', onboarded = true
--  where email = 'manseok@manseokchurch.org';
