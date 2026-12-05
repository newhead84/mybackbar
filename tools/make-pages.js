// 병마다 검색에 잡히는 정적 페이지를 만든다: node tools/make-pages.js
// index.html의 병 자료와 i18n 사전을 읽어 /w/{id}/, /en/w/{id}/, /ja/w/{id}/ 와 sitemap.xml의 병 페이지 구간을 다시 쓴다.
// 병·가격·이야기·번역을 고친 날에는 다시 돌리고 결과를 함께 커밋한다. 버셀에는 빌드가 없다(만든 파일을 그대로 올림).
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(__dirname,'..'),SITE='https://whiskybackbar.com';
const src=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/\r\n/g,'\n');

// 1) index.html에서 자료와 번역 함수를 그대로 가져온다(같은 내용을 두 군데에 적지 않으려고)
const one=name=>{const m=new RegExp('^const '+name+' ?= ?.*$','m').exec(src);if(!m)throw new Error('없음: '+name);return m[0]};
const block=(from,to)=>{const i=src.indexOf(from);if(i<0)throw new Error('없음: '+from);const j=src.indexOf(to,i);if(j<0)throw new Error('끝 없음: '+from);return src.slice(i,j+to.length)};
const code=[block('const B = [','\n];'),one('SP'),one('CK'),one('PRICE'),one('PRICE_ASOF'),one('JPY_ASOF'),one('JPY'),one('USD_ASOF'),one('USD'),one('DF'),one('LIM'),one('DISC'),one('DFX'),
  block('const DIST={','}};'),one('distOf'),'function won(v)'+block('function won(v)','\n').slice('function won(v)'.length),one('yen'),
  'const I18N={d:null,pat:[],names:new Map(),cache:new Map()},HAN=/[가-힣]/;',block('function splitTop','\n  return null}'),
  'globalThis.X={B,SP,CK,PRICE,PRICE_ASOF,JPY_ASOF,JPY,USD_ASOF,USD,DF,LIM,DISC,DFX,DIST,distOf,won,yen,I18N,trS};'].join('\n');
const ctx={};vm.createContext(ctx);vm.runInContext(code,ctx);const X=ctx.X;
const B=X.B;if(B.length<300)throw new Error('병 수가 이상함: '+B.length);

