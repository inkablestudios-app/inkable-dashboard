// The themes (Settings → Themes) in a real browser: choosing, saving, syncing, and every screen of the
// Dashboard and the client page in every theme (also new ones added to themes.js) stays readable.
// Needs only Playwright: node themes.cjs [folder for screenshots]
const { chromium }=require('playwright'),fs=require('fs'),path=require('path'),OUT=process.argv[2];
const m={R:path.join(__dirname,'../../netlify-deploy/')};
m.stat=r=>{const p=new URL(r.request().url()).pathname;if(p==='/themes.js'||/^\/(fonts\/|logo)/.test(p)){r.fulfill({path:m.R+p.slice(1)});return true}};
require(m.R+'themes.js'); const themes=globalThis.InkableThemes.THEMES.map(t=>t.id);
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==','base64');
const terms="1. Deposit. We start once the 50% deposit is paid.\n2. Balance. The balance is due before installation or pickup.";
const biz={email:'inkablestudios@gmail.com',phone:'(555) 010-0142',instagram:'inkablehtx'};
const sum={total:920.13,baseTotal:920.13,sub:850,disc:0,taxable:850,tax:70.13,taxRate:8.25,setupTotal:25,designTotal:75,totalInstall:150,hardwareOnly:40,subsTotal:0,minChargeAdj:0,
 lineItems:[{desc:'Lobby sign, brushed aluminum with black vinyl, 48" × 24"',sqft:8,matTotal:420},{desc:'Front door hours decal, white vinyl, 12" × 18"',sqft:1.5,matTotal:140}]};
const com={clientName:'Magnolia Dental',jobName:'Magnolia Dental',jobDesc:'Lobby sign and door decal',estNo:'EST-1024',requestedDate:'2026-12-28',estimateSummary:sum,business:biz,terms,taxRate:8.25,depositPct:50,paid:0,refundOff:0};
const states={
 estimate:{...com,status:'send',needsAcceptance:true,validUntil:'2027-01-27',validDays:30,balance:920.13,nextPayment:{amount:460.07,label:'50% deposit'}},
 proof:{...com,status:'awaiting',needsAcceptance:false,hideEstimate:true,paid:460.07,balance:460.06,installDate:'2027-01-14',estimateAccepted:{name:'Magnolia Dental',at:'2026-12-29T18:00:00Z'},proofEmbedUrl:'https://drive.google.com/file/d/proof1/preview',nextPayment:null}};
const E=states.estimate,Pf=states.proof,clientPages={estimate:E,proof:Pf,expired:{...E,expired:true,validUntil:'2026-12-20'},changed:{...E,estimateChangedSinceAccepted:true},
 approved:{...Pf,status:'approved',response:'approved'},asked:{...Pf,status:'revision',response:'changes',responseNote:'Make the phone number bigger',canApproveAsIs:true},paid:{...Pf,status:'done',paid:920.13,balance:0},cancelled:{...E,status:'cancelled'}};
const cl=['Magnolia Dental','Oak & Iron Gym','Bluebonnet Bakery','Cypress Lawn Care','Katy Pet Clinic','Rio Tacos'].map((n,i)=>({id:'c'+i,name:n,phone:'',email:'',prefs:{}}));
const J=[['Lobby sign and door decal',920.13,'awaiting',460.07,0],['Partial van wrap',2435.63,'prod',1217.82,1],['Grand opening banner',243.56,'done',243.56,2],['Two truck door decals',378.88,'send',0,3],['Window graphics',811.88,'art',405.94,4],['Menu board',541.25,'approved',270.63,5],['Yard signs, 25',432,'prep',216,3],['Wall mural',1623.75,'revision',811.88,1]];
const projects=J.map((j,i)=>({id:'p'+i,projectNum:''+(1024-i),estNo:'EST-'+(1024-i),name:cl[j[4]].name,clientId:'c'+j[4],savedAt:'Dec '+(28-i)+', 2026',docType:'estimate',state:{form:{estNo:'EST-'+(1024-i),clientId:'c'+j[4],jobDesc:j[0],notes:'',terms:'',pricerData:JSON.stringify({lines:[{desc:j[0],pricingMode:'flat',flatSubMode:'total',totalPrice:''+Math.round(j[1]/1.0825),qty:'1'}],taxRate:8.25}),estimateSummary:{total:j[1],lineItems:[{desc:j[0],price:j[1]}]}}}}));
const jobMeta=Object.fromEntries(J.map((j,i)=>['p'+i,{status:j[2],tags:i==1?['rush']:[],payments:j[3]?[{id:'y'+i,amount:j[3],method:'Card',date:'Dec 29, 2026'}]:[],installDate:i<3?'2027-01-'+(12+i):''}]));
const steps={projects:"switchTab('projects')",sales:"switchTab('sales')",owed:"setSalesView('owed')",installs:"switchTab('installs')",clients:"switchTab('clients')",reports:"switchTab('reports')",job:"switchTab('projects');openJobPage('p0')",job2:"openJobPage('p1')",
 pay:"openPaymentModal('p1')",payx:"closePaymentModal();openClientProfile('c0')",pricer:"openJobPage('p1');editInPricer('p1')",pricer2:"closePricer();proceedNewEstimate(null,'c1');addLineItem()",
 ...Object.fromEntries(['shop','business','themes','vinyl','laminate','substrate','data','emails','reminders','drive'].map((t,i)=>['set-'+t,(i?'':'pricerCleanState=pricerSnapshot();closePricer();openSettings();')+`switchSettingsTab('${t}',[...document.querySelectorAll('.settings-tab')].find(b=>b.getAttribute('onclick').includes("'${t}'")))`])),
 bell:"closeSettings();switchTab('projects');toggleNotifDropdown()",popup:"toggleNotifDropdown();appConfirm?.('Delete this payment?',()=>{});showToast('✅','Saved','All good here',{color:'var(--green)'})"};
