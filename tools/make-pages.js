// 병마다 검색에 잡히는 정적 페이지를 만든다: node tools/make-pages.js
// index.html의 병 자료와 i18n 사전을 읽어 /w/{id}/, /en/w/{id}/, /ja/w/{id}/ 와 sitemap.xml의 병 페이지 구간을 다시 쓴다.
// 병·가격·이야기·번역을 고친 날에는 다시 돌리고 결과를 함께 커밋한다. 버셀에는 빌드가 없다(만든 파일을 그대로 올림).
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(__dirname,'..'),SITE='https://whiskybackbar.com';
// 0) 앱(index.html) 안의 읽을거리 목록 RD를 reads.js에서 다시 써 넣는다(손으로 옮겨 적지 않게). 새 글이 앞, 같은 날이면 reads.js 순서.
//    w: 이 글에 나오는 병(picks + also), c: 이 글이 가리키는 칵테일. 앱의 relReads·ckRead와 아래 병 페이지 '관련 글'이 쓴다.
const READS=require('./reads.js'),LI={ko:0,en:1,ja:2};
const byDate=L=>L.map((a,k)=>[a,k]).sort((x,y)=>y[0].date.localeCompare(x[0].date)||x[1]-y[1]).map(x=>x[0]);
{const ix=path.join(root,'index.html'),raw=fs.readFileSync(ix,'utf8');
  const RDj=JSON.stringify(byDate(READS).map(a=>Object.assign({s:a.slug,k:a.k,t:a.t,d:a.d,w:[...new Set(a.picks.map(p=>p[0]).concat(a.also||[]))]},a.cocktails&&a.cocktails.length?{c:a.cocktails}:{})));
  const re=/^const RD=\[.*\];$/m;if(!re.test(raw))throw new Error('index.html에 const RD=[...]; 줄이 없음');
  const neu=raw.replace(re,()=>'const RD='+RDj+';');if(neu!==raw){fs.writeFileSync(ix,neu);console.log('index.html RD 다시 씀')}}
const src=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/\r\n/g,'\n');

// 1) index.html에서 자료와 번역 함수를 그대로 가져온다(같은 내용을 두 군데에 적지 않으려고)
const one=name=>{const m=new RegExp('^const '+name+' ?= ?.*$','m').exec(src);if(!m)throw new Error('없음: '+name);return m[0]};
const block=(from,to)=>{const i=src.indexOf(from);if(i<0)throw new Error('없음: '+from);const j=src.indexOf(to,i);if(j<0)throw new Error('끝 없음: '+from);return src.slice(i,j+to.length)};
const code=[block('const B = [','\n];'),one('SP'),one('CK'),one('PRICE'),one('PRICE_ASOF'),one('JPY_ASOF'),one('JPY'),one('USD_ASOF'),one('USD'),one('DF'),one('LIM'),one('DISC'),one('DFX'),
  block('const DIST={','}};'),one('distOf'),'function won(v)'+block('function won(v)','\n').slice('function won(v)'.length),one('yen'),
  'const I18N={d:null,pat:[],names:new Map(),cache:new Map()},HAN=/[가-힣]/;',block('function splitTop','\n  return null}'),
  one('PH'),one('RD'),one('relRead'),one('relRead2'),one('relReads'),
  'globalThis.X={B,SP,CK,PRICE,PRICE_ASOF,JPY_ASOF,JPY,USD_ASOF,USD,DF,LIM,DISC,DFX,DIST,distOf,won,yen,I18N,trS,relReads,PH};'].join('\n');
const ctx={};vm.createContext(ctx);vm.runInContext(code,ctx);const X=ctx.X;
const B=X.B;if(B.length<300)throw new Error('병 수가 이상함: '+B.length);
{const ids=new Set(B.map(o=>o.id)),cks=new Set(X.CK.map(c=>c.id));for(const a of READS){for(const id of (a.picks||[]).map(p=>p[0]).concat(a.also||[]))if(!ids.has(id))throw new Error(`글 ${a.slug}에 없는 병: ${id}`);for(const c of a.cocktails||[])if(!cks.has(c))throw new Error(`글 ${a.slug}에 없는 칵테일: ${c}`)}}