const esc=x=>String(x==null?'':x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const dict={};for(const l of ['en','ja'])dict[l]=JSON.parse(fs.readFileSync(path.join(root,'i18n',l+'.json'),'utf8'));
const miss={en:new Set(),ja:new Set()};
function useLang(l){X.I18N.cache.clear();X.I18N.names.clear();if(l==='ko'){X.I18N.d=null;return}
  X.I18N.d=dict[l];X.I18N.pat=(dict[l].p||[]).map(([re,out])=>[new RegExp(re),out]);for(const o of B.concat(X.SP,X.CK))if(o.n&&o.e)X.I18N.names.set(o.n,o.e)}
// 한국어 원문을 그 언어로. 사전에 없으면 한국어 그대로 두고 빠진 것으로 센다.
function T(l,s){if(l==='ko'||!s)return s;const r=X.trS(s);if(r==null){miss[l].add(s);return s}return r}

// 2) 페이지에만 쓰는 고정 문구
const UI={
 ko:{site:'위스키 백바',home:'/',title:o=>`${o.n} (${o.e}): 맛·숙성·이야기 | 위스키 백바`,taste:'테이스팅 노트',nose:'향',pal:'맛',fin:'여운',drink:'마시기',cask:'숙성 통',design:'병 디자인',story:'알아 두면 좋은 이야기',maker:n=>`${n} 이야기`,
   price:'국내 병 소매가',bottle:ml=>`${ml}ml 한 병`,pnote:(asof,srcs)=>`${asof} 조사 · ${srcs} 기준.`,disc:'이 사이트는 술을 팔지 않습니다. 표시한 가격은 이 사이트의 판매 가격이 아니라 여러 판매처에서 모은 참고 정보입니다. 정확하지 않을 수 있고, 실제 가격은 판매처와 시기에 따라 다릅니다. 바에서 파는 한 잔 값은 그 바의 메뉴를 확인하세요.',noprice:'아직 믿을 만한 국내 판매가를 찾지 못했습니다.',
   go:'선반에서 보기: 비슷한 병·칵테일·내 노트',sib:'같은 증류소의 다른 병',near:'같은 지역의 다른 병',all:'위스키 전체 목록',lim:'한정판',dfx:'면세 전용',
   foot:'19세 미만 청소년에게 술을 판매·제공할 수 없습니다. 지나친 음주는 건강에 해롭습니다. Google 광고가 나올 수 있으며, 병 선택·설명·가격은 광고와 관계없이 정리한 참고 정보입니다.',src:'원본',cpy:'© 2026 위스키 백바. 글·번역·그림·자료를 허락 없이 복제하거나 다시 배포할 수 없습니다.',terms:['이용 안내·저작권','/terms.html'],
   desc:o=>`${o.n}(${o.e}): ${o.r}, ${o.t}, ${abvOf(o,x=>x)}. 향 ${o.nose}. 맛 ${o.pal}. 숙성 통, 병 디자인, 국내 병 소매가 범위.`,
   list:'위스키 전체 목록',listd:'위스키 백바에 진열한 위스키를 이름순으로 모았습니다. 병을 누르면 맛·숙성 통·이야기·국내 병 소매가를 볼 수 있습니다.'},
 en:{site:'Whisky Back Bar',home:'/?lang=en',title:o=>`${o.e}: tasting notes, casks and story | Whisky Back Bar`,taste:'Tasting notes',nose:'Nose',pal:'Palate',fin:'Finish',drink:'Serve',cask:'Casks',design:'Bottle design',story:'Good to know',maker:n=>`The story of ${n}`,
   price:'Retail price in Korea',bottle:ml=>`${ml}ml bottle`,pnote:(asof,srcs)=>`Surveyed ${asof}.`,disc:"This site does not sell alcohol. The prices shown are not our selling prices but reference information collected from several retailers. They may not be accurate, and actual prices vary by shop and over time. For the price of a glass at a bar, check that bar's menu.",noprice:'No reliable retail price in Korea has been found yet.',
   go:'See it on the shelf: similar bottles, cocktails, my notes',sib:'More from the same maker',near:'More from the same region',all:'All whiskies',lim:'Limited edition',dfx:'Travel retail',
   foot:'Alcohol may not be sold or served to minors. Excessive drinking is harmful to your health. Google ads may appear; bottle selection, descriptions and prices are reference information compiled independently of the ads. The original text is Korean; this translation is for reference.',src:'Source',cpy:'© 2026 Whisky Back Bar. Text, translations, images and data may not be copied or redistributed without permission.',terms:['Terms & copyright','/terms.html#en'],
   desc:(o,t)=>`${o.e}: ${t(o.r)}, ${t(o.t)}, ${abvOf(o,t)}. Nose: ${t(o.nose)}. Palate: ${t(o.pal)}. Casks, bottle design and US retail price.`,
   list:'All whiskies',listd:'Every whisky on the Whisky Back Bar shelf, in alphabetical order. Open a bottle for tasting notes, casks, its story and the US retail price.'},
 ja:{site:'ウイスキー・バックバー',home:'/?lang=ja',title:o=>`${o.e}：味わい・熟成樽・ストーリー | ウイスキー・バックバー`,taste:'テイスティングノート',nose:'香り',pal:'味わい',fin:'余韻',drink:'飲み方',cask:'熟成樽',design:'ボトルデザイン',story:'知っておきたい話',maker:n=>`${n}の物語`,
   price:'日本での小売価格',bottle:ml=>`${ml}ml 1本`,pnote:(asof,srcs)=>`${asof}調査 · ${srcs} 基準。最安値から掲載店の中央値までの範囲です。`,disc:'当サイトではお酒を販売していません。表示価格は当サイトの販売価格ではなく、複数の販売店から集めた参考情報です。正確でない場合があり、実際の価格は販売店や時期によって異なります。バーで提供される1杯の価格は、そのバーのメニューをご確認ください。',noprice:'日本の販売店で確認できた価格がまだありません。',
   kr:'韓国での小売価格（参考）',go:'棚で見る：似たボトル・カクテル・マイノート',sib:'同じ造り手のボトル',near:'同じ地域のボトル',all:'ウイスキー一覧',lim:'限定品',dfx:'免税店限定',
   foot:'20歳未満の飲酒は法律で禁じられています。飲みすぎは健康を害します。Google 広告が表示されることがあります。ボトルの選定・説明・価格は広告とは関係なくまとめた参考情報です。原文は韓国語で、翻訳は参考用です。',src:'出典',cpy:'© 2026 ウイスキー・バックバー。文章・翻訳・画像・データの無断複製・再配布を禁じます。',terms:['利用案内・著作権','/terms.html#ja'],
   desc:(o,t)=>`${o.e}：${t(o.r)}、${t(o.t)}、${abvOf(o,t)}。香り：${t(o.nose)}。味わい：${t(o.pal)}。熟成樽、ボトルデザイン、小売価格の目安。`,
   list:'ウイスキー一覧',listd:'ウイスキー・バックバーの棚に並ぶウイスキーをアルファベット順にまとめました。ボトルを開くと味わい・熟成樽・ストーリー・小売価格の目安を見られます。'}};
const orig=(l,u,id,U=url)=>`<br>${u.src}: <a href="${U(l,id)}">${U(l,id).replace('https://','')}</a> · ${u.cpy} <a href="${u.terms[1]}">${u.terms[0]}</a>`; // 베껴 가도 원본 주소가 따라가게
const pre=l=>l==='ko'?'':'/'+l;                       // 주소 앞머리
const url=(l,id)=>`${SITE}${pre(l)}/w/${id?id+'/':''}`;
const asofEn=s=>{const m=/(\d+)년 (\d+)월/.exec(s);return m?['January','February','March','April','May','June','July','August','September','October','November','December'][m[2]-1]+' '+m[1]:s};
const num=n=>Number(n).toLocaleString('en-US');
const CSS=`:root{--bg:#0a0807;--ink:#f5eee5;--ink-2:#c8bdb0;--ink-3:#8f8478;--line:rgba(255,236,210,.10);--amber:#f2aa4c}
@font-face{font-family:Pretendard;src:url(/fonts/PretendardVariable-subset.woff2) format('woff2');font-weight:45 920;font-display:swap}
@font-face{font-family:'Pretendard JP';src:url(/fonts/PretendardJPVariable-subset.woff2) format('woff2');font-weight:45 930;font-display:swap}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:Pretendard,system-ui,-apple-system,'Segoe UI',sans-serif;line-height:1.65;overflow-wrap:anywhere}
html[lang=ko] body{word-break:keep-all}html[lang=ja] body{font-family:'Pretendard JP',Pretendard,'Hiragino Sans','Yu Gothic UI',system-ui,sans-serif}
main{max-width:680px;margin:0 auto;padding:18px 20px 48px}a{color:var(--amber)}
nav{font-size:13px;color:var(--ink-3);margin-bottom:14px}nav a{color:var(--ink-2);text-decoration:none}
.hero{display:flex;gap:18px;align-items:flex-end;border-bottom:1px solid var(--line);padding-bottom:18px}
.hero img{height:200px;width:auto;max-width:38%;object-fit:contain;filter:drop-shadow(0 0 22px rgba(242,170,76,.25))}
h1{font-size:26px;margin:0 0 2px;line-height:1.25}.en{color:var(--ink-3);font-size:14px;margin:0 0 10px}
.meta,.sib{display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0;list-style:none}
.meta li{font-size:12.5px;color:var(--ink-2);border:1px solid var(--line);border-radius:999px;padding:3px 10px}
h2{font-size:15px;margin:26px 0 8px}p{margin:0 0 8px;color:var(--ink-2)}
dl{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:0;color:var(--ink-2)}dt{color:var(--ink-3)}dd{margin:0}
.price b{color:var(--ink);font-size:18px}.note{font-size:12.5px;color:var(--ink-3)}
.disc{margin-top:10px;padding:9px 11px;border:1px solid var(--line);border-radius:10px;font-size:12.5px;line-height:1.6;color:var(--ink-2)}
.go{display:inline-block;margin-top:22px;background:var(--amber);color:#120d09;font-weight:700;text-decoration:none;border-radius:999px;padding:10px 18px}
.sib a{display:block;font-size:13px;color:var(--ink-2);text-decoration:none;border:1px solid var(--line);border-radius:999px;padding:4px 11px}
.lang{float:right;font-size:12px}.lang a{color:var(--ink-3);text-decoration:none;margin-left:8px}
footer{margin-top:34px;border-top:1px solid var(--line);padding-top:14px;font-size:12px;color:var(--ink-3)}
.lead{font-size:16px;color:var(--ink);margin:14px 0 4px}.kicker{font-size:12px;letter-spacing:.08em;color:var(--amber);margin:0 0 6px}
article h2{font-size:17px;margin:30px 0 8px;color:var(--ink)}article p{font-size:15px;line-height:1.8}
.box{border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:14px 0}.box dt{color:var(--ink)}
@media(max-width:520px){.box dl{grid-template-columns:1fr;gap:2px}.box dd{margin-bottom:8px}}
.pick{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px}
.pick a{display:flex;flex-direction:column;align-items:center;gap:6px;text-decoration:none;color:var(--ink-2);border:1px solid var(--line);border-radius:12px;padding:12px 8px;font-size:13px;text-align:center}
.pick img{height:110px;width:auto}.pick small{color:var(--ink-3);font-size:12px}
.reads{list-style:none;margin:0;padding:0}.reads li{border-bottom:1px solid var(--line);padding:14px 0}.reads a{font-size:17px;font-weight:700;text-decoration:none;color:var(--ink)}.reads p{margin:4px 0 0;font-size:14px}
.rel{margin-top:22px;font-size:13.5px}`;
// 읽을거리 글(tools/reads.js): 병 페이지와 같은 틀로 /read/{slug}/ 를 만든다
const READS=require('./reads.js'),LI={ko:0,en:1,ja:2};
const RU={ko:{name:'읽을거리',listd:'위스키를 고를 때 자주 만나는 낱말과 궁금한 점을 짧은 글로 정리했습니다.',shelf:'선반에서 찾아보기',next:'이어서 읽기',rel:'읽을거리'},
  en:{name:'Reading',listd:'Short articles on the words and questions that come up when choosing a whisky.',shelf:'On the shelf',next:'Read next',rel:'Reading'},
  ja:{name:'読みもの',listd:'ウイスキーを選ぶときによく出会う言葉や疑問を、短い記事にまとめました。',shelf:'棚で探す',next:'続けて読む',rel:'読みもの'}};
const rurl=(l,slug)=>`${SITE}${pre(l)}/read/${slug?slug+'/':''}`;
const rlangs=(l,slug)=>`<span class="lang">${['ko','en','ja'].filter(x=>x!==l).map(x=>`<a href="${pre(x)}/read/${slug?slug+'/':''}" hreflang="${x}">${x.toUpperCase()}</a>`).join('')}</span>`;
const relOf=o=>o.p>=2?'peat':o.sy>=2?'sherry-cask':/버번|라이|테네시|아메리칸/.test(o.t)?'types':'label';   // 병 페이지 아래 '관련 글' 한 줄
const rel=(l,o)=>{const a=READS.find(x=>x.slug===relOf(o));return a?`<p class="rel">${RU[l].rel}: <a href="${pre(l)}/read/${a.slug}/">${esc(a.t[LI[l]])}</a></p>`:''};
function readPage(l,a){const u=UI[l],r=RU[l],i=LI[l],byId=Object.fromEntries(B.map(o=>[o.id,o]));
  const ld=`<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'Article',headline:a.t[i],description:a.d[i],inLanguage:l,datePublished:a.date,dateModified:a.date,mainEntityOfPage:rurl(l,a.slug),image:SITE+'/og.jpg',author:{'@type':'Organization',name:u.site,url:SITE+'/'},publisher:{'@type':'Organization',name:u.site,url:SITE+'/'}}).replace(/</g,'\\u003c')}</script>`;
  const secs=a.s.map(s=>`<h2>${esc(s.h[i])}</h2>${s.box?`<div class="box"><dl>${s.box.map(b=>`<dt>${esc(b[0][i])}</dt><dd>${esc(b[1][i])}</dd>`).join('')}</dl></div>`:''}${(s.p||[]).map(p=>`<p>${esc(p[i])}</p>`).join('')}`).join('\n');
  const picks=a.picks.map(([id,n])=>{const o=byId[id];if(!o)throw new Error('글에 없는 병: '+id);const nm=l==='ko'?o.n:o.e;return `<li><a href="${pre(l)}/w/${id}/"><img src="/bottles/${id}.webp" alt="${esc(nm)}" height="110" loading="lazy">${esc(nm)}<small>${esc(n[i])}</small></a></li>`}).join('');
  const home=u.home+(a.go[1]?(u.home.includes('?')?'&':'?')+'fam='+a.go[1]:'')+a.go[2];
  return head(l,`${a.t[i]} | ${u.site}`,a.d[i],a.slug,[[u.site,SITE+u.home],[r.name,rurl(l,'')],[a.t[i],rurl(l,a.slug)]],rurl,ld)+`
<nav>${rlangs(l,a.slug)}<a href="${u.home}">${u.site}</a> › <a href="${pre(l)}/read/">${r.name}</a> › ${esc(a.t[i])}</nav>
<article><p class="kicker">${r.name} · ${esc(a.k[i])}</p><h1>${esc(a.t[i])}</h1><p class="lead">${esc(a.d[i])}</p>
${secs}
<h2>${r.shelf}</h2><p>${esc(a.pk[i])}</p><ul class="pick">${picks}</ul>
<p><a class="go" href="${home}">${esc(a.go[0][i])}</a></p>
<h2>${r.next}</h2><ul class="sib">${READS.filter(x=>x!==a).map(x=>`<li><a href="${pre(l)}/read/${x.slug}/">${esc(x.t[i])}</a></li>`).join('')}</ul></article>
<footer>${u.foot}${orig(l,u,a.slug,rurl)}</footer></main></body></html>\n`}
function readList(l){const u=UI[l],r=RU[l],i=LI[l];
  return head(l,`${r.name} | ${u.site}`,r.listd,'',[[u.site,SITE+u.home],[r.name,rurl(l,'')]],rurl)+`
<nav>${rlangs(l,'')}<a href="${u.home}">${u.site}</a> › ${r.name}</nav><h1>${r.name}</h1><p>${r.listd}</p>
<ul class="reads">${READS.map(a=>`<li><a href="${pre(l)}/read/${a.slug}/">${esc(a.t[i])}</a><p>${esc(a.d[i])}</p></li>`).join('')}</ul>
<footer>${u.foot}${orig(l,u,'',rurl)}</footer></main></body></html>\n`}
// 도수: 숫자면 %, 글이면 본 사이트와 같은 규칙(약 ○○만 % 붙임)으로 쓰고 번역한다
const abvOf=(o,t)=>typeof o.abv==='number'?o.abv+'%':t(o.abv+(String(o.abv).startsWith('약')?'%':''));
const crumbs=c=>c?`<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:c.map((x,i)=>({'@type':'ListItem',position:i+1,name:x[0],item:x[1]}))}).replace(/</g,'\\u003c')}</script>`:'';
const head=(l,title,desc,id,crumb,U=url,extra='')=>`<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${U(l,id)}">
${['ko','en','ja'].map(x=>`<link rel="alternate" hreflang="${x}" href="${U(x,id)}">`).join('')}<link rel="alternate" hreflang="x-default" href="${U('ko',id)}">
<meta property="og:type" content="article"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${U(l,id)}"><meta property="og:image" content="${SITE}/og.jpg"><meta property="og:site_name" content="${UI[l].site}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${SITE}/og.jpg">${crumbs(crumb)}
${extra}<link rel="icon" href="/favicon.ico"><meta name="theme-color" content="#0a0807"><link rel="stylesheet" href="/w/w.css"></head><body><main>`;
const langs=(l,id)=>`<span class="lang">${['ko','en','ja'].filter(x=>x!==l).map(x=>`<a href="${pre(x)}/w/${id?id+'/':''}" hreflang="${x}">${x.toUpperCase()}</a>`).join('')}</span>`;

function priceHTML(l,o,u){const p=X.PRICE[o.id]&&X.PRICE[o.id][0]!=null?X.PRICE[o.id]:null,j=X.JPY[o.id],d=X.DF[o.id];
  const krw=p?(l==='ko'?(()=>{const a=X.won(p[0]),b=X.won(p[1]);return a===b?`약 ${a} 원`:`약 ${a}~${b} 원`})():l==='en'?(p[0]===p[1]?`about KRW ${num(p[0])}`:`about KRW ${num(p[0])} to ${num(p[1])}`):(p[0]===p[1]?`約 ${num(p[0])}ウォン`:`約 ${num(p[0])}~${num(p[1])}ウォン`)):'';
  if(l==='ja'){const jt=j?(()=>{const a=X.yen(j[0]),b=X.yen(j[1]);return a===b?a:a+'~'+b.slice(1)})():'';
    return `<h2>${u.price}</h2>${j?`<p class="price"><b>約 ${jt}</b> <small>税込 · ${u.bottle(j[6]||700)}</small></p><p class="note">${u.pnote(X.JPY_ASOF,esc(j[3]))}</p>`:`<p class="note">${u.noprice}</p>`}${p?`<p class="note">${u.kr}: ${krw}（${u.bottle(p[6]||700)}）</p>`:''}${j||p?`<p class="disc">${u.disc}</p>`:''}`}
  if(l==='en'){const us=X.USD[o.id];const ut=us?(()=>{const a='$'+Math.round(us[0]),b='$'+Math.round(us[1]);return a===b?a:a+'~'+b.slice(1)})():'';
    const uc=us?({h:'checked at several shops',m:'checked at 2 shops',l:'one shop only, for reference'}[us[2]]||''):'';
    return `<h2>US retail price</h2>${us?`<p class="price"><b>About ${ut}</b> <small>${u.bottle(us[6]||750)}, before sales tax</small></p><p class="note">Surveyed ${X.USD_ASOF} · based on ${esc(us[3])} · ${uc}${us[5]?' · '+esc(us[5]):''}.</p>`:`<p class="note">Checking: we have not yet found a US shop price we can confirm.</p>`}${p?`<p class="note">Retail price in Korea (reference): ${krw} (${u.bottle(p[6]||700)})</p>`:''}${us||p?`<p class="disc">${u.disc}</p>`:''}`}
  let h=`<h2>${u.price}</h2>`;
  h+=p?`<p class="price"><b>${krw}</b> <small>${u.bottle(p[6]||700)}</small></p><p class="note">${u.pnote(l==='ko'?X.PRICE_ASOF:asofEn(X.PRICE_ASOF),esc(p[3]||''))}</p>`:`<p class="note">${u.noprice}</p>`;
  if(l==='ko'&&d)h+=`<p class="note"><b>면세점</b> 약 $${d[0]} · ${d[1]>=1000?(d[1]/1000)+'L':d[1]+'ml'} 한 병 · ${esc(d[2])} 정가(할인 전, 출국 때 받음) · ${esc(d[3])}</p>`;
  if(p||(l==='ko'&&d))h+=`<p class="disc">${u.disc}</p>`;
  return h}

function page(l,o){const u=UI[l],t=s=>T(l,s),name=l==='ko'?o.n:o.e,d=X.distOf(o);
  const sibs=(d?B.filter(x=>x.id!==o.id&&X.distOf(x)===d):B.filter(x=>x.id!==o.id&&x.r===o.r)).slice(0,8);
  const tags=[t(o.t),t(o.r),abvOf(o,t),t(o.age)].concat(X.LIM[o.id]?[u.lim]:[],X.DFX.has(o.id)?[u.dfx]:[]).filter(Boolean);
  const pk=X.PRICE[o.id]&&X.PRICE[o.id][0]!=null?X.PRICE[o.id]:null;
  const dko=l==='ko'?u.desc(o)+(pk?` 참고 가격 ${X.won(pk[0])}~${X.won(pk[1])} 원(판매 가격 아님).`:''):'';
  return head(l,u.title(o),l==='ko'?dko:u.desc(o,t),o.id,[[u.site,SITE+u.home],[u.all,url(l,'')],[name,url(l,o.id)]])+`
<nav>${langs(l,o.id)}<a href="${u.home}">${u.site}</a> › <a href="${pre(l)}/w/">${u.all}</a> › ${esc(name)}</nav>
<div class="hero"><img src="/bottles/${o.id}.webp" alt="${esc(name)}" height="200" loading="eager">
<div><h1>${esc(name)}</h1>${l==='ko'?`<p class="en">${esc(o.e)}</p>`:''}<ul class="meta">${tags.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div></div>
<h2>${u.taste}</h2><dl><dt>${u.nose}</dt><dd>${esc(t(o.nose))}</dd><dt>${u.pal}</dt><dd>${esc(t(o.pal))}</dd><dt>${u.fin}</dt><dd>${esc(t(o.fin))}</dd><dt>${u.drink}</dt><dd>${esc(t(o.drink))}</dd></dl>
<h2>${u.cask}</h2><p>${esc(t(o.cask))}</p>
<h2>${u.design}</h2><p>${esc(t(o.design))}</p>
<h2>${u.story}</h2><p>${esc(t(o.fact))}</p>
${d?`<h2>${esc(l==='ko'?u.maker(d.n):t(d.n+' 이야기'))}</h2><p>${esc(t(d.s))}</p>`:''}
${priceHTML(l,o,u)}
<p><a class="go" href="${u.home}#b-${o.id}">${u.go}</a></p>
${sibs.length?`<h2>${d?u.sib:u.near}</h2><ul class="sib">${sibs.map(x=>`<li><a href="${pre(l)}/w/${x.id}/">${esc(l==='ko'?x.n:x.e)}</a></li>`).join('')}</ul>`:''}
${rel(l,o)}
<footer>${u.foot}${orig(l,u,o.id)}</footer></main></body></html>\n`}

function listPage(l){const u=UI[l],rows=B.slice().sort((a,b)=>(l==='ko'?a.n.localeCompare(b.n,'ko'):a.e.localeCompare(b.e,'en')));
  return head(l,`${u.list} | ${u.site}`,u.listd,'',[[u.site,SITE+u.home],[u.all,url(l,'')]])+`
<nav>${langs(l,'')}<a href="${u.home}">${u.site}</a> › ${u.all}</nav><h1>${u.list}</h1><p>${u.listd}</p>
<ul class="sib">${rows.map(x=>`<li><a href="${pre(l)}/w/${x.id}/">${esc(l==='ko'?x.n:x.e)}</a></li>`).join('')}</ul>
<footer>${u.foot}${orig(l,u,'')}</footer></main></body></html>\n`}

// 3) 쓰기: 예전 결과를 지우고 다시 만든다(없어진 병의 페이지가 남지 않게)
const crypto=require('crypto'),LM=path.join(__dirname,'pages-lastmod.json'),lm=fs.existsSync(LM)?JSON.parse(fs.readFileSync(LM,'utf8')):{},today=new Date().toISOString().slice(0,10),lmNew={};
const stamp=(key,html)=>{const h=crypto.createHash('sha1').update(html).digest('hex').slice(0,12),old=lm[key];lmNew[key]=old&&old[0]===h?old:[h,today];return html};
const out=l=>path.join(root,l==='ko'?'w':path.join(l,'w'));let n=0;
for(const l of ['ko','en','ja']){useLang(l);fs.rmSync(out(l),{recursive:true,force:true});fs.mkdirSync(out(l),{recursive:true});
  if(l==='ko')fs.writeFileSync(path.join(out(l),'w.css'),CSS+'\n');   // 세 언어가 같은 스타일 파일을 쓴다
  fs.writeFileSync(path.join(out(l),'index.html'),stamp(l+'/',listPage(l)));
  for(const o of B){if(!/^[a-z0-9-]+$/.test(o.id))throw new Error('id 형식: '+o.id);const dir=path.join(out(l),o.id);fs.mkdirSync(dir);fs.writeFileSync(path.join(dir,'index.html'),stamp(l+'/'+o.id,page(l,o)));n++}}
const rout=l=>path.join(root,l==='ko'?'read':path.join(l,'read'));let rn=0;
for(const l of ['ko','en','ja']){fs.rmSync(rout(l),{recursive:true,force:true});fs.mkdirSync(rout(l),{recursive:true});
  fs.writeFileSync(path.join(rout(l),'index.html'),stamp(l+'/read/',readList(l)));rn++;
  for(const a of READS){if(!/^[a-z0-9-]+$/.test(a.slug))throw new Error('slug 형식: '+a.slug);const dir=path.join(rout(l),a.slug);fs.mkdirSync(dir);fs.writeFileSync(path.join(dir,'index.html'),stamp(l+'/read/'+a.slug,readPage(l,a)));rn++}}
fs.writeFileSync(LM,JSON.stringify(lmNew,null,0).replace(/\],/g,'],\n')+'\n');