// finds text that is hard to read, and things wider than the screen
const scan=()=>{const cv=document.createElement('canvas').getContext('2d',{willReadFrequently:true});const P=c=>{cv.clearRect(0,0,1,1);cv.fillStyle='#000';cv.fillStyle=c;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return[d[0],d[1],d[2],d[3]/255]};
const over=(a,b)=>[0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3])).concat(1);const L=c=>{const x=c.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*x[0]+.7152*x[1]+.0722*x[2]};
const bg=e=>{const st=[];for(let x=e;x;x=x.parentElement){const s=getComputedStyle(x);if(s.backgroundImage!=='none')return null;const c=P(s.backgroundColor);if(c[3]>0){st.push(c);if(c[3]>.99)break}}let r=[255,255,255,1];for(const c of st.reverse())r=over(c,r);return r};
const out={};const w=document.createTreeWalker(document.body,4);while(w.nextNode()){const n=w.currentNode,t=n.data.trim(),e=n.parentElement;if(!t||/^(SCRIPT|STYLE|OPTION)$/.test(e.tagName)||!/[\w$]/.test(t))continue;const r=document.createRange();r.selectNode(n);const b=r.getBoundingClientRect();if(!b.width||!b.height||!e.checkVisibility?.({visibilityProperty:true,opacityProperty:true})||e.closest('.paper,.lp-card,:disabled'))continue;const g=bg(e);if(!g)continue;const s=getComputedStyle(e),f=over(P(s.color),g),a=L(f),z=L(g),k=(Math.max(a,z)+.05)/(Math.min(a,z)+.05),big=parseFloat(s.fontSize)>=24||(parseFloat(s.fontSize)>=18.6&&s.fontWeight>=700);if(k<(big?3:4.5))out[(e.className&&e.className.toString().slice(0,30)||e.tagName)+'|'+s.color+'|'+g.slice(0,3).map(Math.round)]=k.toFixed(2)+' "'+t.slice(0,24)+'"'}
for(const e of document.querySelectorAll('select')){if(!e.offsetWidth)continue;const g=bg(e);if(!g)continue;const a=L(over(P(getComputedStyle(e).color),g)),z=L(g),k=(Math.max(a,z)+.05)/(Math.min(a,z)+.05);if(k<4.5)out['select '+getComputedStyle(e).color+g.slice(0,3).map(Math.round)]=k.toFixed(2)}
const o=document.documentElement.scrollWidth-innerWidth;if(o>0)out.OVERFLOW=o;return out}

let bad=0;const ok=(c,w,d='')=>{if(!c)bad++;console.log(c?'  ok  ':'  FAIL',w,c?'':JSON.stringify(d))};
(async()=>{const b=await chromium.launch(),c=await b.newContext({viewport:{width:1280,height:800}});const tok=Buffer.from(JSON.stringify({exp:Date.now()+9e9})).toString('base64url')+'.s';const posts=[];let pricing={};
await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.host!=='shop.test')return r.abort();if(m.stat(r))return;if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:fs.readFileSync(m.R+'index.html','utf8')});
 if(u.pathname==='/api/pricing'&&r.request().method()==='POST'){const x=r.request().postDataJSON();posts.push(x);Object.assign(pricing,x.patch)}
 return r.fulfill({json:u.pathname==='/api/sync-all'?{clients:cl,projects:projects,jobMeta:jobMeta,pricing}:u.pathname==='/api/auth'?{configured:true,token:tok}:{ok:true}})});
