import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {JSDOM} from 'jsdom';
import * as invites from '../src/connections/invite.ts';
import {inviteUrl,parseInvite,parseShare,readPendingInvite} from '../src/connections/invite.ts';
const cardSource=ts.transpileModule(readFileSync(new URL('../src/connections/card.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const cardModule={exports:{}};new Function('require','module','exports',cardSource)(()=>invites,cardModule,cardModule.exports);
const {invitationCard}=cardModule.exports;
const code='11111111-1111-4111-8111-11111111111122222222-2222-4222-8222-222222222222';
test('카카오 SDK 카드: 초대한 이름·공간·버튼·동일 HTTPS 링크, 코드 수동입력 없음',()=>{
 for(const kind of ['couple','family']){
  const card=invitationCard('https://bt.example',code,kind,'김정균');assert.equal(card.objectType,'text');assert.equal(card.buttonTitle,'초대 확인하기');assert.ok(card.text.includes('김정균님이'));assert.ok(card.text.includes(kind==='family'?'가족':'커플'));assert.ok(!card.text.includes(code));assert.equal(card.link.mobileWebUrl,card.link.webUrl);assert.deepEqual(parseInvite(card.link.webUrl),{code,kind});
 }
 assert.throws(()=>invitationCard('',code,'family','이름'));assert.throws(()=>invitationCard('http://localhost',code,'family','이름'));
 assert.ok(!invitationCard('https://bt.example',code,'family','이름\n가짜공지').text.includes('이름\n가짜공지'));
});
test('로그인 전 수신/발신 초대가 구분되며 저장된 잘못된 초대 차단',()=>{
 const link=new URL(inviteUrl('https://bt.example',code,'family'));link.searchParams.delete('btInvite');link.searchParams.set('btShare',code);
 assert.equal(parseInvite(link.href),null);assert.deepEqual(parseShare(link.href),{code,kind:'family'});
 for(const value of [null,'{','{}','{"code":"bad","kind":"family"}'])assert.equal(readPendingInvite(value),null);
});
test('공식 SDK 고정 버전·무결성·팝업 호출, 실패 시 재시도; 일반 공유나 복사로 대체 안 함',async()=>{
 const dom=new JSDOM('<html><head></head></html>');
 const source=ts.transpileModule(readFileSync(new URL('../src/connections/kakaoSdk.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 const mod={exports:{}};new Function('window','document','module','exports',source)(dom.window,dom.window.document,mod,mod.exports);
 const sdk=mod.exports;assert.throws(()=>sdk.sendKakaoCard({}));await assert.rejects(sdk.prepareKakaoShare('invalid'));
 const promise=sdk.prepareKakaoShare('a'.repeat(32)),script=dom.window.document.querySelector('script');assert.equal(script.src,sdk.SDK_URL);assert.equal(script.integrity,sdk.SDK_INTEGRITY);assert.equal(script.crossOrigin,'anonymous');script.onerror();await assert.rejects(promise);
 let initialized=false,called;
 const retry=sdk.prepareKakaoShare('a'.repeat(32));dom.window.Kakao={init:()=>{initialized=true;},isInitialized:()=>initialized,Share:{sendDefault:card=>{called=card;}}};dom.window.document.querySelector('script').onload();await retry;
 const card=invitationCard('https://bt.example',code,'family','A');sdk.sendKakaoCard(card);assert.deepEqual(called,card);assert.equal(initialized,true);dom.window.close();
});
