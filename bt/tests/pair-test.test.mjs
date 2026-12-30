import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as documents from '../src/cloud/document.ts';
import * as model from '../src/model.ts';
function load(path,deps={},dev=true){
 const code=ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const module={exports:{}};new Function('__DEV__','require','module','exports',code)(dev,name=>{if(name in deps)return deps[name];throw Error(name);},module,module.exports);return module.exports;
}
const identity=load('../src/dev/pairIdentity.ts');
const release=load('../src/dev/pairIdentity.ts',{},false);
const {emptyPairRoom,pairView,mergePairRoom}=load('../src/dev/pairRoom.ts',{'../model':model,'../cloud/document':documents,'./pairIdentity':identity});
const a=identity.pairTestUser('test001').id,b=identity.pairTestUser('test002').id;
const entry=(id,body='공유 글',audience='all')=>({id,space:'couple',title:id,body,date:'2026-12-30',audience,kind:'day'});
test('두 신원은 서로 다르며 로컬 개발 URL에서만 활성화되고 배포 버전에서는 차단한다',()=>{
 assert.notEqual(a,b);assert.equal(identity.pairProfileFromUrl('http://127.0.0.1:8081/?btPair=test001'),'test001');
 for(const url of ['https://example.com/?btPair=test001','file:///test?btPair=test001','http://localhost/?btPair=admin'])assert.equal(identity.pairProfileFromUrl(url),null);
 assert.equal(release.pairProfileFromUrl('http://localhost/?btPair=test001'),null);assert.equal(release.isPairTestUserId(a),false);assert.throws(()=>release.pairTestUser('test001'));assert.throws(()=>pairView(emptyPairRoom(),'real-user'));
});
test('같은 시점의 빈 화면에서 두 사람이 각각 작성해도 서로의 글과 사진을 잃지 않는다',()=>{
 let room=emptyPairRoom();const beforeA=pairView(room,a),beforeB=pairView(room,b);
 room=mergePairRoom(room,beforeA,{...beforeA,entries:[entry('a')],photos:[{id:'photo',space:'couple',uri:'data:image/jpeg;base64,example',caption:'사진',date:'2026-12-30',bytes:10,quality:'high'}]},a);
 room=mergePairRoom(room,beforeB,{...beforeB,entries:[entry('b')]},b);
 assert.deepEqual(pairView(room,b).entries.map(e=>e.id),['a','b']);assert.equal(pairView(room,b).photos[0].uri,'data:image/jpeg;base64,example');
 assert.equal(pairView(room,a).entries[1].authorId,b);
});
test('나만 보는 초안은 상대에게 숨겨지고 상대가 저장해도 유지되며 공개 전환을 반영한다',()=>{
 let room=emptyPairRoom(),before=pairView(room,a);
 room=mergePairRoom(room,before,{...before,entries:[entry('private','비밀','private')]},a);
 assert.equal(pairView(room,b).entries.length,0);
 const other=pairView(room,b);room=mergePairRoom(room,other,{...other,entries:[entry('reply')]},b);
 assert.equal(pairView(room,a).entries.find(e=>e.id==='private').body,'비밀');
 before=pairView(room,a);room=mergePairRoom(room,before,{...before,entries:before.entries.map(e=>({...e,audience:'all'}))},a);
 assert.equal(pairView(room,b).entries.length,2);
 before=pairView(room,a);room=mergePairRoom(room,before,{...before,entries:before.entries.map(e=>e.id==='private'?{...e,audience:'private'}:e)},a);
 assert.equal(pairView(room,b).entries.length,1);
});
test('상대방의 글 수정·삭제와 숨겨진 초안의 ID를 이용한 덮어쓰기를 거절한다',()=>{
 const before=pairView(emptyPairRoom(),a);const room=mergePairRoom(emptyPairRoom(),before,{...before,entries:[entry('a'),entry('secret','숨김','private')]},a);
 const view=pairView(room,b);
 assert.throws(()=>mergePairRoom(room,view,{...view,entries:[]},b));
 assert.throws(()=>mergePairRoom(room,view,{...view,entries:[{...view.entries[0],body:'changed'}]},b));
 assert.throws(()=>mergePairRoom(room,view,{...view,entries:[...view.entries,entry('secret')]},b));
});
test('두 화면에서 같은 일정을 동시에 고치면 충돌을 알리고 먼저 저장한 변경을 유지한다',()=>{
 const before=pairView(emptyPairRoom(),a),plan={id:'plan',space:'couple',title:'여행',date:'2026-12-30',stops:[]};
 let room=mergePairRoom(emptyPairRoom(),before,{...before,plans:[plan]},a);
 const baseA=pairView(room,a),baseB=pairView(room,b);
 room=mergePairRoom(room,baseA,{...baseA,plans:[{...baseA.plans[0],title:'A 변경'}]},a);
 assert.throws(()=>mergePairRoom(room,baseB,{...baseB,plans:[{...baseB.plans[0],title:'B 변경'}]},b));assert.equal(room.state.plans[0].title,'A 변경');
});
test('권한은 작성자 ID로 고정되고 배경·기준일 변경이 상대 화면에 보인다',()=>{
 const before=pairView(emptyPairRoom(),a);
 const room=mergePairRoom(emptyPairRoom(),before,{...before,entries:[{...entry('a'),authorId:b}],anniversaries:{couple:'2020-01-01'},covers:{couple:'data:image/jpeg;base64,sample'}},a);
 assert.equal(room.state.entries[0].authorId,a);assert.equal(identity.canEditPairRecord(b,room.state.entries[0]),false);
 assert.equal(pairView(room,b).anniversaries.couple,'2020-01-01');assert.equal(pairView(room,b).covers.couple,'data:image/jpeg;base64,sample');
});

