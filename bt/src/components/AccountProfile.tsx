import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { User } from '@supabase/supabase-js';
import { kakaoProfile } from '../auth/profile';
import { isLocalTestUserId } from '../auth/localTest';
import { isPairTestUserId } from '../dev/pairIdentity';
import ProfileAvatar from './ProfileAvatar';

export default function AccountProfile({user, avatarUri}:{user:User; avatarUri?: string}) {
  const profile=kakaoProfile(user);
  return <View style={styles.card}>
    <ProfileAvatar uri={avatarUri ?? profile.avatarUrl} size={56} label="내 프로필 사진" />
    <View style={styles.details}>
      <Text style={styles.label}>{isPairTestUserId(user.id)?'두 계정 연결 테스트':isLocalTestUserId(user.id)?'개발용 테스트 계정':'카카오 계정'}</Text>
      <Text style={styles.name}>{profile.name}</Text>
    </View>
  </View>;
}
const styles=StyleSheet.create({
  card:{flexDirection:'row',alignItems:'center',gap:14,padding:16,marginBottom:12,backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#E4E7E0',borderRadius:10},
  avatar:{width:56,height:56,borderRadius:28},
  placeholder:{backgroundColor:'#EEF1EA',alignItems:'center',justifyContent:'center'},
  details:{flex:1,gap:4},
  label:{fontSize:12,color:'#777D77'},
  name:{fontSize:18,fontWeight:'600',lineHeight:26,color:'#333833'},
});