// 4) sitemap.xml: 표시 사이 구간만 다시 쓴다
const sm=path.join(root,'sitemap.xml');let xml=fs.readFileSync(sm,'utf8');const A='<!-- W:START -->',Z='<!-- W:END -->';
const ent=id=>['ko','en','ja'].map(l=>`  <url><loc>${url(l,id)}</loc><lastmod>${lmNew[l+'/'+id][1]}</lastmod>${['ko','en','ja'].map(x=>`<xhtml:link rel="alternate" hreflang="${x}" href="${url(x,id)}"/>`).join('')}</url>`).join('\n');
const body=A+'\n'+[''].concat(B.map(o=>o.id)).map(ent).join('\n')+'\n'+Z;
xml=xml.includes(A)?xml.slice(0,xml.indexOf(A))+body+xml.slice(xml.indexOf(Z)+Z.length):xml.replace('</urlset>',body+'\n</urlset>');
const RA='<!-- R:START -->',RZ='<!-- R:END -->';
const rent=slug=>['ko','en','ja'].map(l=>`  <url><loc>${rurl(l,slug)}</loc><lastmod>${lmNew[l+'/read/'+slug][1]}</lastmod>${['ko','en','ja'].map(x=>`<xhtml:link rel="alternate" hreflang="${x}" href="${rurl(x,slug)}"/>`).join('')}</url>`).join('\n');
const rbody=RA+'\n'+[''].concat(READS.map(a=>a.slug)).map(rent).join('\n')+'\n'+RZ;
xml=xml.includes(RA)?xml.slice(0,xml.indexOf(RA))+rbody+xml.slice(xml.indexOf(RZ)+RZ.length):xml.replace('</urlset>',rbody+'\n</urlset>');
fs.writeFileSync(sm,xml);
console.log(`병 ${B.length}개 · 페이지 ${n+3}장 · 읽을거리 ${rn}장 · 번역 빠짐 en ${miss.en.size} · ja ${miss.ja.size}`);
if(process.argv.includes('--miss'))for(const l of ['en','ja'])for(const s of miss[l])console.log(l,'|',s);
