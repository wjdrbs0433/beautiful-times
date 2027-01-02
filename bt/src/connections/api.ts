import type { Space } from '../model';
import { accountClient } from '../cloud/repository';
export type Connection = { id: string; kind: Space; name: string; adminId: string; members: {id: string; name: string}[] };
export type Invitation = { code: string; expiresAt: string };
export type Preview = { id: string; kind: Space; name: string; inviterName: string; expiresAt: string };
export type Action = 'list'|'create'|'inspect'|'preview'|'accept'|'revoke'|'remove'|'leave'|'transfer';
export async function connectionRequest<T>(userId: string, kind: Space, action: Action, code = '', target?: string): Promise<T> {
 const client = await accountClient(userId);
 const {data,error} = await client.rpc('bt_connection',{p_action:action,p_kind:kind,p_code:code,p_target:target??null});
 if(error) {
  if(error.code === 'PGRST202' || error.code === '42883') throw Error('서버에 연결 기능 설정이 필요해요. 개발자에게 알려 주세요.');
  throw Error(error.message || '연결 요청을 완료하지 못했어요.');
 }
 return data as T;
}
