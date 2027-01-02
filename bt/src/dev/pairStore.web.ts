import type { MemoryState } from '../model';
import { same } from '../cloud/document';
import { isPairTestUserId, pairName } from './pairIdentity';
import { emptyPairRoom, mergePairRoom, pairView, changeFamilyMembership, issueFamilyInvitation, familyInvitationDetails, acceptFamilyInvitation, type PairRoom, type FamilyInvitation } from './pairRoom';
import type { PairListener, PairStatus } from './pairStore';

const DB = 'bt-dev-two-account-test-v1';
type Runtime = { snapshot?: MemoryState; listeners: Set<PairListener>; writes: Promise<void>; version: number };
const runtimes = new Map<string, Runtime>();
let opening: Promise<IDBDatabase> | undefined;
function runtime(userId: string) {
  if (!isPairTestUserId(userId) || !['localhost', '127.0.0.1'].includes(window.location.hostname)) throw Error('로컬 개발용 계정만 사용할 수 있어요.');
  let result = runtimes.get(userId);
  if (!result) { result = { listeners: new Set(), writes: Promise.resolve(), version: 0 }; runtimes.set(userId, result); }
  return result;
}
function database() {
  if (!opening) opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('room');
    request.onerror = () => { opening = undefined; reject(Error('브라우저 테스트 저장소를 열지 못했어요.')); };
    request.onsuccess = () => resolve(request.result);
  });
  return opening;
}
async function transaction(edit?: (room: PairRoom) => PairRoom): Promise<PairRoom> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('room', edit ? 'readwrite' : 'readonly');
    const store = tx.objectStore('room');
    const request = store.get('linked-test001-test002');
    let result: PairRoom, problem: unknown;
    request.onsuccess = () => {
      try {
        result = request.result ?? emptyPairRoom();
        if (result.version !== 1) throw Error('테스트 저장 형식을 확인해 주세요.');
        if (edit) { const updated = edit(result); if (updated.revision !== result.revision) store.put(updated, 'linked-test001-test002'); result = updated; }
      } catch (error) { problem = error; tx.abort(); }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = tx.onerror = () => reject(problem ?? Error('테스트 기록을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.'));
  });
}
export function pairStatus(userId: string): PairStatus {
  runtime(userId);
  return { phase: 'pair-test', message: `${pairName(userId)} ↔ ${pairName(userId.endsWith('test001') ? 'test002' : 'test001')} · 로컬 연결` };
}
function publish(userId: string, state: MemoryState) {
  const r = runtime(userId); r.snapshot = state;
  for (const listener of r.listeners) listener(pairStatus(userId), state);
}
export function subscribePair(userId: string, listener: PairListener) {
  const r = runtime(userId); r.listeners.add(listener); listener(pairStatus(userId));
  return () => { r.listeners.delete(listener); };
}
export async function loadPairState(userId: string) {
  const r = runtime(userId); const state = pairView(await transaction(), userId); r.snapshot = state; return state;
}
export async function savePairState(state: MemoryState, userId: string) {
  const r = runtime(userId), before = r.snapshot;
  if (!before) throw Error('테스트 기록을 먼저 불러와 주세요.');
  if (same(before, state)) return;
  r.snapshot = state;
  const version = ++r.version;
  const task = r.writes.then(async () => {
    const room = await transaction(current => mergePairRoom(current, before, state, userId));
    if (version === r.version) publish(userId, pairView(room, userId));
  });
  r.writes = task.catch(() => {});
  return task;
}
export async function refreshPairState(userId: string) {
  const r = runtime(userId); await r.writes;
  const version = r.version, state = pairView(await transaction(), userId);
  if (version === r.version && !same(state, r.snapshot)) publish(userId, state);
}
async function changeFamily(userId: string, edit: (room: PairRoom) => PairRoom) {
  const r = runtime(userId), version = ++r.version;
  const task = r.writes.then(async () => {
    const room = await transaction(edit);
    if (version === r.version) publish(userId, pairView(room, userId));
  });
  r.writes = task.catch(() => {});
  await task;
}
export async function createFamilyInvite(userId: string): Promise<FamilyInvitation> {
  let invitation: FamilyInvitation | undefined;
  const code = crypto.randomUUID(), familyId = crypto.randomUUID();
  await changeFamily(userId, room => {
    const result = issueFamilyInvitation(room, userId, code, familyId);
    invitation = result.invitation; return result.room;
  });
  return invitation!;
}
export async function previewFamilyInvite(userId: string, code: string) {
  runtime(userId);
  return familyInvitationDetails(await transaction(), userId, code.trim());
}
export async function joinFamilyInvite(userId: string, code: string) {
  await changeFamily(userId, room => acceptFamilyInvitation(room, userId, code.trim()));
}

export async function manageFamily(userId: string, action: 'revoke'|'remove'|'leave'|'transfer', target?: string) {
 await changeFamily(userId,room=>changeFamilyMembership(room,userId,action,target));
}
