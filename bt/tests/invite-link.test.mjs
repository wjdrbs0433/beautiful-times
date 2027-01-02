import test from 'node:test';
import assert from 'node:assert/strict';
import {inviteUrl,parseInvite} from '../src/connections/invite.ts';
const code='11111111-1111-4111-8111-11111111111122222222-2222-4222-8222-222222222222';
test('초대 링크 파싱과 종류 보존·불완전한 초대 거절',()=>{
 assert.equal(inviteUrl('',code,'family'),'');
 const link=inviteUrl('https://bt.example/?old=value#fragment',code,'family');
 assert.deepEqual(parseInvite(link),{kind:'family',code});assert.ok(!link.includes('old='));assert.ok(!link.includes('#'));
 for(const base of ['http://bt.example','https://localhost','https://127.0.0.1','https://user:pass@bt.example'])assert.throws(()=>inviteUrl(base,code,'family'));
 for(const link of ['x','https://bt.example/?btInvite=bad&btSpace=family',`https://bt.example/?btInvite=${code}&btSpace=admin`])assert.equal(parseInvite(link),null);
});