// 병 그림 주소: 앱과 같이 PH의 파일을 쓴다(한정판은 원래 병 그림을 같이 쓰는 경우가 있음)
const bimg=id=>'/'+((X.PH[id]&&X.PH[id].f)||'bottles/'+id+'.webp');
// 병 공유 그림: tools/make-og.js가 만든 og/w/{id}.jpg가 있으면 그것, 없으면 사이트 공유 그림
const ogImg=id=>fs.existsSync(path.join(root,'og','w',id+'.jpg'))?SITE+'/og/w/'+id+'.jpg':SITE+'/og.jpg';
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
const orig=(l,u,id,U=url,noNav)=>`<br>${noNav?'':`<a href="${pre(l)}/about/">${AB[l].name}</a> · <a href="${pre(l)}/read/">${RU[l].name}</a> · `}${u.src}: <a href="${U(l,id)}">${U(l,id).replace('https://','')}</a> · ${u.cpy} <a href="${u.terms[1]}">${u.terms[0]}</a>`; // 베껴 가도 원본 주소가 따라가게
const pre=l=>l==='ko'?'':'/'+l;                       // 주소 앞머리
const url=(l,id)=>`${SITE}${pre(l)}/w/${id?id+'/':''}`;
const asofEn=s=>{const m=/(\d+)년 (\d+)월/.exec(s);return m?['January','February','March','April','May','June','July','August','September','October','November','December'][m[2]-1]+' '+m[1]:s};
const num=n=>Number(n).toLocaleString('en-US');
const CSS=`html{-webkit-tap-highlight-color:transparent}:where(button,a,summary):active{transform:scale(.97)}@media (prefers-reduced-motion:reduce){:where(button,a,summary):active{transform:none;opacity:.75}}
img{-webkit-touch-callout:none;-webkit-user-drag:none;-webkit-user-select:none;user-select:none;pointer-events:none}
:root{--bg:#0a0807;--ink:#f5eee5;--ink-2:#c8bdb0;--ink-3:#8f8478;--line:rgba(255,236,210,.10);--amber:#f2aa4c}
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
.go{display:inline-block;margin-top:22px;background:var(--amber);color:#120d09;font-weight:700;text-decoration:none;border-radius:999px;padding:10px 18px}.gos{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.gos .go{margin-top:12px}.go2{background:none;color:var(--amber);border:1px solid var(--amber);letter-spacing:.08em}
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
.rel{margin-top:22px;font-size:13.5px}
.lblkey{margin-top:12px;padding:14px 16px;border:1px solid var(--line);border-radius:12px;font-size:14px;line-height:1.6}.lblkey>b{display:block;margin-bottom:8px;color:var(--amber);font-size:14px}.lblkey ol{margin:0;padding:0;list-style:none;display:grid;gap:8px}.lblkey li{display:flex;gap:10px;align-items:flex-start}.lblkey i{flex:none;width:22px;height:22px;border-radius:50%;background:var(--amber);color:#120d09;font:700 12.5px/22px sans-serif;text-align:center;font-style:normal;margin-top:1px}.lblkey li b{color:var(--ink)}.lblkey span{color:var(--ink-2)}
.cover{margin:14px 0 4px}.cover img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;border-radius:14px}
.cap{font-size:12px;color:var(--ink-3);margin:6px 0 0}.rmeta{font-size:13px;color:var(--ink-3);margin:8px 0 0}
.toc{border:1px solid var(--line);border-radius:12px;padding:12px 16px;margin:16px 0}.toc b{font-size:13px;color:var(--amber)}.toc ol{margin:6px 0 0;padding-left:20px;line-height:1.9;font-size:14px}.toc a{color:var(--ink);text-decoration:none}
.fig{border:1px solid var(--line);border-radius:12px;margin:22px 0 4px;padding:14px 10px 10px;text-align:center}.fig div{display:flex;justify-content:center;align-items:flex-end;gap:14px;flex-wrap:wrap}.fig img{height:130px;width:auto}
.cards{list-style:none;margin:10px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.cards.wide{grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}.cards.one{grid-template-columns:minmax(0,320px)}.cards.two{grid-template-columns:repeat(2,minmax(0,320px))}
.cards a{display:block;height:100%;border:1px solid var(--line);border-radius:12px;overflow:hidden;text-decoration:none;color:var(--ink)}.cards img{display:block;width:100%;height:auto;aspect-ratio:16/10;object-fit:cover}
.cards b{display:block;padding:9px 11px 2px;font-size:14px;word-break:keep-all}.cards small{display:block;padding:0 11px 11px;font-size:12.5px;line-height:1.55;color:var(--ink-3)}
.nums{list-style:none;margin:16px 0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.nums li{border:1px solid var(--line);border-radius:12px;padding:10px 4px;text-align:center}.nums b{display:block;font-size:22px;color:var(--amber)}.nums span{font-size:12px;color:var(--ink-3)}
.steps{list-style:none;margin:10px 0;padding:0;display:grid;gap:10px;counter-reset:s}.steps li{position:relative;border:1px solid var(--line);border-radius:12px;padding:12px 14px 12px 48px;font-size:14.5px;line-height:1.7;color:var(--ink-2)}
.steps li::before{counter-increment:s;content:counter(s);position:absolute;left:14px;top:13px;width:24px;height:24px;border-radius:50%;background:var(--amber);color:#120d09;font-weight:700;text-align:center;line-height:24px;font-size:13px}.steps b{display:block;color:var(--ink)}`;
// 읽을거리 목록에만 쓰는 스타일(병 페이지 전체가 바뀌지 않게 따로 둠)
const RCSS=`.chips{list-style:none;display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 4px;padding:0}.chips a{display:block;border:1px solid var(--line);border-radius:999px;padding:5px 12px;font-size:13px;color:var(--ink-2);text-decoration:none}.chips i{font-style:normal;color:var(--ink-3);margin-left:5px;font-size:12px}.chips a.on{background:var(--amber);border-color:var(--amber);color:#120d09;font-weight:700}.chips a.on i{color:#120d09}
.start{border:1px solid rgba(242,170,76,.35);background:rgba(242,170,76,.06);border-radius:14px;padding:14px 14px 6px;margin:16px 0 4px}.start h2{margin:0 0 2px;font-size:16px;color:var(--ink)}.start>p{margin:0 0 8px;font-size:12.5px;color:var(--ink-3)}
.mini{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:0 16px}.mini a{display:flex;gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--line);text-decoration:none;color:var(--ink)}.mini em{flex:none;width:24px;height:24px;border-radius:50%;background:var(--amber);color:#120d09;font-style:normal;font-weight:700;font-size:13px;line-height:24px;text-align:center}.mini img{flex:none;width:64px;height:40px;object-fit:cover;border-radius:6px}.mini b{font-size:13.5px;line-height:1.4}
.newbig{margin:10px 0 6px}.newbig a{position:relative;display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);border:1px solid var(--line);border-radius:12px;overflow:hidden;text-decoration:none;color:var(--ink)}.newbig img{display:block;width:100%;height:100%;aspect-ratio:16/10;object-fit:cover}.newbig i{position:absolute;top:8px;left:8px;background:var(--amber);color:#120d09;font-size:11px;font-weight:700;font-style:normal;padding:2px 7px;border-radius:6px}.newbig span{padding:12px 14px}.newbig b{display:block;font-size:16px;line-height:1.4;margin-bottom:4px}.newbig small{display:block;font-size:12.5px;line-height:1.6;color:var(--ink-3);margin-top:2px}
@media(max-width:560px){.newbig a{grid-template-columns:1fr}.newbig img{height:auto}}
.rg small{font-size:12px;color:var(--ink-3);font-weight:400;margin-left:6px}`;
// 소개 페이지 /about/ (ko·en·ja). 숫자는 index.html 자료에서 센다.
const AB={ko:{name:'소개',title:'위스키 백바 소개',d:'국내 위스키바 선반에서 자주 보는 병을 종류별로 진열하고, 병을 누르면 맛·도수·숙성 통·병 모양을 보여 주는 참고 페이지입니다.',
  intro:'바에서 메뉴판을 앞에 두고 고를 때, 처음 보는 병이 궁금할 때 쓰도록 만들었습니다. 술을 팔지 않는 참고용 페이지입니다.',
  n:['위스키','칵테일 술','칵테일'],use:'이렇게 쓰세요',steps:[['맛 카드로 좁히기','연기·셰리·과일처럼 끌리는 맛을 누르면 그 맛의 병만 선반에 남습니다.'],['병을 눌러 보기','맛 막대, 숙성 통, 소매가 범위, 바에서 주문하는 말을 한 화면에서 봅니다.'],['내 노트 남기기','마셔 본 병에 별점과 메모를 남기면 다음에 고를 때 선반에 연필 표시가 붙습니다. 노트는 이 기기에 저장되고, 로그인하면 다른 기기와 이어집니다.']],
  data:'자료와 가격 기준',datap:['맛 설명과 증류소 이야기는 일반적으로 알려진 내용을 새 문장으로 정리했고, 이야기는 두 곳 이상에서 확인되는 사실만 씁니다.','가격은 바에서 파는 한 잔 값이 아니라 국내 병 소매가 범위입니다. 판매처를 찾지 못한 병은 \'확인 중\'으로 두고, 환율로 바꿔 만든 가격은 쓰지 않습니다. 영어 화면은 미국 소매가, 일본어 화면은 일본 소매가를 먼저 보입니다.','병 그림은 실제 병 사진을 참고해 다시 그린 것이고, 읽을거리 삽화는 직접 만든 그림입니다.'],
  ad:'광고',adp:'운영비를 위해 Google 광고가 나올 수 있습니다. 병 선택·설명·가격은 광고와 관계없이 정리합니다. 바 전용 화면에는 광고를 두지 않습니다.',
  ct:'연락',ctp:'틀린 정보나 빠진 술은 위스키 백바 첫 화면의 병 상세 맨 아래 \'정보 수정·추가 요청\'으로 알려 주세요. 상표 관련 요청은 GitHub 이슈로 받습니다.',gh:'GitHub 이슈',go:'위스키 백바 보러 가기',pv:'개인정보 처리방침',read:'읽을거리'},
 en:{name:'About',title:'About Whisky Back Bar',d:'A reference page that sets out the bottles you often see on Korean whisky bar shelves by style. Tap a bottle to see its taste, strength, casks and bottle design.',
  intro:'It is made for choosing in front of a bar menu, or when you are curious about a bottle you have not seen before. This site is for reference only and does not sell alcohol.',
  n:['Whiskies','Cocktail spirits','Cocktails'],use:'How to use it',steps:[['Narrow it down by taste','Tap a taste card such as smoke, sherry or fruit, and only bottles with that taste stay on the shelf.'],['Open a bottle','See the taste bars, casks, retail price range and a phrase for ordering at the bar on one screen.'],['Keep your own notes','Add a rating and a memo to bottles you have tried, and a pencil mark appears on the shelf next time. Notes are saved on this device and carry over to other devices when you sign in.']],
  data:'Data and price principles',datap:['Taste descriptions and distillery stories are written in our own words from generally known information, and stories only use facts confirmed in two or more sources.','Prices are retail bottle price ranges, not the price of a glass at a bar. Bottles without a confirmed retailer are marked "Checking", and we never convert prices with exchange rates. The English screen shows US retail prices first, and the Japanese screen shows Japanese retail prices first.','Bottle images are redrawn from photos of the real bottles, and the reading illustrations are our own artwork.'],
  ad:'Ads',adp:'Google ads may appear to cover running costs. Bottle selection, descriptions and prices are compiled independently of the ads. Bar pages show no ads.',
  ct:'Contact',ctp:'If you find wrong information or a missing bottle, use "Request a correction or addition" at the bottom of a bottle page on the main screen. Trademark requests are handled through GitHub issues.',gh:'GitHub issues',go:'Go to Whisky Back Bar',pv:'Privacy policy',read:'Reading'},
 ja:{name:'このサイトについて',title:'ウイスキー・バックバーについて',d:'韓国のウイスキーバーの棚でよく見るボトルを種類別に並べ、ボトルを押すと味わい・度数・熟成樽・ボトルデザインを見られる参考ページです。',
  intro:'バーでメニューを前に選ぶとき、初めて見るボトルが気になったときに使えるように作りました。お酒を販売しない参考用のページです。',
  n:['ウイスキー','カクテル用のお酒','カクテル'],use:'使い方',steps:[['味のカードで絞り込む','スモーク・シェリー・フルーツなど、気になる味のカードを押すと、その味のボトルだけが棚に残ります。'],['ボトルを開く','味のバー、熟成樽、小売価格の目安、バーでの注文のしかたを一つの画面で見られます。'],['マイノートを残す','飲んだボトルに星とメモを残すと、次に選ぶとき棚に鉛筆の印が付きます。ノートはこの端末に保存され、ログインすると他の端末とつながります。']],
  data:'資料と価格の基準',datap:['味わいの説明と蒸溜所のストーリーは、一般に知られている内容を新しい文章でまとめ、ストーリーは二つ以上の資料で確認できる事実だけを書いています。','価格はバーの1杯の値段ではなく、ボトルの小売価格の目安です。販売店が見つからないボトルは「確認中」とし、為替レートで換算した価格は使いません。日本語の画面では日本での小売価格を先に表示します。','ボトルの絵は実際のボトルの写真を参考に描き直したもので、読みもののイラストはオリジナルです。'],
  ad:'広告',adp:'運営費のため Google 広告が表示されることがあります。ボトルの選定・説明・価格は広告とは関係なくまとめています。バー専用の画面には広告を置きません。',
  ct:'お問い合わせ',ctp:'誤った情報や載っていないお酒は、トップ画面のボトル詳細のいちばん下にある「情報の修正・追加リクエスト」からお知らせください。商標に関するご依頼は GitHub の Issue で受け付けています。',gh:'GitHub の Issue',go:'ウイスキー・バックバーを見る',pv:'プライバシーポリシー',read:'読みもの'}};
