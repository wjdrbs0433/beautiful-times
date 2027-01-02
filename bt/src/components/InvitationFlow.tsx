import React,{useEffect,useState} from 'react';
import {ActivityIndicator,Linking,Platform,Pressable,ScrollView,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {User} from '@supabase/supabase-js';
import type {Space} from '../model';
import {kakaoProfile} from '../auth/profile';
import {connectionRequest,type Preview} from '../connections/api';
import {parseInvite,parseShare,readPendingInvite,PENDING_INVITE_KEY,PENDING_SHARE_KEY,type PendingInvitation} from '../connections/invite';
import {invitationCard} from '../connections/card';
import {prepareKakaoShare,sendKakaoCard} from '../connections/kakaoSdk';
type Entry=PendingInvitation&{type:'invite'|'share'};
export default function InvitationFlow({user,enabled,children}:{user:User;enabled:boolean;children:(space:Space)=>React.ReactNode}) {
 const [loading,setLoading]=useState(enabled),[entry,setEntry]=useState<Entry|null>(null),[preview,setPreview]=useState<Preview>(),[error,setError]=useState(''),[busy,setBusy]=useState(false),[sdkReady,setSdkReady]=useState(false),[space,setSpace]=useState<Space>('couple');
 useEffect(()=>{
  if(!enabled)return;
  let active=true;
  const open=async(url?:string|null)=>{
   const invite=(url&&parseInvite(url))||readPendingInvite(await AsyncStorage.getItem(PENDING_INVITE_KEY));
   const share=(url&&parseShare(url))||readPendingInvite(await AsyncStorage.getItem(PENDING_SHARE_KEY));
   if(active){setPreview(undefined);setError('');setSdkReady(false);setEntry(invite?{...invite,type:'invite'}:share?{...share,type:'share'}:null);setLoading(false);}
  };
  void (Platform.OS==='web'?Promise.resolve(window.location.href):Linking.getInitialURL()).then(url=>open(url)).catch(()=>{if(active){setError('초대를 불러오지 못했어요.');setLoading(false);}});
  const subscription=Linking.addEventListener('url',event=>{if(parseInvite(event.url)||parseShare(event.url))void open(event.url);});
  return()=>{active=false;subscription.remove();};
 },[enabled,user.id]);
 useEffect(()=>{
  if(!entry)return;
  let active=true;
  void connectionRequest<Preview>(user.id,entry.kind,entry.type==='share'?'inspect':'preview',entry.code).then(value=>{if(active)setPreview(value);}).catch(problem=>{if(active)setError(problem.message);});
  return()=>{active=false;};
 },[entry,user.id]);
 useEffect(()=>{
  if(entry?.type!=='share'||Platform.OS!=='web')return;
  void prepareKakaoShare(process.env.EXPO_PUBLIC_KAKAO_JS_KEY??'').then(()=>setSdkReady(true)).catch(problem=>setError(problem.message));
 },[entry]);
 async function finish(){
  if(!entry)return;
  await AsyncStorage.removeItem(entry.type==='invite'?PENDING_INVITE_KEY:PENDING_SHARE_KEY);
  if(Platform.OS==='web'){const url=new URL(window.location.href);url.searchParams.delete(entry.type==='invite'?'btInvite':'btShare');url.searchParams.delete('btSpace');window.history.replaceState(null,'',url.toString());}
  setSpace(entry.kind);setEntry(null);
 }
 async function accept(){if(!entry||busy)return;setBusy(true);setError('');try{await connectionRequest(user.id,entry.kind,'accept',entry.code);await finish();}catch(problem){setError(problem instanceof Error?problem.message:'연결하지 못했어요.');}finally{setBusy(false);}}
 if(!enabled)return <>{children('couple')}</>;
 if(loading)return <SafeAreaView style={{flex:1,justifyContent:'center'}}><ActivityIndicator/><Text>초대를 확인하고 있어요.</Text></SafeAreaView>;
 if(!entry)return <>{children(space)}</>;
 const button=(label:string,onPress:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled||busy} onPress={onPress} style={{padding:16,borderRadius:10,backgroundColor:'#eef1ea',marginTop:12,opacity:disabled||busy?0.5:1}}><Text style={{textAlign:'center',color:'#333833',fontWeight:'600'}}>{label}</Text></Pressable>;
 const sender=entry.type==='share'?kakaoProfile(user).name:preview?.inviterName??'BT 사용자';
 return <SafeAreaView style={{flex:1,backgroundColor:'#fafbf8'}}><ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'center',padding:28,width:'100%',maxWidth:480,alignSelf:'center'}}>
  <Text style={{fontSize:28,fontWeight:'700',color:'#333833'}}>BT · Beautiful Times</Text>
  <View style={{padding:24,marginTop:24,borderRadius:16,borderWidth:1,borderColor:'#e4e7e0',backgroundColor:'#fff'}}>
   <Text style={{fontSize:32}}>💌</Text>
   <Text style={{fontSize:21,lineHeight:32,fontWeight:'600',marginVertical:16}}>{sender}님이 BT {entry.kind==='family'?'가족':'커플'} 공간에 초대했어요</Text>
   <Text style={{lineHeight:24,color:'#777'}}>소중한 순간을 함께 기록해요.{preview?`\n유효기간: ${new Date(preview.expiresAt).toLocaleString()}`:''}</Text>
  </View>
  {!preview&&!error&&<ActivityIndicator style={{margin:16}}/>}
  {entry.type==='invite'?<>
   <Text style={{lineHeight:23,marginTop:20}}>초대를 수락하면 이 공간의 구성원으로 연결됩니다. 기존 개인 기록은 자동으로 공유하지 않아요.</Text>
   {button(busy?'연결 중…':'참여 수락하고 연결',()=>{void accept();},!preview)}
   {Platform.OS==='web'&&button('설치된 BT 앱에서 확인',()=>{const url=`bt://invite?btInvite=${encodeURIComponent(entry.code)}&btSpace=${entry.kind}`;void Linking.openURL(url).catch(()=>setError('BT 앱을 열지 못했어요. 이 웹 화면에서 계속 진행할 수 있습니다.'));})}
  </>:<>
   <Text style={{lineHeight:23,marginTop:20}}>아래 버튼을 누른 뒤 카카오톡에서 보낼 상대나 채팅방을 선택해 주세요.</Text>
   {button('카카오톡으로 초대 카드 보내기',()=>{try{sendKakaoCard(invitationCard(process.env.EXPO_PUBLIC_APP_URL??'',entry.code,entry.kind,sender));}catch(problem){setError(problem instanceof Error?problem.message:'카카오 공유를 열지 못했어요.');}},!preview||!sdkReady)}
  </>}
  {!!error&&<Text accessibilityRole="alert" style={{marginTop:16,lineHeight:23,color:'#995a4c'}}>{error}</Text>}
  {button('BT 홈으로',()=>{void finish().catch(()=>setError('화면을 닫지 못했어요. 다시 시도해 주세요.'));})}
 </ScrollView></SafeAreaView>;
}
