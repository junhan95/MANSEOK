-- =====================================================================
-- 만석중앙교회 홈페이지 게시판 DB 스키마  (Supabase · PostgreSQL)
--
-- 사용법: Supabase 대시보드 → SQL Editor → New query → 이 파일 전체 붙여넣기 → Run
-- 다시 실행해도 오류가 나지 않도록 작성했습니다. (초기 데이터는 중복 생성되지 않음)
-- 자세한 설명: docs/게시판_DB설계.md
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. 테이블
-- ---------------------------------------------------------------------

-- 회원 프로필 (auth.users 와 1:1, 가입 시 트리거로 자동 생성)
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  name        text not null default '' check (char_length(name) <= 30),
  title       text not null default '' check (char_length(title) <= 20),
  email       text,
  provider    text not null default '',
  role        text not null default 'pending'
              check (role in ('admin','staff','member','pending','blocked')),
  onboarded   boolean not null default false,
  created_at  timestamptz not null default now()
);
-- 이전 버전 스키마를 이미 실행한 경우를 위한 칸 추가
alter table public.profiles add column if not exists title     text not null default '';
alter table public.profiles add column if not exists provider  text not null default '';
alter table public.profiles add column if not exists onboarded boolean not null default false;
comment on column public.profiles.role is
  'admin=관리자, staff=교역자/사무, member=가입 완료 성도, pending=소셜 로그인만 하고 회원정보 미입력, blocked=이용 제한';
comment on column public.profiles.title is '직함 (목사, 장로, 권사, 집사, 성도 …) — 글쓴이 이름 옆에 표시';

-- 기관 (제직회, 권사회, 남전도회, 에스더회, 다니엘 청년부 …)
create table if not exists public.groups (
  id          bigint generated always as identity primary key,
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name        text not null,
  description text not null default '',
  self_join   boolean not null default true,
  sort        int  not null default 0
);
alter table public.groups add column if not exists self_join boolean not null default true;
comment on column public.groups.self_join is
  'true=회원가입 때 소속으로 고르면 바로 기관 회원, false=교역자·기관 리더 승인 필요 (제직회·학생회·교사 등 전용 게시판)';

-- 기관 소속 회원
create table if not exists public.group_members (
  group_id    bigint not null references public.groups(id) on delete cascade,
  user_id     uuid   not null references public.profiles(id) on delete cascade,
  role        text   not null default 'member' check (role in ('leader','member')),
  status      text   not null default 'active' check (status in ('active','requested')),
  created_at  timestamptz not null default now(),
  primary key (group_id, user_id)
);
alter table public.group_members add column if not exists status text not null default 'active'
  check (status in ('active','requested'));

-- 게시판 (게시판을 추가·권한 변경할 때는 이 테이블만 수정)
create table if not exists public.boards (
  id              bigint generated always as identity primary key,
  slug            text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name            text not null,
  description     text not null default '',
  category        text not null default 'community'
                  check (category in ('worship','community','news','group')),
  kind            text not null default 'general'
                  check (kind in ('general','sermon','choir','notice','bulletin')),
  group_id        bigint references public.groups(id) on delete set null,
  read_level      text not null default 'public' check (read_level  in ('public','member','group')),
  write_level     text not null default 'member' check (write_level in ('staff','group','member')),
  comment_enabled boolean not null default true,
  sort            int not null default 0
);
comment on column public.boards.read_level  is 'public=누구나, member=승인된 성도, group=해당 기관 회원(+교역자)';
comment on column public.boards.write_level is 'staff=교역자·관리자, group=해당 기관 회원(+교역자), member=승인된 성도';

-- 게시글 (게시판 종류별 추가 정보는 meta JSON 에 저장)
--   설교말씀 meta: {date, service, preacher, scripture, video_url}
--   성가대 찬양 meta: {date, team, song, video_url}
--   주보 meta: {date}
create table if not exists public.posts (
  id            bigint generated always as identity primary key,
  board_id      bigint not null references public.boards(id) on delete cascade,
  author_id     uuid references public.profiles(id) on delete set null,
  author_name   text not null default '',
  title         text not null check (char_length(title) between 1 and 200),
  body          text not null default '' check (char_length(body) <= 20000),
  meta          jsonb not null default '{}'::jsonb,
  is_pinned     boolean not null default false,
  view_count    int not null default 0,
  comment_count int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);
