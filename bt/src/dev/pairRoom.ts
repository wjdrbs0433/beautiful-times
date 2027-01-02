import { initialState, type MemoryState, type FamilyConnection } from '../model';
import { same } from '../cloud/document';
import { isPairTestUserId, pairName } from './pairIdentity';

type FamilySettings = { anniversary?: string; cover?: string };
type TestFamily = FamilyConnection & { settings: FamilySettings };
export type FamilyInvitation = { code: string; familyId: string; familyName: string; inviterName: string; expiresAt: number };

export type PairRoom = {
  version: 1; revision: number; state: MemoryState;
  familySettings?: Record<string, { anniversary?: string; cover?: string }>;
  families?: Record<string, TestFamily>;
  familyInvites?: Record<string, { familyId: string; createdBy: string; expiresAt: number; usedBy?: string }>;
};
export function emptyPairRoom(): PairRoom {
  return { version: 1, revision: 0, state: { ...initialState, onboarded: true, anniversaries: {}, covers: {}, plans: [], photos: [], entries: [] } };
}
function assertUser(userId: string) { if (!isPairTestUserId(userId)) throw Error('개발용 계정만 사용할 수 있어요.'); }
function currentFamily(room: PairRoom, userId: string) {
  return Object.values(room.families ?? {}).find(f => f.members.includes(userId));
}
export function issueFamilyInvitation(room: PairRoom, userId: string, code: string, familyId: string, now = Date.now()) {
  assertUser(userId);
  if (!/^[a-zA-Z0-9-]{12,80}$/.test(code) || !familyId || room.familyInvites?.[code]) throw Error('초대코드를 다시 만들어 주세요.');
  const next = structuredClone(room);
  const existing = currentFamily(next, userId);
  if (!existing && next.families?.[familyId]) throw Error('가족 공간 식별자를 다시 만들어 주세요.');
  if (existing && existing.adminId !== userId) throw Error('가족 관리자만 초대할 수 있어요.');
  if (existing && existing.members.length >= 5) throw Error('가족은 최대 5명까지 참여할 수 있어요.');
  const family = existing ?? { id: familyId, name: '우리 가족', adminId: userId, members: [userId], settings: {} };
  next.families = { ...next.families, [family.id]: family };
  const invites = { ...next.familyInvites };
  // A freshly issued invitation replaces older unused invitations for this family.
  for (const [key, invite] of Object.entries(invites)) if (invite.familyId === family.id && !invite.usedBy) delete invites[key];
  const expiresAt = now + 24 * 60 * 60 * 1000;
  invites[code] = { familyId: family.id, createdBy: userId, expiresAt };
  next.familyInvites = invites; next.revision++;
  return { room: next, invitation: { code, familyId: family.id, familyName: family.name, inviterName: pairName(userId), expiresAt } };
}
export function familyInvitationDetails(room: PairRoom, userId: string, code: string, now = Date.now()): FamilyInvitation {
  assertUser(userId);
  const invite = room.familyInvites?.[code], family = invite && room.families?.[invite.familyId];
  if (!invite || !family || invite.usedBy || invite.expiresAt <= now) throw Error('초대코드가 올바르지 않거나 만료됐어요. 새 초대를 받아 주세요.');
  if (invite.createdBy === userId) throw Error('본인이 만든 초대로는 참여할 수 없어요. 다른 테스트 계정에서 입력해 주세요.');
  if (currentFamily(room, userId)) throw Error('이미 가족 공간에 참여 중이에요. 한 가족에만 참여할 수 있어요.');
  if (family.members.length >= 5) throw Error('가족은 최대 5명까지 참여할 수 있어요.');
  return { code, familyId: family.id, familyName: family.name, inviterName: pairName(invite.createdBy), expiresAt: invite.expiresAt };
}
export function acceptFamilyInvitation(room: PairRoom, userId: string, code: string, now = Date.now()) {
  const invitation = familyInvitationDetails(room, userId, code, now), next = structuredClone(room);
  const family = next.families![invitation.familyId];
  family.members.push(userId); next.familyInvites![code].usedBy = userId; next.revision++;
  return next;
}
export function changeFamilyMembership(room: PairRoom, userId: string, action: 'revoke'|'remove'|'leave'|'transfer', target?: string) {
  assertUser(userId);
  const next=structuredClone(room), family=currentFamily(next,userId);
  if(!family)throw Error('연결된 가족이 없어요.');
  if(action!=='leave'&&family.adminId!==userId)throw Error('가족 관리자만 변경할 수 있어요.');
  if(action==='transfer') {
    if(!target||target===userId||!family.members.includes(target))throw Error('다른 가족 구성원을 선택해 주세요.');
    family.adminId=target;
  }else if(action!=='revoke') {
    const member=action==='leave'?userId:target;
    if(!member||!family.members.includes(member)||(action==='remove'&&member===userId))throw Error('구성원을 확인해 주세요.');
    if(member===family.adminId&&family.members.length>1)throw Error('관리자 권한을 이전한 후 나가 주세요.');
    family.members=family.members.filter(id=>id!==member);
  }
  for(const [code,invite] of Object.entries(next.familyInvites??{}))if(invite.familyId===family.id)delete next.familyInvites![code];
  next.revision++;return next;
}
function sameRecord(left: unknown, right: unknown) {
  const content = (value: unknown) => {
    if (!value || typeof value !== 'object') return value;
    const { authorId: _author, ...details } = value as Record<string, unknown>;
    return details;
  };
  return same(content(left), content(right));
}
export function pairView(room: PairRoom, userId: string): MemoryState {
  assertUser(userId);
  const connected = currentFamily(room, userId);
  const visible = (record: { space: string; authorId?: string; familyId?: string }) => record.space === 'couple' ||
    (record.space === 'family' && (record.familyId ? record.familyId === connected?.id : record.authorId === userId));
  // The two mock identities are linked as a couple only. Keep legacy family
  // settings in storage, but never treat them as a shared family membership.
  const anniversaries = { ...room.state.anniversaries }, covers = { ...room.state.covers };
  delete anniversaries.family; delete covers.family;
  const family = connected ? connected.settings : room.familySettings?.[userId];
  if (family?.anniversary) anniversaries.family = family.anniversary;
  if (family?.cover) covers.family = family.cover;
  return { ...room.state, onboarded: true, anniversaries, covers,
    familyConnection: connected ? { id: connected.id, name: connected.name, adminId: connected.adminId, members: [...connected.members] } : undefined,
    plans: room.state.plans.filter(visible), photos: room.state.photos.filter(visible),
    entries: room.state.entries.filter(e => visible(e) && (e.audience !== 'private' || e.authorId === userId)) };
}
// Apply only the changes made against this screen's last snapshot. IndexedDB's
// read/write transaction serializes concurrent writers in the two windows.
export function mergePairRoom(room: PairRoom, before: MemoryState, next: MemoryState, userId: string): PairRoom {
  assertUser(userId);
  const merged = structuredClone(room);
  const connected = currentFamily(merged, userId);
  for (const group of ['plans', 'photos', 'entries'] as const) {
    const old = new Map(before[group].map(item => [item.id, item]));
    const edited = new Map(next[group].map(item => [item.id, item]));
    const current = new Map<string, MemoryState[typeof group][number]>(merged.state[group].map(item => [item.id, item]));
    for (const id of new Set([...old.keys(), ...edited.keys()])) {
      const base = old.get(id), change = edited.get(id), remote = current.get(id);
      if (sameRecord(base, change)) continue;
      for (const record of [base, remote]) if (record?.space === 'family' && (record.familyId ? record.familyId !== connected?.id : record.authorId !== userId)) throw Error('연결되지 않은 가족의 기록은 수정할 수 없어요.');
      if (change && (!['couple', 'family'].includes(change.space) || (base && base.space !== change.space) || (remote && remote.space !== change.space))) throw Error('커플 기록과 가족 기록은 서로 이동할 수 없어요.');
      if (change?.familyId && (change.space !== 'family' || change.familyId !== (remote ? remote.familyId : base ? base.familyId : connected?.id))) throw Error('가족 공간을 임의로 변경할 수 없어요.');
      if (group !== 'plans' && ((base?.authorId && base.authorId !== userId) || (remote && remote.authorId !== userId))) throw Error('사진과 글은 작성자만 수정·삭제할 수 있어요.');
      if (!sameRecord(base, remote)) {
        if (sameRecord(change, remote)) continue;
        throw Error('같은 기록이 다른 화면에서 변경됐어요. 창을 새로고침한 뒤 다시 수정해 주세요.');
      }
      if (change) current.set(id, { ...change, authorId: remote?.authorId ?? base?.authorId ?? userId,
        familyId: remote ? remote.familyId : base ? base.familyId : change.space === 'family' ? connected?.id : undefined });
      else current.delete(id);
    }
    // Each group retains its record type; no fields are transformed here.
    (merged.state[group] as unknown[]) = [...current.values()];
  }
  for (const field of ['anniversaries', 'covers'] as const) {
    const values = { ...merged.state[field] };
    for (const space of ['couple'] as const) {
      const base = before[field]?.[space], change = next[field]?.[space], remote = room.state[field]?.[space];
      if (same(base, change)) continue;
      if (!same(base, remote) && !same(change, remote)) throw Error('다른 화면에서 공간 설정이 변경됐어요. 새로고침 후 다시 수정해 주세요.');
      if (change) values[space] = change; else delete values[space];
    }
    merged.state[field] = values;
  }
  const familySettings = { ...merged.familySettings }, family = { ...(connected ? connected.settings : familySettings[userId]) };
  for (const [field, key] of [['anniversaries', 'anniversary'], ['covers', 'cover']] as const) {
    const base = before[field]?.family, change = next[field]?.family, remote = currentFamily(room, userId)?.settings[key] ?? (!connected ? room.familySettings?.[userId]?.[key] : undefined);
    if (same(base, change)) continue;
    if (!same(base, remote) && !same(change, remote)) throw Error('내 가족 공간 설정이 다른 화면에서 변경됐어요. 새로고침 후 다시 수정해 주세요.');
    if (change) family[key] = change; else delete family[key];
  }
  if (connected) connected.settings = family;
  else {
    if (Object.keys(family).length) familySettings[userId] = family; else delete familySettings[userId];
    if (Object.keys(familySettings).length) merged.familySettings = familySettings; else delete merged.familySettings;
  }
  const profiles = { ...merged.state.profiles };
  for (const id of new Set([...Object.keys(before.profiles ?? {}), ...Object.keys(next.profiles ?? {})])) {
    const base = before.profiles?.[id], change = next.profiles?.[id], remote = room.state.profiles?.[id];
    if (same(base, change)) continue;
    if (id !== userId) throw Error('프로필 사진은 본인만 변경할 수 있어요.');
    if (change?.avatarUri && (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(change.avatarUri) || change.avatarUri.length > 500000)) throw Error('프로필 사진 형식이나 크기를 확인해 주세요.');
    if (!same(base, remote) && !same(change, remote)) throw Error('다른 화면에서 프로필 사진이 변경됐어요. 새로고침 후 다시 선택해 주세요.');
    if (change) profiles[id] = change; else delete profiles[id];
  }
  if (Object.keys(profiles).length) merged.state.profiles = profiles;
  else delete merged.state.profiles;
  if (!same(room.state, merged.state) || !same(room.familySettings, merged.familySettings) || !same(room.families, merged.families)) merged.revision++;
  return merged;
}
