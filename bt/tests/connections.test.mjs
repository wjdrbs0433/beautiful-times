import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const A='11111111-1111-4111-8111-111111111111', B='22222222-2222-4222-8222-222222222222', C='33333333-3333-4333-8333-333333333333';
test('PostgreSQL: 초대·수락·취소·관리자 이전·퇴장 권한',async t=>{
 const db=new PGlite();
 const identity=async(user,role='authenticated')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);await db.exec('set role '+role);};
 const call=async(action,kind='family',code='',target=null)=>(await db.query('select public.bt_connection($1,$2,$3,$4) as value',[action,kind,code,target])).rows[0].value;
 try{
  await db.exec(`create role anon; create role authenticated; create schema auth; grant usage on schema auth to authenticated; create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}'); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
  for(const [id,name] of [[A,'A'],[B,'B'],[C,'C']])await db.query('insert into auth.users values($1,$2)',[id,JSON.stringify({name})]);
  await db.exec(await readFile(new URL('../supabase/migrations/20270102040714_space_connections.sql',import.meta.url),'utf8'));
  await t.test('익명·직접 테이블 접근 차단',async()=>{
   await identity('','anon');await assert.rejects(call('list'));await identity('');await assert.rejects(call('list'));
   await identity(A);await assert.rejects(db.query('select * from public.bt_spaces'));await assert.rejects(db.query('select * from bt_private.space_invites'));
  });
  let invite;
  await t.test('초대 확인은 연결하지 않으며 본인·잘못된 코드 차단',async()=>{
   await identity(A);invite=await call('create');assert.equal(invite.code.length,72);assert.equal((await call('inspect','family',invite.code)).name,'우리 가족');await assert.rejects(call('accept','family',invite.code));
   await identity(B);await assert.rejects(call('inspect','family',invite.code));await assert.rejects(call('preview','family','bad'));assert.equal(await call('list'),null);assert.equal((await call('preview','family',invite.code)).inviterName,'A');assert.equal(await call('list'),null);
  });
  await t.test('명시적 수락; 다른 공간·재사용·중복 참여 차단',async()=>{
   await identity(B);await assert.rejects(call('accept','couple',invite.code));const joined=await call('accept','family',invite.code);assert.equal(joined.members.length,2);assert.equal(joined.adminId,A);
   await assert.rejects(call('accept','family',invite.code));await identity(C);assert.equal(await call('list'),null);await assert.rejects(call('accept','family',invite.code));
  });
  await t.test('일반 구성원의 내보내기·초대·관리자 이전 금지',async()=>{
   await identity(B);for(const action of ['create','revoke','remove','transfer'])await assert.rejects(call(action,'family','',A));
  });
  await t.test('관리자 나가기 제한과 이전 시 초대 취소',async()=>{
   await identity(A);await assert.rejects(call('leave'));invite=await call('create');await call('transfer','family','',B);await identity(C);await assert.rejects(call('accept','family',invite.code));
   await identity(A);assert.equal(await call('leave'),null);await identity(B);assert.equal((await call('list')).members.length,1);
  });
  await t.test('초대 취소·재발급은 이전 초대 무효화',async()=>{
   await identity(B);const old=await call('create');await call('revoke');await identity(C);await assert.rejects(call('accept','family',old.code));
   await identity(B);const first=await call('create');invite=await call('create');await identity(C);await assert.rejects(call('accept','family',first.code));await call('accept','family',invite.code);
  });
  await t.test('관리자 제거 후 구성원 연결 즉시 해제',async()=>{
   await identity(B);await call('remove','family','',C);await identity(C);assert.equal(await call('list'),null);await assert.rejects(call('remove','family','',B));
  });
  await t.test('커플 두 명 제한과 초대받은 사람의 해제',async()=>{
   await identity(A);invite=await call('create','couple');await identity(B);await call('accept','couple',invite.code);await identity(A);await assert.rejects(call('create','couple'));await identity(B);assert.equal(await call('leave','couple'),null);await identity(A);assert.equal(await call('list','couple'),null);
  });
  await t.test('만료된 초대 차단',async()=>{
   await identity(A);invite=await call('create','couple');await identity('','postgres');await db.exec("update bt_private.space_invites set expires_at=now()-interval '1 second'");await identity(C);await assert.rejects(call('accept','couple',invite.code));
  });
 }finally{await db.close();}
});
