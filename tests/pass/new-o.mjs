// The Dec 27 bug hunt, section by section: price rows and PDFs, the client page
// while a payment confirms, the job page's half-typed notes, cancelled jobs,
// names with < or & in them, reminders and reports, the work order, the login
// screen, restoring a backup, and Google Drive / Calendar.
import * as L from './pass-lib.mjs'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { JSDOM, VirtualConsole } from 'jsdom';
const {check,near,sleep,startScenario,R,pdfText,money}=L;
const S=await L.bootServer(), D=await L.bootDashboard(S), {E,d,$,w}=D, U=L.ui(D);
const items=()=>[...d.querySelectorAll('#lineItemsContainer .line-item')], item=i=>{ if(i>0)d.querySelector('.add-line-btn').click(); return items()[i]; };
let num=7001;
E("addClient({name:'Test Co',email:'t@example.com',addr:'12345 A Very Long Street Name Boulevard Suite 1200 Building C, second floor entrance',city:'Katy',state:'TX',zip:'77494'})"); await sleep(40); const cid=E('getClients()[0].id');
const open=async()=>{ E(`openPricer(${num++},'${cid}')`); await sleep(15); return num-1; };
const save=async n=>{ $('pricerSaveBtn').click(); await sleep(90); E('closePricer()'); return E(`getProjects().find(p=>p.estNo==='EST-${n}')`); };
const simple=async(o={})=>{ const n=await open(); L.fillItem(D,item(0),{desc:'Sign',mode:'flat',price:400}); L.fillJob(D,{fee:false,...o}); return save(n); };
const put=(id,m)=>E(`setJobMeta('${id}',{...getJobMeta('${id}'),...${JSON.stringify(m)}})`), meta=id=>E(`getJobMeta('${id}')`);
const jobPage=async id=>{ E(`openJobPage('${id}')`); await sleep(40); return $('job-page'); };
const token=async id=>(await (await S.route('/api/proof-share',{method:'POST',body:JSON.stringify({projectId:id})})).json()).token;
const pdfOf=async f=>{ const n=D.pdfs.length; await f(); await sleep(60); return D.pdfs[n]?.buf; };
// words printed outside the paper (or over `bottom`): "word@x,y"
const offPage=(buf,bottom=792)=>{ const f='/tmp/new-o-'+process.pid+'.pdf'; fs.writeFileSync(f,buf); try{ return [...execFileSync('pdftotext',['-bbox',f,'-'],{encoding:'utf8'}).matchAll(/xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)</g)].filter(m=>+m[1]>600||+m[2]>bottom).map(m=>`${m[3]}@${m[1]},${m[2]}`); } finally { fs.unlinkSync(f); } };
const LONG='Full wrap for a 2019 Ford Transit high roof van with matching door magnets, window perf on both rear windows, rooftop lettering and a second set of removable magnets for the trailer that follows';