const aurl=(l)=>`${SITE}${pre(l)}/about/`;
function aboutPage(l){const u=UI[l],a=AB[l],nums=[B.length,X.SP.length,X.CK.length];
  return head(l,`${a.title} | ${u.site}`,a.d,'',[[u.site,SITE+u.home],[a.name,aurl(l)]],(x)=>aurl(x),'',SITE+'/img/read/about.webp')+`
<nav><span class="lang">${['ko','en','ja'].filter(x=>x!==l).map(x=>`<a href="${pre(x)}/about/" hreflang="${x}">${x.toUpperCase()}</a>`).join('')}</span><a href="${u.home}">${u.site}</a> › ${a.name}</nav>
<article><h1>${a.title}</h1>
<figure class="cover"><img src="/img/read/about.webp" alt="" width="1200" height="675"></figure>
<p class="lead">${a.d}</p><p>${a.intro}</p>
<ul class="nums">${nums.map((v,k)=>`<li><b>${v}</b><span>${a.n[k]}</span></li>`).join('')}</ul>
<h2>${a.use}</h2><ol class="steps">${a.steps.map(s=>`<li><b>${s[0]}</b>${s[1]}</li>`).join('')}</ol>
<h2>${a.data}</h2>${a.datap.map(p=>`<p>${esc(p)}</p>`).join('')}
<h2>${a.ad}</h2><p>${a.adp}</p>
<h2>${a.ct}</h2><p>${esc(a.ctp)} <a href="https://github.com/newhead84/mybackbar/issues">${a.gh}</a></p>
<p class="gos"><a class="go" href="${u.home}">${a.go}</a><a class="go go2" href="${pre(l)}/read/">STORY</a></p>
<p class="note"><a href="/privacy.html">${a.pv}</a></p></article>
<footer>${u.foot}${orig(l,u,'',(x)=>aurl(x),1)}</footer></main></body></html>\n`}
// 읽을거리 글(tools/reads.js): 병 페이지와 같은 틀로 /read/{slug}/ 를 만든다
const RU={ko:{name:'읽을거리',listd:'위스키를 고를 때 자주 만나는 낱말과 궁금한 점을 짧은 글로 정리했습니다.',shelf:'선반에서 찾아보기',next:'이어서 읽기',rel:'이 병과 이어지는 글',toc:'이 글의 차례',fig:'이 글에 나오는 병',min:n=>`읽는 데 ${n}분`,ym:d=>`${+d.slice(0,4)}년 ${+d.slice(5,7)}월`,cov:'사진',
    all:'전체',start:'처음이라면 이 순서로',startd:'네 편을 차례로 읽으면 메뉴판과 라벨이 읽힙니다.',neu:'새 글',cnt:k=>`${k}편`,cats:'카테고리'},
  en:{name:'Reading',listd:'Short articles on the words and questions that come up when choosing a whisky.',shelf:'On the shelf',next:'Read next',rel:'Read more about this bottle',toc:'In this article',fig:'Bottles in this article',min:n=>`${n} min read`,ym:d=>['January','February','March','April','May','June','July','August','September','October','November','December'][+d.slice(5,7)-1]+' '+d.slice(0,4),cov:'Photo',
    all:'All',start:'New here? Read these in order',startd:'Four short pieces that make bar menus and labels easier to read.',neu:'New',cnt:k=>k===1?'1 article':`${k} articles`,cats:'Categories'},
  ja:{name:'読みもの',listd:'ウイスキーを選ぶときによく出会う言葉や疑問を、短い記事にまとめました。',shelf:'棚で探す',next:'続けて読む',rel:'このボトルにつながる記事',toc:'この記事の目次',fig:'この記事に出てくるボトル',min:n=>`${n}分で読めます`,ym:d=>`${+d.slice(0,4)}年${+d.slice(5,7)}月`,cov:'写真',
    all:'すべて',start:'はじめての方はこの順番で',startd:'この4本を順に読めば、メニューやラベルが読みやすくなります。',neu:'新着',cnt:k=>`${k}本`,cats:'カテゴリー'}};
