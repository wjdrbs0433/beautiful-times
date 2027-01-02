import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import * as invites from '../src/connections/invite.ts';
const require=createRequire(import.meta.url),code='11111111-1111-4111-8111-11111111111122222222-2222-4222-8222-222222222222';
const dom=new JSDOM('<html><body></body></html>',{url:'https://bt.example',pretendToBeVisual:true}),originals=new Map();
for(const [key,value] of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,IS_REACT_ACT_ENVIRONMENT:true})){
 originals.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
}
after(()=>{dom.window.close();for(const [key,value] of originals){if(value)Object.defineProperty(globalThis,key,value);else delete globalThis[key];}});
const {createRoot}=await import('react-dom/client');
const primitive=tag=>function Primitive({children,onPress,disabled}){return React.createElement(tag,{onClick:onPress,disabled},children);};
const native={Platform:{OS:'web'},Linking:{addEventListener:()=>({remove(){}})},ActivityIndicator:()=>null,View:primitive('div'),ScrollView:primitive('div'),Text:primitive('span'),Pressable:primitive('button')};
async function render(t,url,fail=false){
 dom.window.history.replaceState(null,'',url);
 const store=new Map(),calls=[],sent=[];
 const api={connectionRequest:async(_user,kind,action,token)=>{calls.push({kind,action,token});if(fail)throw Error('초대가 만료됐어요.');return {id:'group',kind,name:'우리 가족',inviterName:'초대한 사람',expiresAt:'2030-01-01T00:00:00Z'};}};
 const deps={'react-native':native,'react-native-safe-area-context':{SafeAreaView:primitive('div')},'@react-native-async-storage/async-storage':{getItem:async key=>store.get(key)??null,removeItem:async key=>{store.delete(key);}},'../connections/invite':invites,'../auth/profile':{kakaoProfile:()=>({name:'내 이름'})},'../connections/api':api,'../connections/card':{invitationCard:(base,token,kind,name)=>({base,token,kind,name})},'../connections/kakaoSdk':{prepareKakaoShare:async()=>{},sendKakaoCard:card=>{sent.push(card);}}};
 const src=ts.transpileModule(readFileSync(new URL('../src/components/InvitationFlow.tsx',import.meta.url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};new Function('require','module','exports',src)(name=>name in deps?deps[name]:require(name),mod,mod.exports);
 const el=document.createElement('div');document.body.append(el);const root=createRoot(el);
 await act(async()=>root.render(React.createElement(mod.exports.default,{user:{id:'user-b'},enabled:true},space=>React.createElement('span',null,'BT 홈 '+space))));
 t.after(()=>{act(()=>root.unmount());el.remove();});
 return {el,calls,sent};
}
test('카드 수신 링크는 코드 입력 없이 초대를 확인하고 버튼 클릭 후에만 연결한다',async t=>{
 const page=await render(t,`/?btInvite=${code}&btSpace=family`);
 assert.ok(page.el.textContent.includes('초대한 사람님이'));assert.equal(page.el.querySelectorAll('input').length,0);assert.deepEqual(page.calls.map(c=>c.action),['preview']);
 const accept=[...page.el.querySelectorAll('button')].find(b=>b.textContent.includes('참여 수락하고 연결'));assert.ok(accept);await act(async()=>accept.click());
 assert.deepEqual(page.calls.map(c=>c.action),['preview','accept']);assert.ok(page.el.textContent.includes('BT 홈 family'));assert.ok(!window.location.href.includes(code));
});
test('만료·취소된 초대는 연결 버튼을 비활성화한다',async t=>{
 const page=await render(t,`/?btInvite=${code}&btSpace=family`,true);assert.ok(page.el.textContent.includes('만료'));const accept=[...page.el.querySelectorAll('button')].find(b=>b.textContent.includes('참여 수락하고 연결'));assert.equal(accept.disabled,true);assert.ok(page.calls.every(c=>c.action==='preview'));
});
test('발신 브라우저는 관리자 초대를 서버 검증하고 직접 누를 때만 카카오 SDK 호출',async t=>{
 const page=await render(t,`/?btShare=${code}&btSpace=couple`);assert.deepEqual(page.calls.map(c=>c.action),['inspect']);assert.equal(page.sent.length,0);
 const send=[...page.el.querySelectorAll('button')].find(b=>b.textContent.includes('카카오톡으로 초대 카드 보내기'));assert.ok(send);await act(async()=>send.click());assert.equal(page.sent.length,1);assert.equal(page.sent[0].name,'내 이름');assert.equal(page.sent[0].token,code);assert.ok(page.calls.every(c=>c.action!=='accept'));
});
