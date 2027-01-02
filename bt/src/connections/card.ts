import type {Space} from '../model';
import {inviteUrl} from './invite';
export function invitationCard(base:string,code:string,kind:Space,name:string) {
 const url=inviteUrl(base,code,kind);
 if(!url)throw Error('카카오 초대 카드는 공개 HTTPS 주소 설정 후 사용할 수 있어요.');
 const sender=name.replace(/[\r\n\t\u0000-\u001f]/g,' ').trim().slice(0,30)||'BT 사용자';
 return {objectType:'text' as const,text:`💌 ${sender}님이 BT ${kind==='family'?'가족':'커플'} 공간에 초대했어요.\n\n소중한 순간을 함께 기록해요.\n24시간 안에 초대를 확인하고 참여를 수락해 주세요.`,link:{webUrl:url,mobileWebUrl:url},buttonTitle:'초대 확인하기'};
}