const rurl=(l,slug)=>`${SITE}${pre(l)}/read/${slug?slug+'/':''}`;
const rlangs=(l,slug)=>`<span class="lang">${['ko','en','ja'].filter(x=>x!==l).map(x=>`<a href="${pre(x)}/read/${slug?slug+'/':''}" hreflang="${x}">${x.toUpperCase()}</a>`).join('')}</span>`;
// 표지 사진 출처(자료 폴더 '사진 픽사베이 2026-12-06/출처.md'). 표지를 바꾸면 같이 고친다.
const COVBY={glen:'Scozzy','sherry-cask':'Pexels','order-at-bar':'Michelle-Maria',peat:'bernswaelz',types:'Hans','japanese-whisky':'saxonrider','highball-mizuwari':'miguelbarrera3',glossary:'Broesis','how-whisky-is-made':'eitamasui','how-to-drink':'StockSnap'};
// 읽을거리 카테고리(2026-12-06 MOON 승인, 자료 폴더 '읽을거리/카테고리 제안.md'). 글마다 reads.js의 cat 하나. 글이 없는 칸은 목록에 보이지 않는다.
const CAT=[['basics',['기초','Basics','基本']],['taste',['맛과 통','Taste and casks','味と樽']],['place',['증류소와 지역','Distilleries and regions','蒸溜所と産地']],['bottle',['병과 브랜드','Bottles and brands','ボトルと銘柄']],
  ['drink',['마시는 법과 칵테일','Drinks and cocktails','飲み方とカクテル']],['japan',['일본 위스키','Japanese whisky','日本のウイスキー']],['season',['계절과 행사','Seasons and occasions','季節と行事']]];