startScenario('O1','Price rows and PDFs','money');
E('openSettings()'); await sleep(15); U.type($('xs-rushPct'),'25'); U.type($('xs-tripBase'),'40'); E('saveSettings()'); await sleep(40); E('closeSettings()');
let n=await open(); L.fillItem(D,item(0),{desc:'Sign',mode:'flat',price:400}); L.fillJob(D,{fee:false,disc:{type:'flat',val:10}}); $('rushChk').click(); $('tripChk').click(); const rush=await save(n);
let el=await jobPage(rush.id); const box=[...el.querySelectorAll('.cp-section')].find(x=>x.textContent.trim()==='Price').nextElementSibling;
const rows=[...box.querySelectorAll('.cp-row')].map(r=>[r.firstElementChild.textContent,money(r.lastElementChild.textContent.replace('−','-'))]), total=rows.at(-1)[1];
check(near(rows.slice(0,-1).reduce((s,r)=>s+r[1],0),total),'job page: the price rows add up to the total on a rush job with a trip',JSON.stringify(rows));
n=await open(); L.fillItem(D,item(0),{desc:'Cards',w:12,h:12,sub:'Coroplast'}); items()[0].querySelector('.li-cust-chk').click(); items()[0].querySelector('.li-double-chk').click(); L.fillItem(D,items()[0],{mode:'flat',price:90});
const live=E('gatherPricerPDFData()').lineData[0].desc, flat=await save(n), kept=flat.state.form.estimateSummary.lineItems[0].desc;
check(live==='Cards'&&kept==='Cards','changed to a flat price: no board or "customer material" left in the description',live+' / '+kept);
E(`editInPricer('${flat.id}')`); await sleep(40); check([...items()[0].querySelectorAll('.li-printed-toggle')].every(x=>x.style.display==='none'),'flat price: the three material boxes are hidden'); E('closePricer()');
n=await open(); L.fillItem(D,item(0),{desc:'Big job',mode:'flat',price:3000}); L.fillJob(D,{fee:false,desc:LONG}); U.type($('paySchedule'),'50/40/10');
const dl=await pdfOf(()=>E("generatePricerPDF('estimate')")); await sleep(80); E('closePricer()'); const big=E(`getProjects().find(p=>p.estNo==='EST-${n}')`);
check(/Payments: 50%/.test(pdfText(dl)),'downloaded estimate lists the payment schedule');
check(!offPage(dl).length,'estimate: a long description stays on the paper',offPage(dl).join(' ')); check(/trailer that follows/.test(pdfText(dl).replace(/\s+/g,' ')),'and is all there');
const inv=await pdfOf(()=>E(`generateSavedPDF('${big.id}','invoice')`)); check(!offPage(inv).length&&/follows/.test(pdfText(inv)),'invoice too',offPage(inv).join(' '));
n=await open(); L.fillItem(D,item(0),{desc:'Item',mode:'flat',price:100,design:{hrs:1},install:{hrs:1}}); L.fillJob(D,{hardware:20,subs:30,disc:{type:'pct',val:50},minCharge:5000}); $('rushChk').click(); $('tripChk').click(); U.type($('paySchedule'),'50/40/10');
w.__d=E('gatherPricerPDFData()'); Object.assign(w.__d,{extraTotal:40,extraCount:2,cardFeeOnCard:true,cardFeePct:2.9}); const over=[]; for(let y=440;y<=580;y+=10){ const end=E(`(()=>{const x=new jspdf.jsPDF({unit:'pt',format:'letter'});return drawTotalsBlock(x,612,40,${y},__d,()=>150);})()`); if(end>712)over.push(y+'→'+Math.round(end)); }
check(!over.length,'every kind of price row at once: the total never runs into the footer',over.join()); E('pricerCleanState=pricerSnapshot();closePricer()');
E('openSettings()'); await sleep(15); const first=Object.keys(E('getVinyl()'))[0], was=E('getVinyl()')[first]; { const r=[...d.querySelectorAll('#vinylCostRows .mat-row')].find(x=>x.dataset.name===first); U.type(r.querySelector('input'),'-5'); } const a0=D.alerts.length; E('saveSettings()'); await sleep(30); check(E('getVinyl()')[first]===was&&D.alerts.length>a0,'a material cost below $0 is refused',E('getVinyl()')[first]); E('closeSettings()');

startScenario('O2','Client page while a payment confirms','clients');
const cj=await simple({desc:'Lobby sign'}), tok=await token(cj.id);
{ let pay=null; const cp=new JSDOM(fs.readFileSync(L.ROOT+'proof.html','utf8'),{url:`https://x.netlify.app/proof.html?token=${tok}&payment=success&session_id=cs_x`,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),beforeParse(cw){ cw.fetch=(u,o)=>pay?Promise.reject(new Error('offline')):S.route(u,o); const st=cw.setTimeout.bind(cw); cw.setTimeout=(f,ms)=>st(f,ms===3000?150:ms); }}); const g=i=>cp.window.document.getElementById(i), txt=()=>g('mainCard').textContent;
  await sleep(90); check(/Confirming your payment/.test(txt())&&!g('acceptPayDepositBtn')&&!g('acceptPayFullBtn'),'back from paying: no "Accept & Pay" button while it confirms',!!g('acceptPayDepositBtn'));
  pay=true; await sleep(260); check(!/check your connection/.test(txt())&&/Confirming/.test(txt()),'a lost connection while confirming keeps the page up',txt().slice(0,80)); cp.window.close(); }
{ put(cj.id,{proofLink:'https://drive.google.com/file/d/P1/view'}); await sleep(60); let posts=0; const cp=new JSDOM(fs.readFileSync(L.ROOT+'proof.html','utf8'),{url:'https://x.netlify.app/proof.html?token='+tok,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),beforeParse(cw){ cw.alert=()=>{}; cw.fetch=(u,o)=>{ if(o?.method==='POST'&&/"response"/.test(o.body))posts++; return S.route(u,o); }; }}); await sleep(100); const g=i=>cp.window.document.getElementById(i);
  g('changesBtn').click(); g('changesNote').value='Bigger logo'; g('submitChangesBtn').click(); g('submitChangesBtn')?.click(); await sleep(100); check(posts===1,'a double tap on Submit sends one answer',posts); cp.window.close(); }