create index if not exists posts_board_list_idx
  on public.posts (board_id, is_pinned desc, created_at desc) where deleted_at is null;

-- 댓글
create table if not exists public.comments (
  id          bigint generated always as identity primary key,
  post_id     bigint not null references public.posts(id) on delete cascade,
  author_id   uuid references public.profiles(id) on delete set null,
  author_name text not null default '',
  body        text not null check (char_length(body) between 1 and 2000),
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create index if not exists comments_post_idx on public.comments (post_id, created_at);

-- 첨부파일 (실제 파일은 Storage 버킷 board-files 에, 경로: {board_id}/{post_id}/{uuid}.{확장자})
create table if not exists public.post_files (
  id          bigint generated always as identity primary key,
  post_id     bigint not null references public.posts(id) on delete cascade,
  path        text not null unique,
  name        text not null,
  size        bigint not null default 0,
  mime        text not null default '',
  created_at  timestamptz not null default now()
);


-- ---------------------------------------------------------------------
-- 2. 권한 확인 함수 (RLS 정책에서 사용)
-- ---------------------------------------------------------------------

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'admin', false)
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin','staff'), false)
$$;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin','staff','member'), false)
$$;

create or replace function public.in_group(gid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_members
                 where group_id = gid and user_id = auth.uid() and status = 'active')
$$;

create or replace function public.is_group_leader(gid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_members
                 where group_id = gid and user_id = auth.uid() and role = 'leader' and status = 'active')
$$;

-- 글·댓글에 남길 작성자 표시 이름: "성명 직함" (예: 홍길동 집사)
create or replace function public.display_name(uid uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select trim(name || ' ' || title) from public.profiles where id = uid), '')
$$;

create or replace function public.can_read_board(bid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case b.read_level
             when 'public' then true
             when 'member' then public.is_member()
             when 'group'  then public.is_staff() or (public.is_member() and public.in_group(b.group_id))
           end
    from public.boards b where b.id = bid), false)
$$;

create or replace function public.can_write_board(bid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case b.write_level
             when 'staff'  then public.is_staff()
             when 'member' then public.is_member()
             when 'group'  then public.is_staff() or (public.is_member() and public.in_group(b.group_id))
           end
    from public.boards b where b.id = bid), false)
$$;

-- 상단 고정·타인 글 삭제 권한: 교역자·관리자 또는 해당 기관 리더
create or replace function public.can_moderate_board(bid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select public.is_staff()
           or (b.group_id is not null and public.is_member() and public.is_group_leader(b.group_id))
    from public.boards b where b.id = bid), false)
$$;


-- ---------------------------------------------------------------------
-- 3. 트리거
-- ---------------------------------------------------------------------

-- 소셜 로그인(구글·카카오·네이버)으로 처음 들어오면 프로필 자동 생성
--   등급은 pending(회원정보 미입력) → 홈페이지에서 소속·직함·성명을 입력하면 complete_signup() 이 member 로 바꿈
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, name, email, provider)
  values (new.id,
          left(coalesce(nullif(m->>'full_name',''), nullif(m->>'name',''), nullif(m->>'nickname',''),
                        nullif(m->>'preferred_username',''), ''), 30),
          new.email,
          coalesce(new.raw_app_meta_data->>'provider', ''))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 등급·이메일은 관리자만 변경 (SQL Editor 에서 실행할 때는 auth.uid() 가 없으므로 허용)
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- complete_signup() 함수 안에서 바꾸는 경우는 허용 (그 함수가 직접 검사함)
  if coalesce(current_setting('manseok.signup', true), '') = 'on' then
    return new;
  end if;
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception '회원 등급은 관리자만 변경할 수 있습니다.';
    end if;
    if new.email is distinct from old.email or new.provider is distinct from old.provider
       or new.onboarded is distinct from old.onboarded then
      raise exception '이 정보는 변경할 수 없습니다.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_profile on public.profiles;
create trigger guard_profile before update on public.profiles
  for each row execute function public.guard_profile();

