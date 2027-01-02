import React, { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { FamilyConnection } from '../model';
import { manageFamily, createFamilyInvite, previewFamilyInvite, joinFamilyInvite } from '../dev/pairStore';
import type { FamilyInvitation } from '../dev/pairRoom';
import { pairName } from '../dev/pairIdentity';
import FieldInput from './FieldInput';
import InvitationCardPreview from './InvitationCardPreview';

export default function FamilyConnectionPanel({ userId, family, testMode }: {
  userId: string; family?: FamilyConnection; testMode: boolean;
}) {
  const [showCard,setShowCard]=useState(false);
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<FamilyInvitation>();
  const [preview, setPreview] = useState<FamilyInvitation>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  async function action(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try { await task(); } catch (problem) { setError(problem instanceof Error ? problem.message : '다시 시도해 주세요.'); }
    finally { setBusy(false); }
  }
  function button(label: string, onPress: () => void, disabled = false) {
    return <Pressable accessibilityRole="button" disabled={disabled || busy} onPress={onPress} style={[s.button, (disabled || busy) && { opacity: 0.45 }]}><Text style={s.buttonText}>{label}</Text></Pressable>;
  }
  function confirm(label: string, task:()=>Promise<void>) {
    if(Platform.OS==='web'){if(window.confirm(label))void action(task);}
    else Alert.alert(label,'연결만 해제하며 기록은 삭제하지 않습니다.',[{text:'취소',style:'cancel'},{text:'확인',onPress:()=>{void action(task);}}]);
  }
  return <View>
    <Text style={s.title}>{family ? family.name : '가족과 함께할 공간을 연결해요'}</Text>
    {family && <Text style={s.body}>{family.members.map(pairName).join(' · ')} ({family.members.length}/5명){'\n'}관리자: {pairName(family.adminId)}</Text>}
    <Text style={s.body}>초대를 받은 사람이 가족 정보를 확인하고 참여를 수락해야 연결돼요. 커플 연결과는 별개입니다.</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="카카오 초대 카드 미리보기" onPress={()=>setShowCard(value=>!value)} style={s.kakao}><Ionicons name="chatbubble" size={20} color="#574c28" /><Text style={s.kakaoText}>카카오 초대 카드 미리보기</Text></Pressable>
    {showCard&&<><InvitationCardPreview name={pairName(userId)} kind="family" onPress={()=>setNotice('실제 카드에서는 이 버튼으로 BT 초대 확인 화면을 엽니다. 현재는 미리보기이며 가족 연결은 변경하지 않았어요.')} /><Text style={s.note}>카드 예시입니다. 실제 카카오톡 전송에는 공개 웹 주소와 서버 연결이 필요합니다. 이 로컬 테스트의 코드는 외부 카카오 카드로 보내지 않습니다.</Text></>}
    <Text style={s.note}>현재 로컬 주소는 다른 휴대폰에서 열 수 없어요. 두 테스트 화면에서는 아래 초대코드로 연결을 확인할 수 있습니다.</Text>
    {testMode && <>
      {(!family || family.adminId === userId) && button(sent ? '새 초대코드 만들기' : '가족 초대 만들기', () => { void action(async () => { setSent(await createFamilyInvite(userId)); }); }, !!family && family.members.length >= 5)}
      {sent && <View style={s.card}>
        <Text style={s.label}>내가 보낼 초대코드</Text>
        <Text selectable style={s.code}>{sent.code}</Text>
        <Text style={s.note}>24시간 동안 유효하며 한 번만 참여할 수 있어요. 새 코드를 만들면 이전 미사용 코드는 만료됩니다.</Text>
        {button('초대코드 복사', () => { void action(async () => {
          if (Platform.OS !== 'web' || !navigator.clipboard) throw Error('코드를 길게 눌러 직접 복사해 주세요.');
          await navigator.clipboard.writeText(sent.code); setNotice('상대 화면의 연결하기에 코드를 붙여 넣어 주세요.');
        }); })}
      </View>}
      {!family && <View style={s.card}>
        <Text style={s.label}>초대받은 가족에 참여하기</Text>
        <FieldInput label="가족 초대코드" value={code} onChange={value => { setCode(value); setPreview(undefined); }} placeholder="받은 코드를 붙여 넣어 주세요" />
        {button('초대 확인', () => { void action(async () => { setPreview(await previewFamilyInvite(userId, code)); }); }, !code.trim())}
        {preview && <>
          <Text style={s.body}>{preview.inviterName}님이 ‘{preview.familyName}’에 초대했어요.</Text>
          <Text style={s.note}>참여하면 이 가족의 새 사진·글·일정을 공유합니다. 연결 전 개인 기록과 비공개 초안은 자동으로 공유하지 않아요.</Text>
          {button('참여 수락하고 연결', () => { void action(async () => { await joinFamilyInvite(userId, preview.code); setPreview(undefined); setNotice('가족 연결을 완료했어요. 이 공간에서 새로 작성한 기록을 공유할 수 있어요.'); }); })}
        </>}
      </View>}
      <Text style={s.note}>한 계정은 한 가족에만 참여할 수 있고 최대 5명입니다. 기존 개인 가족 기록은 그대로 보관되며 자동으로 옮기지 않습니다. 이 테스트는 브라우저 안에서만 작동하며 실제 서버 인증·카카오톡 전송과는 별개입니다.</Text>
    </>}
    {testMode && family && <View style={s.card}>
      <Text style={s.label}>가족 연결 관리</Text>
      {family.adminId===userId && <>
        {button('미사용 초대 취소',()=>confirm('초대를 취소할까요?',async()=>{await manageFamily(userId,'revoke');setSent(undefined);}))}
        {family.members.filter(member=>member!==userId).map(member=><View key={member}>
          {button(`${pairName(member)} 연결 끊기`,()=>confirm(`${pairName(member)}님을 내보낼까요?`,async()=>{await manageFamily(userId,'remove',member);setSent(undefined);}))}
          {button(`${pairName(member)}에게 관리자 이전`,()=>confirm('관리자 권한을 이전할까요?',async()=>{await manageFamily(userId,'transfer',member);setSent(undefined);}))}
        </View>)}
      </>}
      {button('가족 나가기',()=>confirm('이 가족에서 나갈까요?',async()=>{await manageFamily(userId,'leave');setSent(undefined);setPreview(undefined);}))}
    </View>}
    {!!notice && <Text accessibilityRole="alert" style={s.success}>{notice}</Text>}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  </View>;
}
const s = StyleSheet.create({
  title: { fontSize: 21, fontWeight: '600', color: '#333833', marginBottom: 12 },
  body: { fontSize: 14, lineHeight: 23, color: '#68746b', marginBottom: 16 },
  note: { fontSize: 12, lineHeight: 21, color: '#858d80', marginVertical: 12 },
  label: { fontSize: 14, fontWeight: '600', color: '#333833', marginBottom: 12 },
  button: { minHeight: 48, alignItems: 'center', justifyContent: 'center', padding: 14, borderRadius: 8, backgroundColor: '#687862', marginVertical: 6 },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  card: { borderWidth: 1, borderColor: '#e4e7e0', borderRadius: 12, padding: 16, marginTop: 18, backgroundColor: '#fff' },
  code: { color: '#333833', fontSize: 14, lineHeight: 23 },
  kakao: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 8, backgroundColor: '#f3ecd1', alignItems: 'center' },
  kakaoText: { fontSize: 12, color: '#574c28', flex: 1 },
  success: { color: '#476841', lineHeight: 22, marginTop: 14 },
  error: { color: '#995a4c', lineHeight: 22, marginTop: 14 },
});
