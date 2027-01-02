import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import * as callbacks from '../src/auth/callback.ts';
import * as invites from '../src/connections/invite.ts';
const require=createRequire(import.meta.url);
const compile=path=>ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
function load(path,deps,dev){const module={exports:{}};new Function('__DEV__','require','module','exports',compile(path))(dev,name=>name in deps?deps[name]:require(name),module,module.exports);return module.exports;}
const dev=load('../src/auth/localTest.ts',{},true),release=load('../src/auth/localTest.ts',{},false);
const pairIdentity=load('../src/dev/pairIdentity.ts',{},true);
test('테스트001은 개발 버전의 UI 신원이며 배포 버전에서는 생성할 수 없다',()=>{
 const user=dev.localTestUser();assert.equal(user.user_metadata.name,'테스트001');assert.deepEqual(user.identities,[]);assert.equal(user.aud,'local-test');
 assert.equal(dev.isLocalTestUserId(user.id),true);assert.equal(release.isLocalTestUserId(user.id),false);assert.throws(()=>release.localTestUser());
 assert.throws(()=>callbacks.accountStorageKey(user.id),'실제 인증 계정 저장 키에는 사용 불가');
});
function localStorageModule(identity,values){
 const storage={getItem:async key=>values.get(key)??null,setItem:async(key,value)=>{values.set(key,value);}};
 let serverCalls=0;const forbidden=()=>{serverCalls++;throw Error('테스트 데이터는 서버에 접근하면 안 됨');};
 const api=load('../src/storage.ts',{
  './auth/callback':callbacks,'./auth/localTest':identity,
  './dev/pairIdentity':{isPairTestUserId:()=>false},'./dev/pairStore':{},
  '@react-native-async-storage/async-storage':storage,
  './model':{initialState:{version:1,onboarded:false,anniversaries:{},plans:[],photos:[],entries:[]}},
  './cloud/document':{},'./cloud/coverCleanup':{},
  './cloud/repository':{accountClient:forbidden,fetchAccount:forbidden,prepareDocument:forbidden,writeAccount:forbidden,hydrateDocument:forbidden,cleanupCovers:forbidden},
 },true);return {api,serverCalls:()=>serverCalls};
}
test('테스트 기록은 재실행 후 복원되며 실제 계정 기록과 서버를 건드리지 않는다',async()=>{
 const realKey=callbacks.accountStorageKey('11111111-1111-4111-8111-111111111111'),values=new Map([[realKey,'original-real-record']]);
 const {api,serverCalls}=localStorageModule(dev,values);const state=await api.loadState(dev.LOCAL_TEST_ID);
 const next={...state,onboarded:true,covers:{couple:'file:///test.jpg'},entries:[{id:'test-entry',title:'테스트 글'}]};
 await api.saveState(next,dev.LOCAL_TEST_ID);await api.syncNow(dev.LOCAL_TEST_ID);
 const reopened=localStorageModule(dev,values);assert.deepEqual(await reopened.api.loadState(dev.LOCAL_TEST_ID),next);
 assert.equal(api.cloudStatus(dev.LOCAL_TEST_ID).phase,'local-test');assert.equal(values.get(realKey),'original-real-record');assert.equal(serverCalls(),0);assert.equal(reopened.serverCalls(),0);
 assert.deepEqual([...values.keys()].sort(),[realKey,dev.LOCAL_TEST_RECORDS_KEY].sort());
});
test('배포 버전은 남아 있는 개발용 기록 ID로 로드하거나 저장할 수 없다',async()=>{
 const values=new Map([[dev.LOCAL_TEST_RECORDS_KEY,'test']]),{api}=localStorageModule(release,values);
 await assert.rejects(()=>api.loadState(dev.LOCAL_TEST_ID));assert.throws(()=>api.saveState({},dev.LOCAL_TEST_ID));assert.equal(values.size,1);
});
const dom=new JSDOM('<html><body></body></html>',{url:'http://localhost/',pretendToBeVisual:true}),originals=new Map();
for(const [key,value] of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,IS_REACT_ACT_ENVIRONMENT:true})){
 originals.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
}
after(()=>{dom.window.close();for(const [key,value] of originals){if(value)Object.defineProperty(globalThis,key,value);else delete globalThis[key];}});
const {createRoot}=await import('react-dom/client');
const primitive=tag=>function Primitive({children,onPress,disabled,accessibilityRole}){return React.createElement(accessibilityRole==='button'?'button':tag,{onClick:onPress,disabled},children);};
const native={Linking:{addEventListener:()=>({remove(){}})},ActivityIndicator:()=>null,View:primitive('div'),Text:primitive('span'),Pressable:primitive('button'),ScrollView:primitive('div'),StyleSheet:{create:v=>v},Platform:{OS:'web'},AppState:{currentState:'active'}};
async function gate(t,identity,values,flag,pairProfile=null){
 let oauthCalls=0,sessionWrites=0,authCalls=0;
 const auth={getSession:async()=>({data:{session:null},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signInWithOAuth:async()=>{oauthCalls++;throw Error('OAuth must not run');},signOut:async()=>{sessionWrites++;return {error:null};}};
 const {AuthGate}=load('../src/auth/AuthGate.tsx',{
  '../connections/invite':invites,'react-native':native,'react-native-safe-area-context':{SafeAreaView:primitive('div')},'@expo/vector-icons':{Ionicons:()=>null},
  '../cloudConnection':{checkCloudConnection:()=>{throw Error('No network in test mode');}},
  './client':{getAuthClient:async()=>{authCalls++;return {client:{auth},activity:{takeExpired:()=>false,markActive:async()=>{}}};}},
  '../dev/pairIdentity':{pairProfileFromUrl:()=>pairProfile,pairTestUser:pairIdentity.pairTestUser},
  './platform':{openLogin:async()=>{throw Error('No Kakao browser in test mode');}},'./kakao':{},'./callback':callbacks,'./localTest':identity,
  '@react-native-async-storage/async-storage':{getItem:async key=>values.get(key)??null,setItem:async(key,value)=>{values.set(key,value);},removeItem:async key=>{values.delete(key);}},
 },flag);
 const container=document.createElement('div');document.body.append(container);const root=createRoot(container);
 const render=()=>root.render(React.createElement(AuthGate,null,(user,logout)=>React.createElement('div',null,user.user_metadata.name,React.createElement('button',{onClick:()=>{void logout();}},'테스트 로그아웃'))));
 await act(async()=>{render();});t.after(()=>{act(()=>root.unmount());container.remove();});
 return {container,counts:()=>({oauthCalls,sessionWrites}),authCalls:()=>authCalls};
}
test('개발용 진입·재시작·로그아웃에서 실제 OAuth나 Supabase 세션을 만들지 않는다',async t=>{
 const values=new Map(),first=await gate(t,dev,values,true);
 const button=[...first.container.querySelectorAll('button')].find(b=>b.textContent.includes('테스트001로 시작하기'));assert.ok(button);
 await act(async()=>button.click());assert.ok(first.container.textContent.includes('테스트001'));assert.equal(values.get(dev.LOCAL_TEST_SESSION_KEY),'test001');
 const restarted=await gate(t,dev,values,true);assert.ok(restarted.container.textContent.includes('테스트 로그아웃'));
 await act(async()=>restarted.container.querySelector('button').click());assert.equal(values.has(dev.LOCAL_TEST_SESSION_KEY),false);assert.ok(restarted.container.textContent.includes('카카오로 시작하기'));
 assert.deepEqual(first.counts(),{oauthCalls:0,sessionWrites:0});assert.deepEqual(restarted.counts(),{oauthCalls:0,sessionWrites:0});
});
test('배포 로그인 화면은 개발용 세션 표시가 남아 있어도 테스트 로그인을 노출하지 않는다',async t=>{
 const screen=await gate(t,release,new Map([[dev.LOCAL_TEST_SESSION_KEY,'test001']]),false);
 assert.ok(screen.container.textContent.includes('카카오로 시작하기'));assert.ok(!screen.container.textContent.includes('테스트001'));
});

test('두 계정 테스트는 실제 세션을 초기화하거나 로컬 테스트001 세션을 바꾸지 않는다',async t=>{
 const values=new Map([[dev.LOCAL_TEST_SESSION_KEY,'test001']]);
 const first=await gate(t,dev,values,true,'test001');const second=await gate(t,dev,values,true,'test002');
 assert.ok(first.container.textContent.includes('테스트001'));assert.ok(second.container.textContent.includes('테스트002'));
 assert.equal(first.authCalls(),0);assert.equal(second.authCalls(),0);assert.deepEqual([...values],[[dev.LOCAL_TEST_SESSION_KEY,'test001']]);
});