-- 글 작성 시 작성자 정보 자동 기록
create or replace function public.before_post_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.author_id     := auth.uid();
    new.author_name   := public.display_name(auth.uid());
    new.view_count    := 0;
    new.comment_count := 0;
    new.deleted_at    := null;
    new.created_at    := now();
    new.updated_at    := now();
    if new.is_pinned and not public.can_moderate_board(new.board_id) then
      new.is_pinned := false;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists before_post_insert on public.posts;
create trigger before_post_insert before insert on public.posts
  for each row execute function public.before_post_insert();

create or replace function public.before_post_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.title, new.body, new.meta) is distinct from (old.title, old.body, old.meta) then
    new.updated_at := now();
  end if;
  if auth.uid() is not null then
    if new.board_id <> old.board_id or new.author_id is distinct from old.author_id then
      raise exception '게시판이나 작성자는 바꿀 수 없습니다.';
    end if;
    if new.is_pinned is distinct from old.is_pinned and not public.can_moderate_board(old.board_id) then
      raise exception '상단 고정은 교역자·기관 리더만 할 수 있습니다.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists before_post_update on public.posts;
create trigger before_post_update before update on public.posts
  for each row execute function public.before_post_update();

-- 댓글 작성자 정보 자동 기록
create or replace function public.before_comment_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.author_id   := auth.uid();
    new.author_name := public.display_name(auth.uid());
    new.created_at  := now();
    new.deleted_at  := null;
  end if;
  return new;
end $$;
drop trigger if exists before_comment_insert on public.comments;
create trigger before_comment_insert before insert on public.comments
  for each row execute function public.before_comment_insert();

-- 댓글 수 자동 집계
create or replace function public.sync_comment_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.posts p
     set comment_count = (select count(*) from public.comments c
                          where c.post_id = p.id and c.deleted_at is null)
   where p.id = coalesce(new.post_id, old.post_id);
  return null;
end $$;
drop trigger if exists sync_comment_count on public.comments;
create trigger sync_comment_count after insert or delete or update of deleted_at on public.comments
  for each row execute function public.sync_comment_count();


-- ---------------------------------------------------------------------
-- 4. RPC 함수 (홈페이지에서 호출)
-- ---------------------------------------------------------------------

create or replace function public.increment_view(pid bigint) returns void
language sql security definer set search_path = public as $$
  update public.posts set view_count = view_count + 1
   where id = pid and deleted_at is null and public.can_read_board(board_id);
$$;

