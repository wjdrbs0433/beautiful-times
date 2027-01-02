import type { MemoryState } from '../model';
import type { FamilyInvitation } from './pairRoom';
export type PairStatus = { phase: 'pair-test'; message: string };
export type PairListener = (status: PairStatus, state?: MemoryState) => void;
function unsupported(): never { throw Error('두 계정 연결 테스트는 개발용 웹 화면에서 실행해 주세요.'); }
export function pairStatus(_userId: string): PairStatus { return unsupported(); }
export function subscribePair(_userId: string, _listener: PairListener): () => void { return unsupported(); }
export async function loadPairState(_userId: string): Promise<MemoryState> { return unsupported(); }
export async function savePairState(_state: MemoryState, _userId: string): Promise<void> { return unsupported(); }
export async function refreshPairState(_userId: string): Promise<void> { return unsupported(); }
export async function createFamilyInvite(_userId: string): Promise<FamilyInvitation> { return unsupported(); }
export async function previewFamilyInvite(_userId: string, _code: string): Promise<FamilyInvitation> { return unsupported(); }
export async function joinFamilyInvite(_userId: string, _code: string): Promise<void> { return unsupported(); }

export async function manageFamily(_userId: string, _action: 'revoke'|'remove'|'leave'|'transfer', _target?: string): Promise<void> { return unsupported(); }