startScenario('O3','The link email matches the job','clients');
const mail=id=>E(`buildClientLinkEmail('${id}','https://x/l')`).body, fresh=await simple(), zero=await simple({depositPct:0}), paid=await simple();
E(`addPayment('${paid.id}',250,'Cash','Dec 20, 2026')`); await sleep(30);
check(/pay the deposit/.test(mail(fresh.id)),'deposit still due: invites to pay it'); check(!/deposit/.test(mail(zero.id)),'0% deposit: not mentioned',mail(zero.id)); check(!/deposit/.test(mail(paid.id)),'already paid: not mentioned',mail(paid.id));

startScenario('O4','Job page keeps what is half typed','projects');
await jobPage(fresh.id); const typeIn=(id,v)=>{ const x=$(id); x.focus(); x.value=v; U.fire(x,'input'); };
typeIn('jp-notes','Gate code 1234'); $('jp-notes').setSelectionRange(4,4); E('renderJobPage()');
check($('jp-notes').value==='Gate code 1234'&&$('jp-notes-save').style.display!=='none','unsaved note survives a refresh, with its Save button',$('jp-notes').value); check(d.activeElement===$('jp-notes')&&$('jp-notes').selectionStart===4,'and the cursor stays');
typeIn('jp-log-note','Called about colors'); $('jp-log-type').value='text'; E('renderProjects()'); check($('jp-log-note').value==='Called about colors'&&$('jp-log-type').value==='text'&&$('jp-notes').value==='Gate code 1234','the call note too',$('jp-log-note').value);
await jobPage(zero.id); check($('jp-notes').value===''&&$('jp-log-note').value==='','opening another job starts clean',$('jp-notes').value);
typeIn('jp-notes','  Park in back '); $('jp-notes-save').click(); await sleep(20); check(meta(zero.id).notes==='Park in back'&&$('jp-notes').value==='Park in back'&&$('jp-notes-save').style.display==='none','saved: the button goes away',$('jp-notes-save').style.display);
typeIn('jp-log-note','Left a voicemail'); E(`jpAddLog('${zero.id}')`); await sleep(20); check($('jp-log-note').value===''&&/Left a voicemail/.test($('job-page').textContent),'added: the box is empty again');
const profit=()=>$('job-page').textContent.replace(/\s+/g,' ').match(/Costs \(expenses\)(-?\$[\d,.]+)/)[1], p0=money(profit());
E(`openExpenseListModal('${zero.id}')`); E(`openExpenseModal('${zero.id}')`); U.type($('expDescription'),'Extra vinyl'); U.type($('expAmount'),'12.50'); E('submitExpense()'); await sleep(20); check(near(money(profit()),p0+12.5),'an expense added from the job page shows there at once',profit()); 
d.querySelector('#expense-list-modal-body button[title="Delete expense"]:last-of-type'); { const b=[...d.querySelectorAll('#expense-list-modal-body button[title="Delete expense"]')].at(-1); b.click(); await sleep(20); } check(near(money(profit()),p0),'and one deleted there goes away',profit()); E('closeExpenseListModal()');

startScenario('O5','Cancelled stays cancelled','projects');
{ const c=await simple(), t=await token(c.id); put(c.id,{proofLink:'https://drive.google.com/file/d/C1/view',status:'awaiting'}); await sleep(60); await S.route('/api/proof-public?token='+t,{method:'POST',body:JSON.stringify({response:'changes',note:'x',proof:'https://drive.google.com/file/d/C1/preview'})}); check((await S.pg.query("SELECT response FROM proof_shares WHERE project_id=$1",[c.id])).rows[0].response==='changes','(the client had asked for changes)');
  put(c.id,{status:'cancelled'});
  E(`markJobAwaitingApproval('${c.id}')`); check(meta(c.id).status==='cancelled','sharing the link again does not bring it back',meta(c.id).status); }

startScenario('O6','Names and notes shown as typed','projects');
{ const bad='A&B <img src=x onerror="window.__hit=1"> Co'; E(`addClient(${JSON.stringify({name:bad,notes:bad,addr:bad})})`); await sleep(40); const bc=E('getClients()').find(c=>c.name===bad).id; E(`openPricer(${num},'${bc}')`); await sleep(15); L.fillItem(D,item(0),{desc:'x',mode:'flat',price:50}); const bp=await save(num++);
  E(`addExpense('${bp.id}',${JSON.stringify(bad)},5)`); E(`addClientLogEntry('${bc}','call',${JSON.stringify(bad)},'${bp.id}')`); E('renderProjects();renderSales();renderClients()'); E(`openExpenseListModal('${bp.id}')`); E(`openClientLog('${bc}')`); E(`openPaymentModal('${bp.id}')`); U.type($('pmtAmount'),'40'); E('submitPayment()'); w.__printed=''; E('printProjectsList();printSalesList()'); await sleep(40);
  const hits=[...d.querySelectorAll('img[src="x"]')].map(x=>x.closest('[id]')?.id); check(!hits.length&&!w.__hit,'nothing in a name or note runs as page code',[...new Set(hits)].join()); check(!/<img src=x/.test(w.__printed),'nor on the printed lists');
  check($('projects-list').textContent.includes(bad)&&$('clients-list').textContent.includes(bad)&&$('sales-list').textContent.includes(bad),'shown exactly as typed'); E('closeExpenseListModal();closeClientLog()'); }

