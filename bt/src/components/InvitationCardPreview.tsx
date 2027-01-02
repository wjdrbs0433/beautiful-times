import React from 'react';
import {Pressable,Text,View} from 'react-native';
import type {Space} from '../model';
export default function InvitationCardPreview({name,kind,onPress}:{name:string;kind:Space;onPress?:()=>void}) {
 return <View style={{borderWidth:1,borderColor:'#e4e7e0',borderRadius:12,overflow:'hidden',marginVertical:14,backgroundColor:'#fff'}}>
  <View style={{padding:20}}><Text style={{fontSize:24}}>💌</Text>
   <Text style={{fontSize:17,lineHeight:26,color:'#333833',fontWeight:'600',marginVertical:12}}>{name}님이 BT {kind==='family'?'가족':'커플'} 공간에 초대했어요</Text>
   <Text style={{fontSize:13,lineHeight:22,color:'#777'}}>소중한 순간을 함께 기록해요.{"\n"}24시간 안에 초대를 확인하고 참여를 수락해 주세요.</Text>
  </View>
  <Pressable accessibilityRole="button" accessibilityLabel={onPress?'초대 확인하기 미리보기':'초대 카드의 버튼 예시'} disabled={!onPress} onPress={onPress} style={{backgroundColor:'#fee500',padding:14}}><Text style={{textAlign:'center',fontWeight:'600',color:'#191919'}}>초대 확인하기</Text></Pressable>
 </View>;
}