-- 삭제는 실제로 지우지 않고 deleted_at 만 기록 (실수 복구 가능)
create or replace function public.delete_post(pid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare p public.posts;
begin
  select * into p from public.posts where id = pid and deleted_at is null;
  if not found then raise exception '글을 찾을 수 없습니다.'; end if;
  if not (p.author_id = auth.uid() or public.can_moderate_board(p.board_id)) then
    raise exception '삭제 권한이 없습니다.';
  end if;
  update public.posts set deleted_at = now() where id = pid;
end $$;

create or replace function public.delete_comment(cid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare c public.comments; bid bigint;
begin
  select * into c from public.comments where id = cid and deleted_at is null;
  if not found then raise exception '댓글을 찾을 수 없습니다.'; end if;
  select board_id into bid from public.posts where id = c.post_id;
  if not (c.author_id = auth.uid() or public.can_moderate_board(bid)) then
    raise exception '삭제 권한이 없습니다.';
  end if;
  update public.comments set deleted_at = now() where id = cid;
end $$;

-- 회원가입 완료 / 내 정보 수정: 성명·직함·소속 기관 저장
--   처음 호출하면 등급이 pending → member (가입 즉시 글쓰기 가능)
--   소속: self_join 기관은 바로 회원, 아닌 기관(제직회·학생회·교사)은 '승인 요청' 상태로 등록
--   선택을 해제한 기관은 일반 회원 소속만 빠짐 (리더는 유지 — 리더 해제는 교역자가)
create or replace function public.complete_signup(p_name text, p_title text, p_groups bigint[])
returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r   text;
  nm  text := trim(coalesce(p_name, ''));
  tt  text := trim(coalesce(p_title, ''));
  gs  bigint[] := coalesce(p_groups, '{}');
begin
  if uid is null then raise exception '로그인이 필요합니다.'; end if;
  select role into r from public.profiles where id = uid;
  if r is null then raise exception '회원 정보를 찾을 수 없습니다. 다시 로그인해 주세요.'; end if;
  if r = 'blocked' then raise exception '이용이 제한된 계정입니다.'; end if;
  if char_length(nm) not between 2 and 30 then raise exception '성명을 2~30자로 입력해 주세요.'; end if;
  if char_length(tt) not between 1 and 20 then raise exception '직함을 선택해 주세요.'; end if;
  if array_length(gs, 1) > 20 then raise exception '소속은 20개까지 고를 수 있습니다.'; end if;

  perform set_config('manseok.signup', 'on', true);
  update public.profiles
     set name = nm, title = tt, onboarded = true,
         role = case when role = 'pending' then 'member' else role end
   where id = uid;
  perform set_config('manseok.signup', 'off', true);

  delete from public.group_members
   where user_id = uid and role = 'member' and not (group_id = any (gs));
  insert into public.group_members (group_id, user_id, role, status)
  select g.id, uid, 'member', case when g.self_join then 'active' else 'requested' end
    from public.groups g
   where g.id = any (gs)
  on conflict (group_id, user_id) do nothing;
end $$;


-- ---------------------------------------------------------------------
-- 5. 행 단위 보안 (RLS) — DB 가 직접 권한을 검사하므로 화면을 우회해도 안전
-- ---------------------------------------------------------------------

alter table public.profiles      enable row level security;
alter table public.groups        enable row level security;
alter table public.group_members enable row level security;
alter table public.boards        enable row level security;
alter table public.posts         enable row level security;
alter table public.comments      enable row level security;
alter table public.post_files    enable row level security;

-- profiles: 본인 또는 교역자만 조회, 등급 변경은 관리자 (트리거로 이중 검사)
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- groups / boards: 누구나 목록 조회, 수정은 관리자
drop policy if exists groups_select on public.groups;
create policy groups_select on public.groups for select using (true);
drop policy if exists groups_admin on public.groups;
create policy groups_admin on public.groups for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists boards_select on public.boards;
create policy boards_select on public.boards for select using (true);
drop policy if exists boards_admin on public.boards;
create policy boards_admin on public.boards for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- group_members: 본인 소속 조회, 관리는 교역자·관리자
drop policy if exists gm_select on public.group_members;
create policy gm_select on public.group_members for select to authenticated
  using (user_id = auth.uid() or public.is_staff());
drop policy if exists gm_staff on public.group_members;
create policy gm_staff on public.group_members for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- posts
drop policy if exists posts_select on public.posts;
create policy posts_select on public.posts for select
  using (deleted_at is null and public.can_read_board(board_id));
drop policy if exists posts_insert on public.posts;
create policy posts_insert on public.posts for insert to authenticated
  with check (public.can_write_board(board_id));
drop policy if exists posts_update on public.posts;
create policy posts_update on public.posts for update to authenticated
  using (deleted_at is null and (author_id = auth.uid() or public.can_moderate_board(board_id)))
  with check (author_id = auth.uid() or public.can_moderate_board(board_id));

-- comments
drop policy if exists comments_select on public.comments;
create policy comments_select on public.comments for select
  using (deleted_at is null and exists (
    select 1 from public.posts p
     where p.id = post_id and p.deleted_at is null and public.can_read_board(p.board_id)));
drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments for insert to authenticated
  with check (public.is_member() and exists (
    select 1 from public.posts p join public.boards b on b.id = p.board_id
     where p.id = post_id and p.deleted_at is null and b.comment_enabled
       and public.can_read_board(p.board_id)));
drop policy if exists comments_update on public.comments;
create policy comments_update on public.comments for update to authenticated
  using (author_id = auth.uid() and deleted_at is null)
  with check (author_id = auth.uid());

-- post_files
drop policy if exists files_select on public.post_files;
create policy files_select on public.post_files for select
  using (exists (select 1 from public.posts p where p.id = post_id));
drop policy if exists files_insert on public.post_files;
create policy files_insert on public.post_files for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id
                       and (p.author_id = auth.uid() or public.can_moderate_board(p.board_id))));
drop policy if exists files_delete on public.post_files;
create policy files_delete on public.post_files for delete to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id
                  and (p.author_id = auth.uid() or public.can_moderate_board(p.board_id))));


