import {Linking,Platform} from 'react-native';
import type {Space} from '../model';
import {invitationCard} from './card';
import {sendKakaoCard} from './kakaoSdk';
export async function shareInvitation(code:string,kind:Space,name:string) {
 const base=process.env.EXPO_PUBLIC_APP_URL??'';
 const card=invitationCard(base,code,kind,name);
 if(Platform.OS==='web'){sendKakaoCard(card);return;}
 // Use the deployed share page in the system browser. It runs the same official
 // JS SDK and verifies the logged-in inviter before opening Kakao's recipient picker.
 const url=new URL(card.link.webUrl);url.searchParams.delete('btInvite');url.searchParams.set('btShare',code);
 await Linking.openURL(url.toString());
}
