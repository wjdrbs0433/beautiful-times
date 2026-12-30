import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ProfileAvatar from './ProfileAvatar';
import { pairName } from '../dev/pairIdentity';
import type { MemoryState } from '../model';

export default function ConnectedProfiles({ profiles, userId, onEdit }: {
  profiles: MemoryState['profiles']; userId: string; onEdit: () => void;
}) {
  const partnerId = userId === 'dev-pair-test001' ? 'dev-pair-test002' : 'dev-pair-test001';
  return <View style={s.card}>
    <Text style={s.eyebrow}>OUR BEAUTIFUL CONNECTION</Text>
    <View style={s.portraits}>
      {[userId, partnerId].map((id, index) => <React.Fragment key={id}>
        {index === 1 && <View style={s.bridge}>
          <View style={s.line} /><View style={s.heart}><Ionicons name="heart" size={22} color="#b78189" /></View><View style={s.line} />
        </View>}
        <View style={s.person}>
          <Pressable accessibilityRole={id === userId ? 'button' : undefined} accessibilityLabel={id === userId ? '내 프로필 사진 설정' : `${pairName(id)} 프로필`} disabled={id !== userId} onPress={onEdit} style={s.ring}>
            <ProfileAvatar uri={profiles?.[id]?.avatarUri} size={74} label={`${pairName(id)} 프로필 사진`} />
            {id === userId && <View style={s.camera}><Ionicons name="camera-outline" size={12} color="#687862" /></View>}
          </Pressable>
          <Text style={s.name}>{pairName(id)}</Text>
          <Text style={s.role}>{id === userId ? '나' : '함께하는 사람'}</Text>
        </View>
      </React.Fragment>)}
    </View>
    <Text style={s.caption}>작은 순간도, 함께라서 소중해요</Text>
  </View>;
}
const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 22, borderWidth: 1, borderColor: '#e7e9e3', paddingHorizontal: 18, paddingVertical: 22, marginBottom: 24, alignItems: 'center' },
  eyebrow: { fontSize: 9, fontWeight: '600', letterSpacing: 2, color: '#959c92', marginBottom: 21 },
  portraits: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', width: '100%' },
  person: { alignItems: 'center', width: 100 },
  ring: { padding: 5, borderRadius: 50, borderWidth: 1, borderColor: '#e4e7df', backgroundColor: '#fafbf8' },
  camera: { position: 'absolute', right: 0, bottom: 1, backgroundColor: '#fff', borderRadius: 12, width: 23, height: 23, borderWidth: 1, borderColor: '#e4e7df', alignItems: 'center', justifyContent: 'center' },
  bridge: { flexDirection: 'row', alignItems: 'center', flex: 1, maxWidth: 88, marginTop: 25, marginHorizontal: -4 },
  line: { height: 1, flex: 1, backgroundColor: '#eadcdd' },
  heart: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#faf1f1', marginHorizontal: 4 },
  name: { fontSize: 14, fontWeight: '600', color: '#424a40', marginTop: 11 },
  role: { fontSize: 10, color: '#969d93', marginTop: 5 },
  caption: { fontSize: 11, color: '#8e968a', marginTop: 21 },
});