-- ---------------------------------------------------------------------
-- 6. 테이블·컬럼 권한 (RLS 와 함께 이중으로 막음)
-- ---------------------------------------------------------------------

revoke all on public.profiles, public.groups, public.group_members, public.boards,
              public.posts, public.comments, public.post_files from anon, authenticated;

grant select on public.groups, public.boards, public.posts, public.comments, public.post_files
  to anon, authenticated;
grant select on public.profiles, public.group_members to authenticated;

grant update (name, title, role) on public.profiles to authenticated;
grant insert, update, delete on public.groups, public.boards, public.group_members to authenticated;
grant insert (board_id, title, body, meta, is_pinned) on public.posts to authenticated;
grant update (title, body, meta, is_pinned) on public.posts to authenticated;
grant insert (post_id, body) on public.comments to authenticated;
grant update (body) on public.comments to authenticated;
grant insert (post_id, path, name, size, mime), delete on public.post_files to authenticated;

revoke execute on function public.increment_view(bigint), public.delete_post(bigint),
                          public.delete_comment(bigint), public.complete_signup(text, text, bigint[]),
                          public.display_name(uuid) from public;
grant execute on function public.increment_view(bigint) to anon, authenticated;
grant execute on function public.delete_post(bigint), public.delete_comment(bigint),
                          public.complete_signup(text, text, bigint[]) to authenticated;


-- ---------------------------------------------------------------------
-- 7. 첨부파일 저장소 (Storage)
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('board-files', 'board-files', false, 52428800,   -- 파일당 50MB (무료 요금제 최대치)
        array['image/jpeg','image/png','image/webp','image/gif','application/pdf',
              'video/mp4','video/quicktime','video/webm',
              'audio/mpeg','audio/mp4',
              'application/x-hwp','application/haansofthwp','application/vnd.hancom.hwp',
              'application/vnd.hancom.hwpx',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "board files read" on storage.objects;
create policy "board files read" on storage.objects for select
  using (bucket_id = 'board-files'
         and (storage.foldername(name))[1] ~ '^[0-9]+$'
         and public.can_read_board(((storage.foldername(name))[1])::bigint));

drop policy if exists "board files upload" on storage.objects;
create policy "board files upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'board-files'
              and (storage.foldername(name))[1] ~ '^[0-9]+$'
              and public.can_write_board(((storage.foldername(name))[1])::bigint));

drop policy if exists "board files delete" on storage.objects;
create policy "board files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'board-files'
         and (owner_id = auth.uid()::text
              or ((storage.foldername(name))[1] ~ '^[0-9]+$'
                  and public.can_moderate_board(((storage.foldername(name))[1])::bigint))));


-- ---------------------------------------------------------------------
-- 8. 초기 데이터: 기관과 게시판 (2027년 교회 기관 기준)
-- ---------------------------------------------------------------------

insert into public.groups (slug, name, description, sort) values
  ('choir',    '성가대',               '주일 예배 찬양으로 섬기는 성가대', 1),
  ('praise',   '찬양팀',               '예배 찬양 인도',                   2),
  ('council',  '제직회',               '교회 제직 모임',                   3),
  ('kwonsa',   '권사회',               '권사 모임',                        4),
  ('men1',     '제1남전도회',          '남전도회',                                 5),
  ('men2',     '제2남전도회',          '남전도회',                                 6),
  ('caleb',    '제3남전도회(갈렙)',    '남전도회',                                 7),
  ('esther',   '에스더회',             '여전도회',                                 8),
  ('hannah',   '한나회',               '여전도회',                                 9),
  ('maria',    '마리아회',             '여전도회',                                 10),
  ('jochebed', '요게벳회',             '여전도회',                                 11),
  ('daniel',   '다니엘 청년부',        '대학생 · 청년',                    12),
  ('youth',    '학생회',               '중 · 고등학생',                    13),
  ('teachers', '주일학교·학생회 교사', '교사 모임',                        14)
on conflict (slug) do nothing;

-- 전용 게시판이 있는 기관은 가입 때 골라도 승인 후 회원이 됨
update public.groups set self_join = false where slug in ('council', 'youth', 'teachers');

insert into public.boards
  (slug, name, description, category, kind, group_id, read_level, write_level, comment_enabled, sort)
