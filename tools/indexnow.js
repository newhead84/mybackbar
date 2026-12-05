// 새로 생기거나 바뀐 주소를 IndexNow(빙·네이버 등)에 알린다: node tools/indexnow.js [날짜 YYYY-MM-DD]
// 날짜를 주면 sitemap.xml에서 그 날짜 이후에 바뀐 주소만, 안 주면 전부 보낸다. 푸시해서 공개된 뒤에 돌린다.
// 키 파일은 저장소 루트의 {키}.txt (내용도 키). 키는 비밀이 아니라 사이트 주인임을 보이는 표시다.
const fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..'),HOST='whiskybackbar.com';
const keyFile=fs.readdirSync(root).find(f=>/^[a-f0-9]{32}\.txt$/.test(f));if(!keyFile)throw new Error('키 파일이 없습니다');
const key=keyFile.slice(0,-4);if(fs.readFileSync(path.join(root,keyFile),'utf8').trim()!==key)throw new Error('키 파일 내용이 이름과 다릅니다');
const since=process.argv[2]||'';
const xml=fs.readFileSync(path.join(root,'sitemap.xml'),'utf8');
const urls=[...xml.matchAll(/<loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?/g)].filter(m=>!since||!m[2]||m[2]>=since).map(m=>m[1]);
if(!urls.length){console.log('보낼 주소가 없습니다');process.exit(0)}
(async()=>{for(let i=0;i<urls.length;i+=10000){const part=urls.slice(i,i+10000);
  const r=await fetch('https://api.indexnow.org/indexnow',{method:'POST',headers:{'Content-Type':'application/json; charset=utf-8'},
    body:JSON.stringify({host:HOST,key,keyLocation:`https://${HOST}/${keyFile}`,urlList:part})});
  console.log(part.length+'개 보냄 → 응답 '+r.status+(r.status===200||r.status===202?' (받음)':' (확인 필요)'))}})();
