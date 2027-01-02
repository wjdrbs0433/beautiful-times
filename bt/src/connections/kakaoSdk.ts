import type {invitationCard} from './card';
export const SDK_URL='https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js';
export const SDK_INTEGRITY='sha384-v6JKY3z4FUkWq21oZDHZe74YvuPk/WUrVLrDHTBojHXClOSa3iXy7sCXPY1jkFbj';
export type KakaoShareSdk={init:(key:string)=>void;isInitialized:()=>boolean;Share:{sendDefault:(card:ReturnType<typeof invitationCard>)=>void}};
let loading:Promise<KakaoShareSdk>|undefined,ready:KakaoShareSdk|undefined;
export function prepareKakaoShare(key:string):Promise<KakaoShareSdk> {
 if(!/^[a-f0-9]{32}$/i.test(key))return Promise.reject(Error('카카오 JavaScript 키 설정이 필요해요.'));
 if(typeof window==='undefined')return Promise.reject(Error('웹 브라우저에서 공유해 주세요.'));
 if(!loading)loading=new Promise((resolve,reject)=>{
  const sdkWindow=window as typeof window&{Kakao?:KakaoShareSdk};
  let script:HTMLScriptElement|undefined;
  const failed=()=>{clearTimeout(timer);script?.remove();loading=undefined;reject(Error('카카오 공유를 준비하지 못했어요. 인터넷 연결과 등록 도메인을 확인해 주세요.'));};
  const complete=()=>{clearTimeout(timer);try{const sdk=sdkWindow.Kakao;if(!sdk?.Share)throw Error();if(!sdk.isInitialized())sdk.init(key);ready=sdk;resolve(sdk);}catch{failed();}};
  const timer=setTimeout(failed,15000);
  if(sdkWindow.Kakao){complete();return;}
  script=document.createElement('script');script.src=SDK_URL;script.integrity=SDK_INTEGRITY;script.crossOrigin='anonymous';script.referrerPolicy='no-referrer';script.async=true;script.onload=complete;script.onerror=failed;document.head.appendChild(script);
 });
 return loading.catch(problem=>{loading=undefined;ready=undefined;throw problem;});
}
export function sendKakaoCard(card:ReturnType<typeof invitationCard>) {
 if(!ready)throw Error('카카오 공유를 준비 중이에요. 잠시 후 다시 눌러 주세요.');
 // Keep the SDK call in the user's click event so popup blockers don't swallow it.
 ready.Share.sendDefault(card);
}