startScenario('O7','Reminders and reports','reports');
{ const old=Date.now()-9*864e5, back=id=>E(`(()=>{const m=getMeta();m['${id}'].status='send';m['${id}'].statusAt=${old};saveMeta(m);const l=JSON.parse(localStorage.getItem(SAVED_KEY));const j=l.find(p=>p.id==='${id}');j.savedAt='Dec 10, 2025';j.state.form.estimateSummary.quotedAt=new Date(${old}).toISOString();localStorage.setItem(SAVED_KEY,JSON.stringify(l));})()`);
  put(fresh.id,{notes:''}); [fresh.id,paid.id].forEach(back); const said=id=>E('computeReminders()').filter(r=>r.projectId===id&&r.type==='stale').map(r=>r.short).join();
  check(/No answer on the quote/.test(said(fresh.id)),'no answer yet: says so',said(fresh.id)); check(!/No answer/.test(said(paid.id))&&/Send Estimate/.test(said(paid.id)),'paid but still at "Send Estimate": says that instead',said(paid.id));
  put(zero.id,{status:'cancelled',tags:['rush']}); E('renderProjects();renderReports()'); check($('r-active').textContent===$('stat-active').textContent,'Reports counts active jobs like Projects does',$('r-active').textContent+' vs '+$('stat-active').textContent);
  const live=E("getProjects().filter(p=>!['done','cancelled'].includes(getJobMeta(p.id).status)&&(getJobMeta(p.id).tags||[]).includes('rush')).length"); check($('r-rush').textContent===String(live),'and leaves cancelled rush jobs out',$('r-rush').textContent+' vs '+live); }

