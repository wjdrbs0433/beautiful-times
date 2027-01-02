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
const {emptyPairRoom,pairView,mergePairRoom,issueFamilyInvitation,familyInvitationDetails,acceptFamilyInvitation}=load('../src/dev/pairRoom.ts',{'../model':model,'../cloud/document':documents,'./pairIdentity':identity});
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

test('커플로 연결해도 가족 글·사진·일정은 각 계정별로 분리하고 커플 기록만 공유한다',()=>{
 let room=emptyPairRoom();const beforeA=pairView(room,a),beforeB=pairView(room,b);
 const photo=(id)=>({id,space:'family',uri:'data:image/jpeg;base64,AAA=',caption:id,date:'2026-12-31',bytes:10,quality:'high'});
 const plan=id=>({id,space:'family',title:id,date:'2026-12-31',stops:[]});
 room=mergePairRoom(room,beforeA,{...beforeA,entries:[{...entry('family-a'),space:'family'},entry('couple-a')],photos:[photo('photo-a')],plans:[plan('plan-a')]},a);
 room=mergePairRoom(room,beforeB,{...beforeB,entries:[{...entry('family-b'),space:'family'},entry('couple-b')],photos:[photo('photo-b')],plans:[plan('plan-b')]},b);
 const viewA=pairView(room,a),viewB=pairView(room,b);
 assert.deepEqual(viewA.entries.filter(e=>e.space==='family').map(e=>e.id),['family-a']);
 assert.deepEqual(viewB.entries.filter(e=>e.space==='family').map(e=>e.id),['family-b']);
 assert.deepEqual(viewA.entries.filter(e=>e.space==='couple').map(e=>e.id),['couple-a','couple-b']);
 assert.deepEqual(viewB.entries.filter(e=>e.space==='couple').map(e=>e.id),['couple-a','couple-b']);
 assert.deepEqual(viewA.photos.map(p=>p.id),['photo-a']);assert.deepEqual(viewB.photos.map(p=>p.id),['photo-b']);
 assert.deepEqual(viewA.plans.map(p=>p.id),['plan-a']);assert.deepEqual(viewB.plans.map(p=>p.id),['plan-b']);
 assert.equal(room.state.photos.length,2,'기존 사진을 삭제하지 않고 표시 범위만 분리');
});
test('가족의 배경·기준일은 별도 저장하고 커플 배경·기준일은 계속 공유한다',()=>{
 let room=emptyPairRoom();const beforeA=pairView(room,a),beforeB=pairView(room,b);
 room=mergePairRoom(room,beforeA,{...beforeA,covers:{family:'family-a',couple:'couple-cover'},anniversaries:{family:'2000-01-01',couple:'2020-01-01'}},a);
 const firstRevision=room.revision;
 room=mergePairRoom(room,beforeB,{...beforeB,covers:{family:'family-b'},anniversaries:{family:'2010-02-02'}},b);
 assert.ok(room.revision>firstRevision,'가족 설정만 바뀌어도 저장 버전 증가');
 assert.equal(pairView(room,a).covers.family,'family-a');assert.equal(pairView(room,b).covers.family,'family-b');
 assert.equal(pairView(room,a).anniversaries.family,'2000-01-01');assert.equal(pairView(room,b).anniversaries.family,'2010-02-02');
 assert.equal(pairView(room,b).covers.couple,'couple-cover');assert.equal(pairView(room,b).anniversaries.couple,'2020-01-01');
 const view=pairView(room,a);room=mergePairRoom(room,view,{...view,covers:{couple:'couple-cover'},anniversaries:{couple:'2020-01-01'}},a);
 assert.equal(pairView(room,a).covers.family,undefined);assert.equal(pairView(room,b).covers.family,'family-b');
});
test('상대 가족 일정 접근과 가족 기록을 커플 공간으로 옮기는 시도를 거절한다',()=>{
 const before=pairView(emptyPairRoom(),a),plan={id:'family-plan',space:'family',title:'내 가족 일정',date:'2026-12-31',stops:[]};
 const room=mergePairRoom(emptyPairRoom(),before,{...before,plans:[plan]},a),own=pairView(room,a),other=pairView(room,b);
 assert.throws(()=>mergePairRoom(room,other,{...other,plans:[{...plan,title:'몰래 변경'}]},b));
 assert.throws(()=>mergePairRoom(room,own,{...own,plans:[{...own.plans[0],space:'couple'}]},a));
});
test('이전 테스트 가족 기록과 작성자 불명 설정은 삭제하지 않으며 연인의 가족 공간으로 노출하지 않는다',()=>{
 const room=emptyPairRoom();room.state.covers.family='legacy-family-cover';room.state.anniversaries.family='1990-01-01';room.state.entries=[{...entry('old-family'),space:'family',authorId:a}];
 assert.equal(pairView(room,b).entries.length,0);assert.equal(pairView(room,b).covers.family,undefined);assert.equal(pairView(room,b).anniversaries.family,undefined);
 const view=pairView(room,a);const next=mergePairRoom(room,view,{...view,entries:[...view.entries,entry('new-couple')]},a);
 assert.equal(next.state.entries.find(e=>e.id==='old-family').authorId,a);assert.equal(next.state.covers.family,'legacy-family-cover');
});