for(const a of READS)if(!CAT.find(c=>c[0]===a.cat))throw new Error(`글 ${a.slug}의 cat이 없거나 틀림: ${a.cat}`);
{const st=READS.filter(a=>a.start).map(a=>a.start).sort();if(st.join()!=='1,2,3,4')throw new Error('start(처음 읽기)는 1~4가 한 번씩: '+st)}
const RG=CAT.map(c=>[c[0],c[1],byDate(READS.filter(a=>a.cat===c[0])).map(a=>a.slug)]).filter(g=>g[2].length);   // 카테고리 안은 새 글 먼저
const rgOf=slug=>RG.find(g=>g[2].includes(slug));
const START=READS.filter(a=>a.start).sort((x,y)=>x.start-y.start);
const catName=(a,i)=>CAT.find(c=>c[0]===a.cat)[1][i];
const NEXT1={'how-to-drink':'highball-mizuwari'};   // 글 안에서 '따로 정리한 글'이라고 가리킨 글을 맨 앞에
const nextOf=a=>{const g=rgOf(a.slug)[2],ord=[...(NEXT1[a.slug]?[NEXT1[a.slug]]:[]),...g,...RG.flatMap(x=>x[2]).filter(x=>!g.includes(x))];return [...new Set(ord)].filter(x=>x!==a.slug).map(x=>READS.find(r=>r.slug===x))};
// 라벨 글 표지(직접 찍은 사진, 번호는 그림에 찍음)의 번호별 설명
const LBLKEY={"ko":["사진 속 라벨 읽기",[["증류소·브랜드 이름","킬커란, 글렌알라키. 만든 곳의 이름을 가장 크게 적습니다."],["산지","캠벨타운, 스페이사이드. 스코틀랜드 안의 위스키 산지 이름입니다."],["종류","싱글 몰트 스카치 위스키. 한 증류소에서 보리 몰트만으로 만든 스코틀랜드 위스키라는 뜻입니다."],["숙성 연수","12 YEARS OLD. 병에 든 원액 가운데 가장 어린 것도 12년 넘게 익었다는 뜻입니다. 킬커란 병처럼 연수를 적지 않은 병도 있습니다."],["도수","58.3%, 46%. 40~46%가 흔하고, 58.3%처럼 높으면 물을 거의 타지 않고 병에 담은 경우가 많습니다."],["용량","70cl/700ml. 70cl과 700ml은 같은 양입니다."],["맛 표시","HEAVILY PEATED. 피트(이탄) 연기 맛이 강하다는 뜻입니다."],["스몰 배치","SMALL BATCH. 적은 양씩 묶어 병에 담았다는 표시입니다. 묶음마다 맛이 조금씩 다를 수 있습니다."],["만드는 방식","NO COLOUR ADDED는 색을 맞추는 캐러멜 색소를 넣지 않았다는 뜻이고, NON-CHILL FILTERED는 차갑게 식혀 거르는 과정(냉각 여과)을 거치지 않았다는 뜻입니다."]]],"en":["Reading the labels in the photo",[["Distillery or brand","Kilkerran, GlenAllachie. The maker’s name is usually the largest text."],["Region","Campbeltown, Speyside. Whisky regions within Scotland."],["Type","Single malt Scotch whisky: Scotch made only from malted barley at a single distillery."],["Age","12 Years Old: even the youngest whisky in the bottle was matured for at least 12 years. Some bottles, like the Kilkerran, carry no age."],["Strength","58.3%, 46%. 40 to 46% is common; a figure as high as 58.3% usually means little or no water was added before bottling."],["Volume","70cl/700ml. 70cl and 700ml are the same amount."],["Style","Heavily Peated: a strong peat smoke character."],["Small batch","Bottled in small lots; the taste can vary slightly from batch to batch."],["Production notes","No Colour Added means no caramel colouring was used; Non-Chill Filtered means the whisky was not chilled and filtered before bottling."]]],"ja":["写真のラベルを読む",[["蒸溜所・ブランド名","キルケラン、グレンアラヒー。造り手の名前がいちばん大きく書かれます。"],["産地","キャンベルタウン、スペイサイド。スコットランドの中のウイスキー産地の名前です。"],["種類","シングルモルト・スコッチウイスキー。ひとつの蒸溜所で大麦麦芽だけから造ったスコットランドのウイスキーという意味です。"],["熟成年数","12 YEARS OLD。瓶の中でいちばん若い原酒も12年以上熟成したという意味です。キルケランのように年数を書かないボトルもあります。"],["度数","58.3%、46%。40〜46%が一般的で、58.3%のように高いものは、ほとんど加水せずに瓶詰めした場合が多いです。"],["容量","70cl/700ml。70clと700mlは同じ量です。"],["味の表示","HEAVILY PEATED。ピート（泥炭）のスモーキーさが強いという意味です。"],["スモールバッチ","SMALL BATCH。少量ずつまとめて瓶詰めしたという表示です。バッチごとに味が少し違うことがあります。"],["造り方","NO COLOUR ADDEDは色を整えるカラメル色素を加えていないこと、NON-CHILL FILTEREDは冷やしてろ過する工程（冷却ろ過）をしていないことを表します。"]]]};
const covCap=(l,slug)=>COVBY[slug]?`<figcaption class="cap">${RU[l].cov}: ${COVBY[slug]} · Pixabay</figcaption>`:slug==='label'?`<figcaption class="lblkey"><b>${LBLKEY[l][0]}</b><ol>${LBLKEY[l][1].map((x,i)=>`<li><i>${i+1}</i><span><b>${esc(x[0])}</b> ${esc(x[1])}</span></li>`).join('')}</ol></figcaption>`:'';
const cover=slug=>`/img/read/${slug}.webp`;   // 글 표지 삽화(1200×675, 직접 만든 그림)
// 병 페이지 아래 '관련 글' 두 편은 앱과 같은 relReads(index.html)를 쓴다: 그 병이 선반(picks)·also에 오른 글을 새 글부터, 모자라면 병 정보로 고르는 규칙.
const card=(l,a,i)=>`<li><a href="${pre(l)}/read/${a.slug}/"><img src="${cover(a.slug)}" alt="" width="1200" height="675" loading="lazy"><b>${esc(a.t[i])}</b><small>${esc(a.k[i])} · ${RU[l].min(rmin(l,a))}</small></a></li>`;
const rel=(l,o)=>{const L=X.relReads(o).map(k=>READS.find(x=>x.slug===k)).filter(Boolean);return L.length?`<h2>${RU[l].rel}</h2><ul class="cards two">${L.map(a=>card(l,a,LI[l])).join('')}</ul>`:''};
// 읽는 시간: 한국어·일본어는 500자, 영어는 220단어에 1분
function rmin(l,a){const i=LI[l],txt=[a.d[i]].concat(...a.s.map(s=>[s.h[i]].concat((s.p||[]).map(p=>p[i]),(s.box||[]).map(b=>b[0][i]+b[1][i])))).join(' ');
  return Math.max(1,Math.round(l==='en'?txt.split(/\s+/).length/220:txt.replace(/\s/g,'').length/500))}