startScenario('O8','Work order','projects');
n=await open(); L.fillItem(D,item(0),{desc:'Yard signs',w:24,h:18,qty:10,sub:'Coroplast'}); items()[0].querySelector('.li-cust-chk').click(); items()[0].querySelector('.li-double-chk').click(); L.fillJob(D,{desc:LONG}); const wj=await save(n); put(wj.id,{proofLink:'https://drive.google.com/file/d/W1/view',status:'awaiting'});
{ const buf=await pdfOf(()=>E(`generateWorkOrderPDF('${wj.id}')`)), t=pdfText(buf); check(/both sides/i.test(t),'says it is printed on both sides'); check(/customer's material/i.test(t),"says it's the customer's material"); check(!/approved proof/i.test(t)&&/not approved yet/i.test(t),'an unapproved proof is not called approved'); check(!offPage(buf).length,'long title and address stay on the paper',offPage(buf).join(' '));
  const b=execFileSync('pdftotext',['-bbox','-','-'],{input:buf,encoding:'utf8'}), y=s=>+new RegExp(`yMin="([\\d.]+)"[^>]*>${s}<`).exec(b)[1]; check(y('entrance,')<y('Install:')-8||y('entrance,')>y('Install:')+8,'a two-line address does not cover the next line');
  put(wj.id,{status:'approved'}); check(/approved proof/i.test(pdfText(await pdfOf(()=>E(`generateWorkOrderPDF('${wj.id}')`)))),'approved: says approved'); }
el=await jobPage(wj.id); check(/customer's material/i.test(el.textContent),"job page says it's the customer's material");

startScenario('O9','Login screen when the server has a problem','settings');
{ const real=w.fetch; w.fetch=async()=>({ok:false,status:500,json:async()=>({error:'db down'})}); $('authError').style.display='none'; await E('showAuthGate()'); check($('authPasswordLabel').textContent!=='Create Password'&&$('authError').style.display!=='none','a server error never asks to create a password',$('authPasswordLabel').textContent);
  w.fetch=async()=>({ok:true,status:200,json:async()=>({configured:false})}); await E('showAuthGate()'); check($('authPasswordLabel').textContent==='Create Password','a new shop still does'); w.fetch=real; $('authGate').style.display='none'; $('appShell').style.display='flex'; }

startScenario('O10','Refresh and restore','settings');
{ await S.pg.query("UPDATE clients SET name='Renamed elsewhere' WHERE id=$1",[cid]); E("switchTab('projects')"); d.querySelector('button[onclick="refreshAll()"]').click(); await sleep(150); check(E('getClients()').some(c=>c.name==='Renamed elsewhere'),'Refresh brings in what changed elsewhere');
  const real=w.fetch, log=[]; let busy=0; w.fetch=async(u,o)=>{ const k=/api\/(clients|projects|job-meta)/.exec(u)?.[1]; if(k&&o?.method==='POST'){ log.push(k); await sleep(k==='clients'?60:k==='projects'?30:1); log.push(k+'!'); } return real(u,o); };
  const bk={app:'x',exportedAt:'now',data:Object.fromEntries(['inkable_saved_estimates','inkable_clients','inkable_job_meta'].map(k=>[k,JSON.parse(w.localStorage.getItem(k)||'null')]).filter(([,v])=>v))}; const f=new w.File([JSON.stringify(bk)],'b.json',{type:'application/json'}); await E('handleRestoreFile')({target:{files:[f],value:''}}); await sleep(600); w.fetch=real;
  const at=k=>log.indexOf(k), last=k=>log.lastIndexOf(k); check(at('projects')>last('clients!')&&at('job-meta')>last('projects!')&&at('job-meta')>0,'restore: clients first, then jobs, then their details',[at('projects'),last('clients!'),at('job-meta'),last('projects!')].join()); }

startScenario('O11','Google Drive and Calendar','new');
{ const real=w.fetch, calls=[]; let mode={}; w.fetch=async(u,o={})=>{ u=String(u); if(!/googleapis/.test(u))return real(u,o); const m=o.method||'GET'; calls.push({m,u,b:typeof o.body==='string'?JSON.parse(o.body):null}); const r=(j,s=200)=>({ok:s<400,status:s,json:async()=>j,text:async()=>JSON.stringify(j)});
    if(/\/permissions/.test(u))return mode.share?r({error:{message:'Sharing is off'}},mode.share):r({id:'p'}); if(/upload\/drive/.test(u))return mode.up?r({error:{message:'Invalid Credentials'}},mode.up):r({id:'F9'}); if(/fields=webViewLink/.test(u))return mode.link?r({error:{}},mode.link):r({webViewLink:'https://drive.google.com/file/d/F9/view'}); if(/drive\/v3\/files\?q=/.test(u))return r({files:[{id:'dir',name:'x'}]});
    if(/calendar/.test(u)){ if(m==='PATCH'&&mode.patch)return r({error:{}},mode.patch); if(m==='POST')return mode.post?r({},mode.post):r({id:'ev-new'}); return r({id:'ev'}); } return r({}); };
  const on=()=>E("driveAccessToken='t';driveExpiresAt=Date.now()+3e6"), up=async()=>{ try{ return {link:(await E('uploadProofFile')(fresh.id,new w.File(['x'],'p.pdf'))).link}; }catch(e){ return {err:e.message}; } };
  on(); check((await up()).link==='https://drive.google.com/file/d/F9/view','upload works'); mode={share:403}; let r=await up(); check(!!r.err&&/shar|link/i.test(r.err),"sharing refused: says so instead of saving a proof the client can't open",JSON.stringify(r)); mode={link:500}; r=await up(); check(!!r.err,'no link back: says so',JSON.stringify(r)); mode={up:401}; r=await up(); check(/reconnect/i.test(r.err||'')&&!E('isDriveConnected()'),'Google closed the connection during the upload: asks to reconnect',JSON.stringify(r));
  on(); mode={}; calls.length=0; const sync=async m=>{ put(fresh.id,m); await E(`syncInstallToCalendar('${fresh.id}',getJobMeta('${fresh.id}'))`); }; await sync({installDate:'2027-01-08',calendarEventId:''}); const s=calls.at(-1).b.summary; check((s.match(/Renamed elsewhere/g)||[]).length===1&&/EST-/.test(s),'calendar title: the client once, then the job',s);
  mode={patch:404}; await sync({installDate:'2027-01-09',calendarEventId:'gone'}); check(meta(fresh.id).calendarEventId==='ev-new','event deleted in Google: a new one is made',meta(fresh.id).calendarEventId); mode={patch:401}; await sync({installDate:'2027-01-10'}); check(!E('isDriveConnected()'),'Calendar says the access ran out: the app knows it'); w.fetch=real; }
console.log(`\nGROUP O  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',D.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
