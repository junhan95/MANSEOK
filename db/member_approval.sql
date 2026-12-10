-- =====================================================================
-- 가입 승인 절차 (2026-12)
--   · 일반 가입자(associate): 가입 정보를 입력한 직후 상태. 게시판 열람만 가능, 글쓰기·댓글 불가
--   · 정회원(member): 교역자·관리자가 승인한 회원. 글쓰기·댓글 가능
--   · 이미 정회원(member)인 기존 회원은 그대로 유지됩니다.
--
-- 실행 방법: Supabase 대시보드 → SQL Editor → 이 파일 내용을 붙여 넣고 Run (여러 번 실행해도 안전)
-- =====================================================================

-- 1) 등급에 associate 추가
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin','staff','member','associate','pending','blocked'));
comment on column public.profiles.role is
  'admin 관리자 · staff 교역자 · member 정회원(승인됨) · associate 승인 대기(열람만) · pending 가입 정보 입력 전 · blocked 이용 제한';

-- 2) 열람 가능 여부: 정회원 + 승인 대기 회원
create or replace function public.is_reader() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin','staff','member','associate'), false)
$$;

create or replace function public.can_read_board(bid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case b.read_level
             when 'public' then true
             when 'member' then public.is_reader()
             when 'group'  then public.is_staff() or (public.is_reader() and public.in_group(b.group_id))
           end
    from public.boards b where b.id = bid), false)
$$;
-- 글쓰기(can_write_board) · 댓글(comments_insert) 은 기존대로 is_member() = 정회원 이상만 가능

-- 3) 가입 정보를 입력하면 정회원이 아니라 '승인 대기'가 됨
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
         role = case when role = 'pending' then 'associate' else role end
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

-- 4) 교역자·관리자의 가입 승인 / 승인 취소
--    승인: associate → member,  취소: member → associate  (교역자·관리자 등급은 여기서 바꿀 수 없음)
create or replace function public.approve_member(p_user uuid, p_approve boolean default true)
returns void
language plpgsql security definer set search_path = public as $$
declare r text;
begin
  if not public.is_staff() then raise exception '교역자·관리자만 승인할 수 있습니다.'; end if;
  select role into r from public.profiles where id = p_user;
  if r is null then raise exception '회원을 찾을 수 없습니다.'; end if;
  if p_approve and r <> 'associate' then raise exception '승인 대기 중인 회원이 아닙니다.'; end if;
  if not p_approve and r <> 'member' then raise exception '정회원만 승인을 취소할 수 있습니다.'; end if;

  perform set_config('manseok.signup', 'on', true);
  update public.profiles set role = case when p_approve then 'member' else 'associate' end where id = p_user;
  perform set_config('manseok.signup', 'off', true);
end $$;

revoke execute on function public.approve_member(uuid, boolean), public.is_reader() from public;
grant execute on function public.approve_member(uuid, boolean) to authenticated;
grant execute on function public.is_reader() to anon, authenticated;