await c.addInitScript(t=>localStorage.setItem('inkable_auth_token',t),tok);const p=await c.newPage();p.on('pageerror',e=>ok(0,e.message));await p.goto('http://shop.test/');await p.waitForTimeout(600);
const st=()=>p.evaluate(()=>document.documentElement.dataset.style);const open=()=>p.evaluate(()=>{openSettings();switchSettingsTab('themes',[...document.querySelectorAll('.settings-tab')][2])});
ok(await st()==='soft','starts on Night');await open();ok(await p.textContent('#xs-clientTheme [aria-checked=true]')==='Black & White','client page starts on Black & White');
await p.click('#xs-dashTheme [data-theme=blue]');ok(await st()==='band','tapping tries it on');await p.evaluate('closeSettings()');ok(await st()==='soft','closing without saving puts it back');
await open();await p.click('#xs-dashTheme [data-theme=bw]');await p.click('#xs-clientTheme [data-theme=night]');ok(await st()==='ink','the client choice leaves the Dashboard alone');await p.evaluate('saveSettings()');await p.waitForTimeout(200);
ok(JSON.stringify(posts.at(-1))==='{"patch":{"dashTheme":"bw","clientTheme":"night"}}','saves only the two choices',posts);await p.evaluate('closeSettings()');ok(await st()==='ink','stays after saving');
await p.reload();ok(await st()==='ink','still there after refresh');pricing.dashTheme='blue';await p.evaluate('typeof refreshAll==="function"&&refreshAll()');await p.waitForTimeout(600);ok(await st()==='band','picked on another device: arrives with the sync',await st());
pricing.dashTheme='gone';await p.evaluate('refreshAll()');await p.waitForTimeout(600);ok(await st()==='soft','an unknown theme falls back to Night');
const r=await p.evaluate(()=>{const T=InkableThemes,out=[];const H=()=>'#'+[0,0,0].map(()=>Math.floor(Math.random()*256).toString(16).padStart(2,'0')).join('');for(let i=0;i<3000;i++){const dark=i%2,t={style:'soft',page:dark?'#121018':'#fffaf2',card:dark?'#1f1b2a':'#ffffff',text:dark?'#f4f0ff':'#221a10',main:H(),top:H()},v=T.themeVars(t);for(const k of Object.keys(v).filter(k=>/^--(blue|muted2?|green|red|amber|status-)/.test(k)))for(const g of ['--black','--panel','--dark'])if(T.contrast(v[k],v[g])<4.49)out.push([k,g,t]);if(T.contrast(v['--on-btn'],v['--btn'])<4.25)out.push(['btn',t.main])}return out.slice(0,3)});ok(!r.length,'3000 random button and bar colors: text stays readable',r);

// every screen in every theme, computer and phone: nothing hard to read, nothing wider than the screen
await Promise.all(themes.flatMap(th=>[0,1].map(async phone=>{const size={viewport:phone?{width:375,height:800}:{width:1280,height:800},isMobile:!!phone,hasTouch:!!phone};const c=await b.newContext(size);let state='estimate';
await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.host!=='shop.test')return r.abort();if(m.stat(r))return;if(u.pathname==='/'||u.pathname==='/proof.html')return r.fulfill({contentType:'text/html',body:fs.readFileSync(m.R+(u.pathname==='/'?'index.html':'proof.html'),'utf8')});
 if(u.pathname==='/api/proof-public')return r.fulfill({json:{...clientPages[state],business:{...biz,theme:th}}});if(u.pathname==='/api/proof-file')return r.fulfill({body:PNG,headers:{'X-File-Size':''+PNG.length}});
 return r.fulfill({json:u.pathname==='/api/sync-all'?{clients:cl,projects,jobMeta,pricing:{dashTheme:th}}:u.pathname==='/api/auth'?{configured:true,token:tok}:{ok:true}})});
const where=th+(phone?' phone':' computer'),p=await c.newPage();p.on('pageerror',e=>ok(0,where,e.message));const look=async n=>{const o=await p.evaluate(scan);ok(!Object.keys(o).length,where+': '+n,o);if(OUT)await p.screenshot({path:require('path').join(OUT,where.replace(' ','-')+'-'+n+'.png'),fullPage:true})};
for(state of Object.keys(clientPages)){await p.goto('http://shop.test/proof.html?token=x');await p.waitForTimeout(350);await look('client page, '+state)}
await p.evaluate(t=>localStorage.setItem('inkable_auth_token',t),tok);await p.goto('http://shop.test/');await p.waitForTimeout(700);for(const [n,js] of Object.entries(steps)){await p.evaluate(js);await p.waitForTimeout(150);await look(n)}await c.close()})));
await b.close();console.log(bad?bad+' failed':'all passed');process.exit(bad?1:0)})()