function readPage(l,a){const u=UI[l],r=RU[l],i=LI[l],byId=Object.fromEntries(B.map(o=>[o.id,o]));
  const ld=`<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'Article',headline:a.t[i],description:a.d[i],inLanguage:l,datePublished:a.date,dateModified:a.date,mainEntityOfPage:rurl(l,a.slug),image:SITE+cover(a.slug),author:{'@type':'Organization',name:u.site,url:SITE+'/'},publisher:{'@type':'Organization',name:u.site,url:SITE+'/'}}).replace(/</g,'\\u003c')}</script>`;
  const mid=Math.ceil(a.s.length/2),figIds=a.picks.slice(0,4).map(p=>p[0]);
  const fig=`<figure class="fig"><div>${figIds.map(id=>{const o=byId[id];if(!o)throw new Error('글에 없는 병: '+id);return `<img src="${bimg(id)}" alt="${esc(l==='ko'?o.n:o.e)}" height="130" loading="lazy">`}).join('')}</div><figcaption class="cap">${r.fig}</figcaption></figure>`;
  const secs=a.s.map((s,k)=>(k===mid?fig:'')+`<h2 id="s${k+1}">${esc(s.h[i])}</h2>${s.box?`<div class="box"><dl>${s.box.map(b=>`<dt>${esc(b[0][i])}</dt><dd>${esc(b[1][i])}</dd>`).join('')}</dl></div>`:''}${(s.p||[]).map(p=>`<p>${esc(p[i])}</p>`).join('')}`).join('\n');
  const toc=`<nav class="toc"><b>${r.toc}</b><ol>${a.s.map((s,k)=>`<li><a href="#s${k+1}">${esc(s.h[i])}</a></li>`).join('')}<li><a href="#pick">${r.shelf}</a></li></ol></nav>`;
  const picks=a.picks.map(([id,n])=>{const o=byId[id];if(!o)throw new Error('글에 없는 병: '+id);const nm=l==='ko'?o.n:o.e;return `<li><a href="${pre(l)}/w/${id}/"><img src="${bimg(id)}" alt="${esc(nm)}" height="110" loading="lazy">${esc(nm)}<small>${esc(n[i])}</small></a></li>`}).join('');
  const home=u.home+(a.go[1]?(u.home.includes('?')?'&':'?')+'fam='+a.go[1]:'')+a.go[2];
  return head(l,`${a.t[i]} | ${u.site}`,a.d[i],a.slug,[[u.site,SITE+u.home],[r.name,rurl(l,'')],[a.t[i],rurl(l,a.slug)]],rurl,ld,SITE+cover(a.slug))+`
<nav>${rlangs(l,a.slug)}<a href="${u.home}">${u.site}</a> › <a href="${pre(l)}/read/">${r.name}</a> › <a href="${pre(l)}/read/#${a.cat}">${catName(a,i)}</a></nav>
<article><p class="kicker">${catName(a,i)} · ${esc(a.k[i])}</p><h1>${esc(a.t[i])}</h1>
<figure class="cover"><img src="${cover(a.slug)}" alt="" width="1200" height="675">${covCap(l,a.slug)}</figure>
<p class="rmeta">${r.min(rmin(l,a))} · ${r.ym(a.date)}</p><p class="lead">${esc(a.d[i])}</p>
${toc}
${secs}
<h2 id="pick">${r.shelf}</h2><p>${esc(a.pk[i])}</p><ul class="pick">${picks}</ul>
<p><a class="go" href="${home}">${esc(a.go[0][i])}</a></p>
<h2>${r.next}</h2><ul class="cards">${nextOf(a).map(x=>card(l,x,i)).join('')}</ul></article>
<footer>${u.foot}${orig(l,u,a.slug,rurl)}</footer></main></body></html>\n`}
// 목록: 카테고리 칩(같은 페이지 칸으로 가는 링크, 줄바꿈) → 처음 읽기 네 편 → 새 글(가장 새 글 크게 + 두 편 작게) → 카테고리별 칸
function readList(l){const u=UI[l],r=RU[l],i=LI[l],P=pre(l),one=x=>READS.find(a=>a.slug===x);
  const mini=(a,k)=>`<li><a href="${P}/read/${a.slug}/">${k?`<em>${k}</em>`:''}<img src="${cover(a.slug)}" alt="" width="64" height="40" loading="lazy"><b>${esc(a.t[i])}</b></a></li>`;
  const N=byDate(READS).slice(0,3),top=N[0];
  return head(l,`${r.name} | ${u.site}`,r.listd,'',[[u.site,SITE+u.home],[r.name,rurl(l,'')]],rurl,'<style>'+RCSS+'</style>',SITE+cover(top.slug))+`
<nav>${rlangs(l,'')}<a href="${u.home}">${u.site}</a> › ${r.name}</nav><h1>${r.name}</h1><p>${r.listd}</p>
<ul class="chips" aria-label="${r.cats}"><li><a class="on" href="${P}/read/">${r.all}<i>${READS.length}</i></a></li>${RG.map(g=>`<li><a href="#${g[0]}">${g[1][i]}<i>${g[2].length}</i></a></li>`).join('')}</ul>
<section class="start"><h2>${r.start}</h2><p>${r.startd}</p><ol class="mini">${START.map(a=>mini(a,a.start)).join('')}</ol></section>
<h2 class="rg">${r.neu}</h2><p class="newbig"><a href="${P}/read/${top.slug}/"><img src="${cover(top.slug)}" alt="" width="1200" height="675" loading="lazy"><i>${r.neu}</i><span><b>${esc(top.t[i])}</b><small>${catName(top,i)} · ${r.ym(top.date)}</small><small>${esc(top.d[i])}</small></span></a></p>
<ul class="mini">${N.slice(1).map(a=>mini(a)).join('')}</ul>
${RG.map(g=>`<h2 class="rg" id="${g[0]}">${g[1][i]}<small>${r.cnt(g[2].length)}</small></h2><ul class="cards wide">${g[2].map(one).map(a=>`<li><a href="${P}/read/${a.slug}/"><img src="${cover(a.slug)}" alt="" width="1200" height="675" loading="lazy"><b>${esc(a.t[i])}</b><small>${esc(a.d[i])}</small></a></li>`).join('')}</ul>`).join('')}
<footer>${u.foot}${orig(l,u,'',rurl)}</footer></main></body></html>\n`}
// 도수: 숫자면 %, 글이면 본 사이트와 같은 규칙(약 ○○만 % 붙임)으로 쓰고 번역한다
const abvOf=(o,t)=>typeof o.abv==='number'?o.abv+'%':t(o.abv+(String(o.abv).startsWith('약')?'%':''));
const crumbs=c=>c?`<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:c.map((x,i)=>({'@type':'ListItem',position:i+1,name:x[0],item:x[1]}))}).replace(/</g,'\\u003c')}</script>`:'';
// 스타일은 페이지 안에 넣는다(바깥 파일이 늦게 붙으면 글이 먼저 그려졌다가 밀려 CLS가 0.3~0.5까지 올랐음, 2026-12-05). w.css는 예전 주소용으로 남김.
// 설명은 검색 결과에서 잘리지 않게 160자 안에서 마지막 문장 끝(. 。)까지만 쓴다. 문장 끝이 없으면 그대로.
const clip=(d,n=160)=>{d=String(d);if(d.length<=n)return d;const c=d.slice(0,n),k=Math.max(c.lastIndexOf('. '),c.lastIndexOf('。'),c.lastIndexOf('.'));return k>n*0.5?c.slice(0,k+1).trim():d};
const head=(l,title,desc0,id,crumb,U=url,extra='',img=SITE+'/og.jpg')=>{const desc=clip(desc0);return `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${U(l,id)}">
${['ko','en','ja'].map(x=>`<link rel="alternate" hreflang="${x}" href="${U(x,id)}">`).join('')}<link rel="alternate" hreflang="x-default" href="${U('ko',id)}">
<meta property="og:type" content="article"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${U(l,id)}"><meta property="og:image" content="${img}"><meta property="og:site_name" content="${UI[l].site}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${img}">${crumbs(crumb)}
${extra}<link rel="alternate" type="application/rss+xml" title="${esc(UI[l].site)} · ${esc(RU[l].name)}" href="${rurl(l,'')}rss.xml"><link rel="icon" href="/favicon.ico"><meta name="theme-color" content="#0a0807"><style>${CSS}</style></head><body><main>`};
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
  return head(l,u.title(o),l==='ko'?dko:u.desc(o,t),o.id,[[u.site,SITE+u.home],[u.all,url(l,'')],[name,url(l,o.id)]],url,'',ogImg(o.id))+`
<nav>${langs(l,o.id)}<a href="${u.home}">${u.site}</a> › <a href="${pre(l)}/w/">${u.all}</a> › ${esc(name)}</nav>
<div class="hero"><img src="${bimg(o.id)}" alt="${esc(name)}" height="200" loading="eager">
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
// 새 글이 위로 오게(같은 날이면 reads.js 순서)
const rss=l=>{const i=LI[l],L=READS.map((a,k)=>[a,k]).sort((x,y)=>y[0].date.localeCompare(x[0].date)||x[1]-y[1]).map(x=>x[0]);
  const head=`<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${esc(UI[l].site)} · ${esc(RU[l].name)}</title><link>${rurl(l,'')}</link><description>${esc(RU[l].listd)}</description><language>${l}</language><atom:link href="${rurl(l,'')}rss.xml" rel="self" type="application/rss+xml"/>`;
  const items=L.map(a=>`<item><title>${esc(a.t[i])}</title><link>${rurl(l,a.slug)}</link><guid>${rurl(l,a.slug)}</guid><pubDate>${new Date(a.date+'T09:00:00+09:00').toUTCString()}</pubDate><description>${esc(a.d[i])}</description></item>`);
  return [head,...items,'</channel></rss>',''].join('\n')};
for(const l of ['ko','en','ja'])fs.writeFileSync(path.join(rout(l),'rss.xml'),rss(l));
for(const l of ['ko','en','ja']){const d=path.join(root,l==='ko'?'about':path.join(l,'about'));fs.mkdirSync(d,{recursive:true});fs.writeFileSync(path.join(d,'index.html'),stamp(l+'/about/',aboutPage(l)))}
fs.writeFileSync(LM,JSON.stringify(lmNew,null,0).replace(/\],/g,'],\n')+'\n');

// 4) sitemap.xml: 표시 사이 구간만 다시 쓴다
const sm=path.join(root,'sitemap.xml');let xml=fs.readFileSync(sm,'utf8');const A='<!-- W:START -->',Z='<!-- W:END -->';
// 이미지 사이트맵(구글 이미지 검색): 병 페이지는 병 그림, 글은 표지, 소개는 소개 그림을 <image:image>로 함께 적는다
const imgTag=src=>src?`<image:image><image:loc>${SITE}${src}</image:loc></image:image>`:'';
if(!xml.includes('xmlns:image='))xml=xml.replace('<urlset ','<urlset xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" ');
const ent=id=>['ko','en','ja'].map(l=>`  <url><loc>${url(l,id)}</loc><lastmod>${lmNew[l+'/'+id][1]}</lastmod>${['ko','en','ja'].map(x=>`<xhtml:link rel="alternate" hreflang="${x}" href="${url(x,id)}"/>`).join('')}${imgTag(id&&bimg(id))}</url>`).join('\n');
const body=A+'\n'+[''].concat(B.map(o=>o.id)).map(ent).join('\n')+'\n'+Z;
xml=xml.includes(A)?xml.slice(0,xml.indexOf(A))+body+xml.slice(xml.indexOf(Z)+Z.length):xml.replace('</urlset>',body+'\n</urlset>');
const RA='<!-- R:START -->',RZ='<!-- R:END -->';
const rent=slug=>['ko','en','ja'].map(l=>`  <url><loc>${rurl(l,slug)}</loc><lastmod>${lmNew[l+'/read/'+slug][1]}</lastmod>${['ko','en','ja'].map(x=>`<xhtml:link rel="alternate" hreflang="${x}" href="${rurl(x,slug)}"/>`).join('')}${imgTag(slug&&cover(slug))}</url>`).join('\n');
const rbody=RA+'\n'+[''].concat(READS.map(a=>a.slug)).map(rent).join('\n')+'\n'+RZ;
xml=xml.includes(RA)?xml.slice(0,xml.indexOf(RA))+rbody+xml.slice(xml.indexOf(RZ)+RZ.length):xml.replace('</urlset>',rbody+'\n</urlset>');
const AA='<!-- A:START -->',AZ='<!-- A:END -->';
const abody=AA+'\n'+['ko','en','ja'].map(l=>`  <url><loc>${aurl(l)}</loc><lastmod>${lmNew[l+'/about/'][1]}</lastmod>${['ko','en','ja'].map(x=>`<xhtml:link rel="alternate" hreflang="${x}" href="${aurl(x)}"/>`).join('')}${imgTag('/img/read/about.webp')}</url>`).join('\n')+'\n'+AZ;
xml=xml.includes(AA)?xml.slice(0,xml.indexOf(AA))+abody+xml.slice(xml.indexOf(AZ)+AZ.length):xml.replace('</urlset>',abody+'\n</urlset>');
fs.writeFileSync(sm,xml);
console.log(`병 ${B.length}개 · 페이지 ${n+3}장 · 읽을거리 ${rn}장 · 번역 빠짐 en ${miss.en.size} · ja ${miss.ja.size}`);
if(process.argv.includes('--miss'))for(const l of ['en','ja'])for(const s of miss[l])console.log(l,'|',s);