test('각자 프로필을 동시에 저장해도 서로 덮어쓰지 않고 변경·기본 복원은 본인 사진에만 적용된다',()=>{
 const empty=emptyPairRoom(),viewA=pairView(empty,a),viewB=pairView(empty,b);
 let room=mergePairRoom(empty,viewA,{...viewA,profiles:{[a]:{avatarUri:'data:image/jpeg;base64,AAA='}}},a);
 room=mergePairRoom(room,viewB,{...viewB,profiles:{[b]:{avatarUri:'data:image/jpeg;base64,BBB='}}},b);
 assert.equal(pairView(room,b).profiles[a].avatarUri,'data:image/jpeg;base64,AAA=');
 assert.equal(pairView(room,a).profiles[b].avatarUri,'data:image/jpeg;base64,BBB=');
 let before=pairView(room,a);room=mergePairRoom(room,before,{...before,profiles:{...before.profiles,[a]:{avatarUri:'data:image/jpeg;base64,CCC='}}},a);
 assert.equal(room.state.profiles[b].avatarUri,'data:image/jpeg;base64,BBB=');
 before=pairView(room,a);const profiles={...before.profiles};delete profiles[a];room=mergePairRoom(room,before,{...before,profiles},a);
 assert.equal(room.state.profiles[a],undefined);assert.equal(room.state.profiles[b].avatarUri,'data:image/jpeg;base64,BBB=');
 before=pairView(room,b);room=mergePairRoom(room,before,{...before,profiles:undefined},b);assert.equal(room.state.profiles,undefined);
});
test('상대 프로필 변경과 외부 주소·과대 이미지 저장을 차단하고 이전 기록 형식은 유지한다',()=>{
 const empty=emptyPairRoom(),before=pairView(empty,a);
 assert.equal(before.profiles,undefined);
 assert.throws(()=>mergePairRoom(empty,before,{...before,profiles:{[b]:{avatarUri:'data:image/jpeg;base64,AAA='}}},a));
 for(const avatarUri of ['https://example.com/photo.jpg','data:image/jpeg;base64,'+'A'.repeat(500000)])assert.throws(()=>mergePairRoom(empty,before,{...before,profiles:{[a]:{avatarUri}}},a));
 const room=mergePairRoom(empty,before,{...before,entries:[entry('unchanged')]},a);assert.equal(room.state.entries.length,1);assert.equal(room.state.profiles,undefined);
});
