import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<html><body></body></html>'),old=new Map();
for(const [key,value]of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,IS_REACT_ACT_ENVIRONMENT:true})){
 old.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
}
after(()=>{dom.window.close();for(const [key,value]of old){if(value)Object.defineProperty(globalThis,key,value);else delete globalThis[key];}});
const {createRoot}=await import('react-dom/client'),require=createRequire(import.meta.url);
const primitive=tag=>function Primitive({children,onPress,disabled,accessibilityLabel}){return React.createElement(tag,{onClick:onPress,disabled,'aria-label':accessibilityLabel},children);};
const native={View:primitive('div'),Text:primitive('span'),Pressable:primitive('button'),Image:({source,accessibilityLabel,onError})=>React.createElement('img',{src:source.uri,'aria-label':accessibilityLabel,onError}),StyleSheet:{create:v=>v}};
function load(path,deps={}){
 const module={exports:{}},code=ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 new Function('require','module','exports',code)(name=>name in deps?deps[name]:name==='react-native'?native:name==='@expo/vector-icons'?{Ionicons:({name})=>React.createElement('span',{'data-icon':name})}:require(name),module,module.exports);return module.exports.default;
}
const Avatar=load('../src/components/ProfileAvatar.tsx');
const Card=load('../src/components/ConnectedProfiles.tsx',{'./ProfileAvatar':Avatar,'../dev/pairIdentity':{pairName:id=>id.endsWith('test002')?'테스트002':'테스트001'}});
function mount(t){const container=document.createElement('div');document.body.append(container);const root=createRoot(container);t.after(()=>{act(()=>root.unmount());container.remove();});return {container,render:element=>act(()=>root.render(element))};}
test('연결 카드에는 두 프로필과 하트가 표시되며 내 프로필만 설정 버튼으로 동작한다',t=>{
 const {container,render}=mount(t);let edits=0;
 render(React.createElement(Card,{profiles:{'dev-pair-test001':{avatarUri:'data:image/jpeg;base64,AAA='},'dev-pair-test002':{avatarUri:'data:image/jpeg;base64,BBB='}},userId:'dev-pair-test002',onEdit:()=>edits++}));
 assert.equal(container.querySelectorAll('img').length,2);assert.ok(container.querySelector('[data-icon="heart"]'));
 const buttons=[...container.querySelectorAll('button')];assert.equal(buttons[0].disabled,false);assert.equal(buttons[1].disabled,true);act(()=>buttons[0].click());assert.equal(edits,1);
 assert.ok(container.textContent.includes('테스트001'));assert.ok(container.textContent.includes('테스트002'));
});
test('사진이 없거나 이미지 로딩에 실패하면 기본 프로필로 표시하고 새 사진은 다시 불러온다',t=>{
 const {container,render}=mount(t);render(React.createElement(Avatar,{label:'프로필'}));assert.equal(container.querySelector('img'),null);
 render(React.createElement(Avatar,{label:'프로필',uri:'data:image/jpeg;base64,AAA='}));act(()=>container.querySelector('img').dispatchEvent(new window.Event('error')));assert.equal(container.querySelector('img'),null);
 render(React.createElement(Avatar,{label:'프로필',uri:'data:image/jpeg;base64,BBB='}));assert.ok(container.querySelector('img'));
});
test('어느 계정으로 접속하든 내 프로필과 설정 버튼은 왼쪽, 상대 프로필은 오른쪽에 표시된다',t=>{
 const {container,render}=mount(t);
 const profiles={'dev-pair-test001':{avatarUri:'data:image/jpeg;base64,AAA='},'dev-pair-test002':{avatarUri:'data:image/jpeg;base64,BBB='}};
 for(const userId of Object.keys(profiles)){
  render(React.createElement(Card,{profiles,userId,onEdit:()=>{}}));
  const buttons=[...container.querySelectorAll('button')],images=[...container.querySelectorAll('img')];
  assert.equal(buttons[0].disabled,false);assert.equal(buttons[1].disabled,true);
  assert.equal(buttons[0].getAttribute('aria-label'),'내 프로필 사진 설정');
  assert.equal(images[0].getAttribute('src'),profiles[userId].avatarUri);
  assert.notEqual(images[1].getAttribute('src'),profiles[userId].avatarUri);
 }
});
