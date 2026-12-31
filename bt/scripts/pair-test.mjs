// Local-only launcher. Both frames load the development app with independent
// test identities and share its separate browser test database.
import http from 'node:http';
const port = Number(process.env.BT_PAIR_PORT || 8091);
const app = 'http://127.0.0.1:8081';
const page = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>BT · 두 계정 연결 테스트</title>
<style>body{margin:0;background:#e9ece7;color:#333833;font:14px system-ui}header{padding:16px 24px;text-align:center}h1{font-size:21px;margin:0 0 8px}p{margin:5px 0;line-height:1.6}.screens{display:flex;gap:22px;justify-content:center;align-items:flex-start;padding:0 16px 24px;flex-wrap:wrap}.phone{width:min(420px,100%);min-width:300px}h2{font-size:16px;text-align:center}iframe{display:block;width:100%;height:calc(100vh - 200px);min-height:620px;border:1px solid #cdd4c8;border-radius:18px;background:#fafbf8;box-shadow:0 8px 32px #33383318}a{color:#4a6444}</style>
<header><h1>BT · 테스트001 ↔ 테스트002</h1><p>두 계정은 커플로 연결되어 있습니다. ‘우리 둘’에서 글·사진·일정을 저장하면 반대 화면에 약 1초 후 표시됩니다.</p><p>가족은 연결하기에서 초대코드 발급·참여 수락을 따로 해야 공유됩니다. 연결 전 개인 기록과 비공개 초안은 자동으로 공유하지 않습니다.</p><p>같은 브라우저에 보관하는 개발용 테스트이며 카카오·Supabase에는 저장하지 않습니다.</p></header>
<main class="screens">${['test001','test002'].map((id,i)=>`<section class="phone"><h2>테스트00${i+1} · <a target="_blank" rel="noopener" href="${app}/?btPair=${id}">별도 창에서 열기</a></h2><iframe title="테스트00${i+1} BT 앱" src="${app}/?btPair=${id}" allow="clipboard-write"></iframe></section>`).join('')}</main></html>`;
http.createServer((req,res)=>{
  if(![`127.0.0.1:${port}`,`localhost:${port}`].includes(req.headers.host)) {res.writeHead(403);res.end();return;}
  if(req.method!=='GET'||req.url!=='/'){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':`default-src 'none'; style-src 'unsafe-inline'; frame-src ${app}; base-uri 'none'; frame-ancestors 'none'`});res.end(page);
}).listen(port,'127.0.0.1',()=>console.log(`BT 두 계정 연결 테스트: http://127.0.0.1:${port}/`));
