import type { Space } from '../model';
export const PENDING_INVITE_KEY='bt.pending-invite.v1';
export function parseInvite(value: string): {code:string;kind:Space}|null {
 try {
  const url=new URL(value); const code=url.searchParams.get('btInvite'), kind=url.searchParams.get('btSpace');
  if(!code||!/^[a-f0-9-]{72}$/.test(code)||!['couple','family'].includes(kind??''))return null;
  return {code,kind:kind as Space};
 }catch{return null;}
}
export function inviteUrl(base: string, code: string, kind: Space) {
 if(!/^[a-f0-9-]{72}$/.test(code))throw Error('초대코드를 확인해 주세요.');
 if(!base)return '';
 const url=new URL(base);
 if(url.protocol!=='https:'||url.username||url.password||['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('공개 HTTPS 웹 주소가 필요해요.');
 url.search='';url.hash='';url.searchParams.set('btInvite',code);url.searchParams.set('btSpace',kind);return url.toString();
}
export const PENDING_SHARE_KEY='bt.pending-share.v1';
export type PendingInvitation={code:string;kind:Space};
export function readPendingInvite(raw:string|null):PendingInvitation|null {
 if(!raw)return null;
 try{const value=JSON.parse(raw);return typeof value.code==='string'&&/^[a-f0-9-]{72}$/.test(value.code)&&['couple','family'].includes(value.kind)?{code:value.code,kind:value.kind}:null;}catch{return null;}
}
export function parseShare(value:string):PendingInvitation|null {
 try{const url=new URL(value);const code=url.searchParams.get('btShare');return readPendingInvite(JSON.stringify({code,kind:url.searchParams.get('btSpace')}));}catch{return null;}
}
