-- Membership changes are server-only. No personal account payloads or photos are exposed.
create schema if not exists bt_private;
revoke all on schema bt_private from public, anon;
grant usage on schema bt_private to authenticated;
create table public.bt_spaces (
 id uuid primary key default gen_random_uuid(), kind text not null check(kind in ('couple','family')),
 name text not null, admin_id uuid not null references auth.users(id), created_at timestamptz not null default now(), unique(id,kind)
);
create table public.bt_space_members (
 space_id uuid not null, kind text not null, user_id uuid not null references auth.users(id),
 joined_at timestamptz not null default now(), primary key(space_id,user_id), unique(user_id,kind),
 foreign key(space_id,kind) references public.bt_spaces(id,kind)
);
create table bt_private.space_invites (
 token_hash text primary key, space_id uuid not null references public.bt_spaces(id), created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '24 hours', used_by uuid references auth.users(id), revoked boolean not null default false
);
create index bt_invite_space_idx on bt_private.space_invites(space_id);
create index bt_invite_creator_idx on bt_private.space_invites(created_by,created_at);
alter table public.bt_spaces enable row level security;
alter table public.bt_space_members enable row level security;
alter table bt_private.space_invites enable row level security;
revoke all on public.bt_spaces, public.bt_space_members, bt_private.space_invites from public, anon, authenticated;
-- A single authenticated operation boundary checks the live membership on every call.
-- The SECURITY DEFINER implementation lives outside the Data API schema, with a fixed search_path.
create function bt_private.connection(p_action text, p_kind text, p_code text default '', p_target uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 me uuid := auth.uid(); g public.bt_spaces; inv bt_private.space_invites;
 member_count integer; token text; result jsonb; sid uuid;
begin
 if me is null then raise exception '로그인이 필요해요.' using errcode='42501'; end if;
 if p_kind not in ('couple','family') or p_kind is null then raise exception '공간 종류를 확인해 주세요.'; end if;
 -- Serialize calls per account, then per space; capacity and one-space constraints are atomic.
 perform pg_advisory_xact_lock(hashtextextended(me::text, 17));
 if p_action in ('preview','accept','inspect') then
  if p_code is null or length(p_code) <> 72 then raise exception '초대코드를 확인해 주세요.'; end if;
  select * into inv from bt_private.space_invites where token_hash=encode(sha256(convert_to(p_code,'UTF8')),'hex');
  if not found then raise exception '초대가 만료되었거나 취소됐어요.'; end if;
  sid := inv.space_id;
 else
  select space_id into sid from public.bt_space_members where user_id=me and kind=p_kind;
 end if;
 if sid is not null then select * into g from public.bt_spaces where id=sid for update; end if;
 if p_action in ('preview','accept','inspect') then
  select * into inv from bt_private.space_invites where token_hash=encode(sha256(convert_to(p_code,'UTF8')),'hex');
  if g.id is null or g.kind<>p_kind or inv.revoked or inv.used_by is not null or inv.expires_at<=now()
    or inv.created_by<>g.admin_id then raise exception '초대가 만료되었거나 취소됐어요.'; end if;
  if p_action='inspect' then
   if inv.created_by<>me then raise exception '본인이 만든 초대만 공유할 수 있어요.' using errcode='42501'; end if;
   return jsonb_build_object('id',g.id,'kind',g.kind,'name',g.name,'expiresAt',inv.expires_at);
  end if;
  if inv.created_by=me then raise exception '본인의 초대는 수락할 수 없어요.'; end if;
  if exists(select 1 from public.bt_space_members where user_id=me and kind=p_kind) then raise exception '이미 연결된 공간이 있어요. 먼저 연결을 해제해 주세요.'; end if;
  select count(*) into member_count from public.bt_space_members where space_id=g.id;
  if member_count >= (case when p_kind='couple' then 2 else 5 end) then raise exception '참여 인원이 가득 찼어요.'; end if;
  if p_action='preview' then
   return jsonb_build_object('id',g.id,'kind',g.kind,'name',g.name,'inviterName',(select coalesce(nullif(raw_user_meta_data->>'name',''),nullif(raw_user_meta_data->>'full_name',''),nullif(raw_user_meta_data->>'nickname',''),'BT 사용자') from auth.users where id=inv.created_by),'expiresAt',inv.expires_at);
  end if;
  insert into public.bt_space_members(space_id,kind,user_id) values(g.id,g.kind,me);
  update bt_private.space_invites set used_by=me where token_hash=inv.token_hash;
 elsif p_action='create' then
  if (select count(*) from bt_private.space_invites where created_by=me and created_at>now()-interval '1 minute')>=20 then raise exception '초대 요청이 많아요. 잠시 후 다시 시도해 주세요.'; end if;
  if g.id is null then
   insert into public.bt_spaces(kind,name,admin_id) values(p_kind,case when p_kind='couple' then '우리 둘' else '우리 가족' end,me) returning * into g;
   insert into public.bt_space_members(space_id,kind,user_id) values(g.id,g.kind,me);
  end if;
  if g.admin_id<>me then raise exception '관리자만 초대할 수 있어요.' using errcode='42501'; end if;
  select count(*) into member_count from public.bt_space_members where space_id=g.id;
  if member_count >= (case when p_kind='couple' then 2 else 5 end) then raise exception '참여 인원이 가득 찼어요.'; end if;
  update bt_private.space_invites set revoked=true where space_id=g.id and used_by is null;
  token := gen_random_uuid()::text || gen_random_uuid()::text;
  insert into bt_private.space_invites(token_hash,space_id,created_by) values(encode(sha256(convert_to(token,'UTF8')),'hex'),g.id,me) returning * into inv;
  return jsonb_build_object('code',token,'expiresAt',inv.expires_at);
 elsif p_action in ('revoke','remove','leave','transfer') then
  if g.id is null then raise exception '이미 연결이 해제됐어요.'; end if;
  if p_action<>'leave' and g.admin_id<>me then raise exception '관리자만 변경할 수 있어요.' using errcode='42501'; end if;
  if p_action='revoke' then
   update bt_private.space_invites set revoked=true where space_id=g.id and used_by is null;
  elsif p_action='transfer' then
   if p_kind<>'family' or p_target is null or p_target=me or not exists(select 1 from public.bt_space_members where space_id=g.id and user_id=p_target) then raise exception '다른 가족 구성원을 선택해 주세요.'; end if;
   update public.bt_spaces set admin_id=p_target where id=g.id;
   update bt_private.space_invites set revoked=true where space_id=g.id;
  else
   if p_action='leave' then p_target:=me; end if;
   if p_target is null or not exists(select 1 from public.bt_space_members where space_id=g.id and user_id=p_target) then raise exception '구성원을 확인해 주세요.'; end if;
   if p_action='remove' and p_target=me then raise exception '본인은 나가기를 이용해 주세요.'; end if;
   if p_kind='couple' then
    delete from public.bt_space_members where space_id=g.id;
   else
    select count(*) into member_count from public.bt_space_members where space_id=g.id;
    if p_target=g.admin_id and member_count>1 then raise exception '관리자 권한을 이전한 후 나가 주세요.'; end if;
    delete from public.bt_space_members where space_id=g.id and user_id=p_target;
   end if;
   update bt_private.space_invites set revoked=true where space_id=g.id;
  end if;
 elsif p_action <> 'list' then raise exception '지원하지 않는 요청이에요.';
 end if;
 select s.* into g from public.bt_spaces s join public.bt_space_members m on m.space_id=s.id where m.user_id=me and m.kind=p_kind;
 if not found then return 'null'::jsonb; end if;
 select jsonb_build_object('id',g.id,'kind',g.kind,'name',g.name,'adminId',g.admin_id,'members',
  (select jsonb_agg(jsonb_build_object('id',m.user_id,'name',coalesce(nullif(u.raw_user_meta_data->>'name',''),nullif(u.raw_user_meta_data->>'full_name',''),nullif(u.raw_user_meta_data->>'nickname',''),'BT 사용자')) order by m.joined_at,m.user_id)
   from public.bt_space_members m join auth.users u on u.id=m.user_id where m.space_id=g.id)) into result;
 return result;
end $$;
revoke all on function bt_private.connection(text,text,text,uuid) from public, anon;
grant execute on function bt_private.connection(text,text,text,uuid) to authenticated;
create function public.bt_connection(p_action text, p_kind text, p_code text default '', p_target uuid default null)
returns jsonb language sql security invoker set search_path='' as $$
 select bt_private.connection(p_action,p_kind,p_code,p_target);
$$;
revoke all on function public.bt_connection(text,text,text,uuid) from public, anon;
grant execute on function public.bt_connection(text,text,text,uuid) to authenticated;
