import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<html><body></body></html>'),old=new Map();
for(const [key,value] of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,IS_REACT_ACT_ENVIRONMENT:true})){
 old.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
}
after(()=>{dom.window.close();for(const [key,value]of old){if(value)Object.defineProperty(globalThis,key,value);else delete globalThis[key];}});
const {createRoot}=await import('react-dom/client');let props;
const primitive=tag=>function Primitive({children,onPress}){return React.createElement(tag,{onClick:onPress},children);};
const native={FlatList:p=>{props=p;return React.createElement('div',null,p.ListHeaderComponent,...p.data.map(item=>React.createElement(React.Fragment,{key:item.id},p.renderItem({item}))),p.ListFooterComponent);},View:primitive('div'),Text:primitive('span'),Pressable:primitive('button'),Image:()=>null,StyleSheet:{create:v=>v}};
const require=createRequire(import.meta.url),module={exports:{}};
const code=ts.transpileModule(readFileSync(new URL('../src/components/AlbumList.tsx',import.meta.url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
new Function('require','module','exports',code)(name=>name==='react-native'?native:require(name),module,module.exports);
test('64장 앨범은 20→40→60→64장 순서로 추가하고 공간 변경 시 초기화한다',t=>{
 const photos=Array.from({length:64},(_,i)=>({id:String(i),uri:`file:///${i}.jpg`,date:'2026-12-30',caption:String(i)}));
 const container=document.createElement('div');document.body.append(container);const root=createRoot(container);let selected;
 const render=key=>act(()=>root.render(React.createElement(module.exports.default,{key,photos,header:null,onSelect:p=>{selected=p;}})));
 t.after(()=>{act(()=>root.unmount());container.remove();});render('family');assert.equal(props.data.length,20);
 assert.equal(props.numColumns,2);assert.equal(props.initialNumToRender,4);
 for(const count of [40,60,64]){act(()=>props.onEndReached());assert.equal(props.data.length,count);}
 assert.equal(props.onEndReached,undefined);act(()=>container.querySelector('button').click());assert.equal(selected,photos[0]);
 render('couple');assert.equal(props.data.length,20);
});
