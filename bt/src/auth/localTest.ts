import type {User} from '@supabase/supabase-js';

export const LOCAL_TEST_ID='dev-local-test001';
export const LOCAL_TEST_SESSION_KEY='bt.dev-test.v1.session';
export const LOCAL_TEST_RECORDS_KEY='bt.dev-test.v1.records.test001';
export function localTestEnabled(){return typeof __DEV__!=='undefined'&&__DEV__;}
export function isLocalTestUserId(id:string){return localTestEnabled()&&id===LOCAL_TEST_ID;}
export function localTestUser():User{
 if(!localTestEnabled())throw Error('개발 버전에서만 사용할 수 있어요.');
 // UI identity only: never a Supabase session, JWT, or Kakao identity.
 return {id:LOCAL_TEST_ID,aud:'local-test',created_at:'2026-12-10T00:00:00Z',
  app_metadata:{provider:'local-test',providers:[]},user_metadata:{name:'테스트001'},identities:[]};
}
