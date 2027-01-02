import React, {useCallback,useEffect,useState} from 'react';
import {Alert,Platform,Pressable,Text,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {Space} from '../model';
import {connectionRequest,type Connection,type Invitation,type Preview} from '../connections/api';
import {parseInvite,PENDING_INVITE_KEY} from '../connections/invite';
import {shareInvitation} from '../connections/share';
import {prepareKakaoShare} from '../connections/kakaoSdk';
import FieldInput from './FieldInput';
import InvitationCardPreview from './InvitationCardPreview';
export default function ConnectionPanel({userId,kind,onChange}:{userId:string;kind:Space;onChange:(connection:Connection|null)=>void}) {
 const [group,setGroup]=useState<Connection|null>(null),[code,setCode]=useState(''),[sent,setSent]=useState<Invitation>(),[preview,setPreview]=useState<Preview>();
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[loaded,setLoaded]=useState(false);
 const refresh=useCallback(async()=>{const next=await connectionRequest<Connection|null>(userId,kind,'list');setGroup(next);onChange(next);setLoaded(true);return next;},[userId,kind,onChange]);
 useEffect(()=>{let active=true; const pull=()=>{void connectionRequest<Connection|null>(userId,kind,'list').then(next=>{if(active){setGroup(next);onChange(next);setLoaded(true);}}).catch(e=>{if(active)setMessage(e.message);});};pull();const timer=setInterval(pull,5000);return()=>{active=false;clearInterval(timer);};},[userId,kind,onChange]);
 useEffect(()=>{void AsyncStorage.getItem(PENDING_INVITE_KEY).then(raw=>{if(!raw)return;try{const value=JSON.parse(raw);if(value.kind===kind)setCode(value.code);}catch{}});},[kind]);
 async function run(task:()=>Promise<void>){if(busy)return;setBusy(true);setMessage('');try{await task();}catch(e){setMessage(e instanceof Error?e.message:'다시 시도해 주세요.');}finally{setBusy(false);}}
 function confirm(label:string,action:()=>Promise<void>){const text=`${label}\n연결만 해제하며 저장된 개인 기록은 삭제하지 않습니다.`;if(Platform.OS==='web'){if(window.confirm(text))void run(action);}else Alert.alert(label,text,[{text:'취소',style:'cancel'},{text:'확인',style:'destructive',onPress:()=>{void run(action);}}]);}
 const button=(label:string,fn:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={busy||disabled} onPress={fn} style={{padding:14,marginVertical:5,borderRadius:8,backgroundColor:'#eef1ea',opacity:busy||disabled?0.5:1}}><Text style={{color:'#333833'}}>{label}</Text></Pressable>;
 useEffect(()=>{if(Platform.OS==='web')void prepareKakaoShare(process.env.EXPO_PUBLIC_KAKAO_JS_KEY??'').catch(()=>{});},[]);
 const admin=group?.adminId===userId;
 return <View style={{gap:10}}>
  <Text style={{fontSize:20,fontWeight:'600'}}>{group?group.name:`${kind==='family'?'가족':'커플'} 연결하기`}</Text>
  <Text>초대 확인 후 참여를 수락해야 연결됩니다. 커플과 가족은 따로 연결해요.</Text>
  {group?.members.map(member=><View key={member.id} style={{padding:10,borderWidth:1,borderColor:'#e4e7e0'}}>
   <Text>{member.name}{member.id===userId?' · 나':''}{member.id===group.adminId?' · 관리자':''}</Text>
   {admin&&member.id!==userId&&<>
    {button(`${member.name} 연결 끊기`,()=>confirm(`${member.name}님과 연결을 끊을까요?`,async()=>{await connectionRequest(userId,kind,'remove','',member.id);setSent(undefined);await refresh();}))}
    {kind==='family'&&button(`${member.name}에게 관리자 이전`,()=>confirm('관리자 권한을 이전할까요?',async()=>{await connectionRequest(userId,kind,'transfer','',member.id);setSent(undefined);await refresh();}))}
   </>}
  </View>)}
  {loaded&&(!group||admin)&&button('새 초대 만들기',()=>{void run(async()=>{setSent(await connectionRequest<Invitation>(userId,kind,'create'));await refresh();});},!!group&&group.members.length>=(kind==='couple'?2:5))}
  {sent&&<>
   <InvitationCardPreview name={group?.members.find(member=>member.id===userId)?.name??'BT 사용자'} kind={kind} /><Text>유효기간: {new Date(sent.expiresAt).toLocaleString()} · 1회 사용</Text>
   {button('카카오톡 초대 카드 보내기',()=>{void run(async()=>{await shareInvitation(sent.code,kind,group?.members.find(member=>member.id===userId)?.name??'BT 사용자');setMessage('카카오톡에서 보낼 상대를 선택해 주세요. 실제 전송과 상대의 참여 수락은 별개입니다.');});})}
  </>}
  {admin&&button('미사용 초대 모두 취소',()=>confirm('미사용 초대를 취소할까요?',async()=>{await connectionRequest(userId,kind,'revoke');setSent(undefined);setMessage('미사용 초대를 취소했어요.');}))}
  {loaded&&!group&&<>
   <FieldInput label="초대코드 또는 초대 링크" value={code} onChange={value=>{setCode(value);setPreview(undefined);}} placeholder="받은 초대를 붙여 넣어 주세요" />
   {button('초대 확인',()=>{void run(async()=>{const invite=parseInvite(code);if(invite&&invite.kind!==kind)throw Error('다른 종류의 공간 초대예요. 해당 공간에서 입력해 주세요.');const token=invite?.code??code.trim();setCode(token);setPreview(await connectionRequest<Preview>(userId,kind,'preview',token));});},!code.trim())}
   {preview&&<><Text>‘{preview.name}’에 참여할까요? 기존 개인 기록은 자동으로 공유되지 않습니다.</Text>
    {button('참여 수락',()=>{void run(async()=>{await connectionRequest(userId,kind,'accept',code.trim());await AsyncStorage.removeItem(PENDING_INVITE_KEY);setPreview(undefined);setCode('');await refresh();setMessage('연결했어요.');});})}</>}
  </>}
  {group&&button(kind==='couple'?'커플 연결 해제':'가족 나가기',()=>confirm('이 공간에서 나갈까요?',async()=>{await connectionRequest(userId,kind,'leave');setSent(undefined);await refresh();}))}
  {group&&admin&&kind==='family'&&group.members.length>1&&<Text>관리자는 다른 구성원에게 권한을 이전한 후 나갈 수 있어요.</Text>}
  <Text style={{fontSize:12,color:'#777'}}>연결 상태는 서버에서 확인합니다. 현재 개인 앨범·글은 자동으로 상대에게 공개되지 않습니다. 다운로드한 파일은 회수할 수 없습니다.</Text>
  {!!message&&<Text accessibilityRole="alert" style={{color:'#815b43'}}>{message}</Text>}
 </View>;
}
