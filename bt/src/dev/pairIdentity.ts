import type { User } from '@supabase/supabase-js';

export type PairProfile = 'test001' | 'test002';
export const pairName = (id: string) => id.endsWith('test002') ? '테스트002' : '테스트001';
export function pairTestEnabled() { return typeof __DEV__ !== 'undefined' && __DEV__; }
export function isPairTestUserId(id: string) {
  return pairTestEnabled() && ['dev-pair-test001', 'dev-pair-test002'].includes(id);
}
export function pairProfileFromUrl(url: string): PairProfile | null {
  if (!pairTestEnabled()) return null;
  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol) || !['localhost', '127.0.0.1'].includes(parsed.hostname)) return null;
    const profile = parsed.searchParams.get('btPair');
    return profile === 'test001' || profile === 'test002' ? profile : null;
  } catch { return null; }
}
export function pairTestUser(profile: PairProfile): User {
  if (!pairTestEnabled() || !['test001', 'test002'].includes(profile)) throw Error('개발용 두 계정 테스트에서만 사용할 수 있어요.');
  return { id: `dev-pair-${profile}`, aud: 'local-pair-test', created_at: '2026-12-30T00:00:00Z',
    app_metadata: { provider: 'local-pair-test', providers: [] },
    user_metadata: { name: pairName(profile) }, identities: [] };
}
export function canEditPairRecord(userId: string, record: { authorId?: string }) {
  return !isPairTestUserId(userId) || !record.authorId || record.authorId === userId;
}
