import { initialState, type MemoryState } from '../model';
import { same } from '../cloud/document';
import { isPairTestUserId } from './pairIdentity';

export type PairRoom = { version: 1; revision: number; state: MemoryState };
export function emptyPairRoom(): PairRoom {
  return { version: 1, revision: 0, state: { ...initialState, onboarded: true, anniversaries: {}, covers: {}, plans: [], photos: [], entries: [] } };
}
function assertUser(userId: string) { if (!isPairTestUserId(userId)) throw Error('개발용 계정만 사용할 수 있어요.'); }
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
  return { ...room.state, onboarded: true, entries: room.state.entries.filter(e => e.audience !== 'private' || e.authorId === userId) };
}
// Apply only the changes made against this screen's last snapshot. IndexedDB's
// read/write transaction serializes concurrent writers in the two windows.
export function mergePairRoom(room: PairRoom, before: MemoryState, next: MemoryState, userId: string): PairRoom {
  assertUser(userId);
  const merged = structuredClone(room);
  for (const group of ['plans', 'photos', 'entries'] as const) {
    const old = new Map(before[group].map(item => [item.id, item]));
    const edited = new Map(next[group].map(item => [item.id, item]));
    const current = new Map<string, MemoryState[typeof group][number]>(merged.state[group].map(item => [item.id, item]));
    for (const id of new Set([...old.keys(), ...edited.keys()])) {
      const base = old.get(id), change = edited.get(id), remote = current.get(id);
      if (sameRecord(base, change)) continue;
      if (group !== 'plans' && ((base?.authorId && base.authorId !== userId) || (remote && remote.authorId !== userId))) throw Error('사진과 글은 작성자만 수정·삭제할 수 있어요.');
      if (!sameRecord(base, remote)) {
        if (sameRecord(change, remote)) continue;
        throw Error('같은 기록이 다른 화면에서 변경됐어요. 창을 새로고침한 뒤 다시 수정해 주세요.');
      }
      if (change) current.set(id, { ...change, authorId: remote?.authorId ?? base?.authorId ?? userId });
      else current.delete(id);
    }
    // Each group retains its record type; no fields are transformed here.
    (merged.state[group] as unknown[]) = [...current.values()];
  }
  for (const field of ['anniversaries', 'covers'] as const) {
    const values = { ...merged.state[field] };
    for (const space of ['couple', 'family'] as const) {
      const base = before[field]?.[space], change = next[field]?.[space], remote = room.state[field]?.[space];
      if (same(base, change)) continue;
      if (!same(base, remote) && !same(change, remote)) throw Error('다른 화면에서 공간 설정이 변경됐어요. 새로고침 후 다시 수정해 주세요.');
      if (change) values[space] = change; else delete values[space];
    }
    merged.state[field] = values;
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
  if (!same(room.state, merged.state)) merged.revision++;
  return merged;
}
