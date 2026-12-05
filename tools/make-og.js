// 병마다 공유 미리보기 그림(og/w/{id}.jpg, 1200×630)을 만든다. 병 그림(bottles/{id}.webp)을 어두운 선반 바탕 가운데에 놓는다.
// 실행: NODE_PATH=<sharp가 있는 node_modules> node tools/make-og.js [--all]
// 병 목록은 make-pages.js가 쓰는 tools/pages-lastmod.json의 병 페이지(ko/{id})에서 읽는다(병 페이지가 있는 병만, 목록에 없는 파일은 지운다).
// 이미 있는 파일은 건너뛴다(병 그림을 바꿨으면 그 파일을 지우고 다시 돌리거나 --all). make-pages.js는 파일이 있을 때만 og:image로 쓴다.
const fs=require('fs'),path=require('path'),sharp=require('sharp');
const root=path.join(__dirname,'..'),out=path.join(root,'og','w');fs.mkdirSync(out,{recursive:true});
const PH=JSON.parse(/^const PH = (\{.*\});\s*$/m.exec(fs.readFileSync(path.join(root,'index.html'),'utf8'))[1]);   // 병 그림 파일(앱과 같은 것)
const all=process.argv.includes('--all');
const W=1200,H=630,BH=500;
const bg=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="g" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="#3a2717"/><stop offset=".55" stop-color="#1a110b"/><stop offset="1" stop-color="#0a0807"/></radialGradient><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4a2e"/><stop offset="1" stop-color="#2b1c12"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/><rect x="250" y="${48+BH}" width="700" height="12" rx="2" fill="url(#s)"/><rect x="250" y="${60+BH}" width="700" height="10" fill="#000" opacity=".35"/></svg>`);
(async()=>{let made=0,skip=0;
 const ids=Object.keys(require('./pages-lastmod.json')).filter(k=>/^ko\/[^/]+$/.test(k)&&k!=='ko/read'&&k!=='ko/about').map(k=>k.slice(3));
 for(const f of fs.readdirSync(out))if(!ids.includes(f.slice(0,-4))){fs.unlinkSync(path.join(out,f));console.log('지움',f)}
 for(const id of ids){const f=PH[id]?PH[id].f:'bottles/'+id+'.webp';if(!fs.existsSync(path.join(root,f))){console.log('병 그림 없음',id);continue}
  const dst=path.join(out,id+'.jpg');if(!all&&fs.existsSync(dst)){skip++;continue}
  const b=await sharp(path.join(root,f)).resize({height:BH}).toBuffer({resolveWithObject:true});
  const bw=Math.min(b.info.width,W-80);const bb=bw<b.info.width?await sharp(b.data).resize({width:bw}).toBuffer():b.data;
  const bi=await sharp(bb).metadata();
  await sharp(bg).composite([{input:bb,left:Math.round((W-bi.width)/2),top:48+BH-bi.height}]).jpeg({quality:82,mozjpeg:true}).toFile(dst);made++}
 console.log('만듦',made,'· 건너뜀',skip)})().catch(e=>{console.error(e);process.exit(1)});