test('가족 초대는 자동 연결하지 않고 미리보기 후 수락해야 별도 가족에 참여한다',()=>{
 const now=100000,code='family-invite-1234567890';
 const sent=issueFamilyInvitation(emptyPairRoom(),a,code,'family-1',now);
 assert.equal(pairView(sent.room,a).familyConnection.adminId,a);
 assert.equal(pairView(sent.room,b).familyConnection,undefined);
 const preview=familyInvitationDetails(sent.room,b,code,now+1);assert.equal(preview.inviterName,'테스트001');assert.equal(preview.familyId,'family-1');
 assert.equal(pairView(sent.room,b).familyConnection,undefined,'초대 확인만으로는 연결하지 않음');
 const joined=acceptFamilyInvitation(sent.room,b,code,now+2);
 assert.deepEqual(pairView(joined,a).familyConnection.members,[a,b]);assert.equal(pairView(joined,b).familyConnection.id,'family-1');
 assert.throws(()=>acceptFamilyInvitation(joined,b,code,now+3));
});
test('본인 초대·만료·재사용·다른 가족 참여·정원 초과를 검사하며 새 초대는 이전 코드를 무효화한다',()=>{
 const now=100000,code='family-invite-1234567890';let sent=issueFamilyInvitation(emptyPairRoom(),a,code,'family-1',now);
 assert.throws(()=>familyInvitationDetails(sent.room,a,code,now));assert.throws(()=>familyInvitationDetails(sent.room,b,code,now+86400000));
 const renewed=issueFamilyInvitation(sent.room,a,'family-invite-abcdefghij','ignored-family-id',now+1);
 assert.throws(()=>familyInvitationDetails(renewed.room,b,code,now+2));
 assert.equal(familyInvitationDetails(renewed.room,b,'family-invite-abcdefghij',now+2).familyId,'family-1');
 const full=structuredClone(sent.room);full.families['family-1'].members=[a,'member-3','member-4','member-5','member-6'];assert.throws(()=>acceptFamilyInvitation(full,b,code,now+2));
 const other=issueFamilyInvitation(sent.room,b,'family-invite-other-code','family-2',now+1).room;assert.throws(()=>acceptFamilyInvitation(other,b,code,now+2));
 const joined=acceptFamilyInvitation(sent.room,b,code,now+2);assert.throws(()=>issueFamilyInvitation(joined,b,'family-invite-not-admin','family-3',now+3));
});
test('가족 연결 전 기록은 자동 공유하지 않고 연결 후 새 가족 기록과 설정만 공유한다',()=>{
 const now=100000,base=pairView(emptyPairRoom(),a);
 let room=mergePairRoom(emptyPairRoom(),base,{...base,entries:[{...entry('personal-a'),space:'family'}]},a);
 const beforeB=pairView(room,b);room=mergePairRoom(room,beforeB,{...beforeB,entries:[{...entry('personal-b'),space:'family'}]},b);
 room=issueFamilyInvitation(room,a,'family-invite-1234567890','family-1',now).room;room=acceptFamilyInvitation(room,b,'family-invite-1234567890',now+1);
 assert.deepEqual(pairView(room,b).entries.map(e=>e.id),['personal-b']);
 const own=pairView(room,a);room=mergePairRoom(room,own,{...own,entries:[...own.entries,{...entry('shared-family'),space:'family'},{...entry('private-family','초안','private'),space:'family'}],covers:{family:'shared-cover'},anniversaries:{family:'2020-01-01'}},a);
 const guest=pairView(room,b);assert.deepEqual(guest.entries.map(e=>e.id),['personal-b','shared-family']);assert.equal(guest.entries[1].familyId,'family-1');
 assert.equal(guest.covers.family,'shared-cover');assert.equal(guest.anniversaries.family,'2020-01-01');
 room=mergePairRoom(room,guest,{...guest,entries:[...guest.entries,{...entry('family-reply'),space:'family'}]},b);
 assert.ok(pairView(room,a).entries.some(e=>e.id==='family-reply'));assert.ok(!pairView(room,a).entries.some(e=>e.id==='personal-b'));
});

test('가족 관리자 내보내기·초대 취소·이전·나가기와 해제 후 기록 접근 차단',()=>{
 const {changeFamilyMembership}=load('../src/dev/pairRoom.ts',{'../model':model,'../cloud/document':documents,'./pairIdentity':identity});
 let room=issueFamilyInvitation(emptyPairRoom(),a,'disconnect-test-123456','family-disconnect').room;
 room=acceptFamilyInvitation(room,b,'disconnect-test-123456');
 const before=pairView(room,a);
 room=mergePairRoom(room,before,{...before,entries:[{...entry('family-record'),space:'family'}]},a);
 assert.equal(pairView(room,b).entries.length,1);
 assert.throws(()=>changeFamilyMembership(room,b,'remove',a));assert.throws(()=>changeFamilyMembership(room,a,'leave'));
 const removed=changeFamilyMembership(room,a,'remove',b);
 assert.equal(pairView(removed,b).familyConnection,undefined);assert.equal(pairView(removed,b).entries.length,0);
 assert.throws(()=>mergePairRoom(removed,pairView(room,b),{...pairView(room,b),entries:[{...pairView(room,b).entries[0],body:'수정'}]},b));
 room=changeFamilyMembership(room,a,'transfer',b);room=changeFamilyMembership(room,a,'leave');assert.equal(pairView(room,a).familyConnection,undefined);assert.equal(pairView(room,b).familyConnection.adminId,b);
});