values
  ('notice', '공지사항', '교회 공지와 행사 안내', 'news', 'notice', null, 'public', 'staff', false, 1),
  ('bulletin', '주보', '매주 주보 (PDF · 이미지)', 'news', 'bulletin', null, 'public', 'staff', false, 2),
  ('sermon', '설교말씀', '주일 · 수요 설교 영상과 말씀 요약', 'worship', 'sermon', null, 'public', 'staff', true, 3),
  ('choir', '성가대 찬양', '성가대 찬양 영상과 연습 안내', 'worship', 'choir', (select id from public.groups where slug = 'choir'), 'public', 'group', true, 4),
  ('free', '자유게시판', '성도 간 자유로운 나눔', 'community', 'general', null, 'public', 'member', true, 5),
  ('prayer', '기도제목', '함께 기도할 제목 (성도 전용)', 'community', 'general', null, 'member', 'member', true, 6),
  ('g-council', '제직회', '제직회 공지 (제직 전용)', 'group', 'general', (select id from public.groups where slug = 'council'), 'group', 'group', true, 7),
  ('g-kwonsa', '권사회', '권사회 소식과 나눔', 'group', 'general', (select id from public.groups where slug = 'kwonsa'), 'member', 'group', true, 8),
  ('g-men1', '제1남전도회', '제1남전도회 소식과 나눔', 'group', 'general', (select id from public.groups where slug = 'men1'), 'member', 'group', true, 9),
  ('g-men2', '제2남전도회', '제2남전도회 소식과 나눔', 'group', 'general', (select id from public.groups where slug = 'men2'), 'member', 'group', true, 10),
  ('g-caleb', '제3남전도회(갈렙)', '갈렙 남전도회 소식과 나눔', 'group', 'general', (select id from public.groups where slug = 'caleb'), 'member', 'group', true, 11),
  ('g-esther', '에스더회', '에스더회 소식과 나눔', 'group', 'general', (select id from public.groups where slug = 'esther'), 'member', 'group', true, 12),
  ('g-hannah', '한나회', '한나회 소식과 나눔', 'group', 'general', (select id from public.groups where slug = 'hannah'), 'member', 'group', true, 13),
  ('g-maria', '마리아회', '마리아회 소식과 나눔', 'group', 'general', (select id from public.groups where slug = 'maria'), 'member', 'group', true, 14),
  ('g-jochebed', '요게벳회', '요게벳회 소식과 나눔', 'group', 'general', (select id from public.groups where slug = 'jochebed'), 'member', 'group', true, 15),
  ('g-daniel', '다니엘 청년부', '청년부 소식과 나눔', 'group', 'general', (select id from public.groups where slug = 'daniel'), 'member', 'group', true, 16),
  ('g-youth', '학생회', '학생회 전용 (회원만 열람)', 'group', 'general', (select id from public.groups where slug = 'youth'), 'group', 'group', true, 17),
  ('g-teachers', '주일학교·학생회 교사', '교사 공지 · 공과 자료 (교사 전용)', 'group', 'general', (select id from public.groups where slug = 'teachers'), 'group', 'group', true, 18),
  ('g-praise', '찬양팀', '찬양팀 콘티 · 연습 일정', 'group', 'general', (select id from public.groups where slug = 'praise'), 'member', 'group', true, 19)
on conflict (slug) do nothing;


-- ---------------------------------------------------------------------
-- 9. 첫 관리자 지정 — 홈페이지에서 소셜 로그인 + 회원가입을 마친 뒤, 이름을 바꿔 한 번 실행
--    (카카오·네이버는 이메일이 없을 수 있어 이름으로 찾습니다. 같은 이름이 여럿이면 id 로 지정)
-- ---------------------------------------------------------------------
-- select id, name, title, email, provider, created_at from public.profiles order by created_at desc;
-- update public.profiles set role = 'admin' where name = '관리자성명';


-- ---------------------------------------------------------------------
-- 9. 가입 승인 절차
--    이 파일을 실행한 뒤 db/member_approval.sql 을 이어서 실행하세요.
--    (가입 직후에는 열람만 가능한 승인 대기, 교역자 승인 후 정회원)
-- ---------------------------------------------------------------------
