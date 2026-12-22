// The AI agent's door (/api/agent): access, prices equal to the pricer's, what
// it refuses, retries, and the deposit → "Awaiting Artwork" step.
import * as L from './pass-lib.mjs';
const {check,sleep,startScenario,R,near}=L;
const S=await L.bootServer(); const D=await L.bootDashboard(S); const {E,d,$}=D; const U=L.ui(D);
const dash={Authorization:'Bearer '+E("localStorage.getItem('inkable_auth_token')")};
const call=async(method,path,body,key)=>{ const r=await S.route('/api/'+path,{method,headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:body?JSON.stringify(body):undefined}); return {status:r.status,...(await r.json())}; };
const count=async t=>Number((await S.pg.query('SELECT COUNT(*) n FROM '+t)).rows[0].n);

startScenario('G1','Key: made in Settings, wrong or old keys refused','agent');
E('openSettings()'); E("switchSettingsTab('data',[...document.querySelectorAll('.settings-tab')].find(b=>b.textContent.trim()==='Data'))"); await sleep(60);
check($('agentBox').textContent.includes('off'),'starts off',$('agentBox').textContent);
E('makeAgentKey(false)'); await sleep(80); const oldKey=$('agentKeyOut')?.value;
check(/^ink_agent_/.test(oldKey||''),'key shown once');
E('showAgentBox()'); await sleep(40); check(!$('agentKeyOut'),'not shown again');
E('makeAgentKey(true)'); await sleep(80); const key=$('agentKeyOut').value; E('closeSettings()');
check((await call('GET','agent')).status===401,'no key: refused'); check((await call('GET','agent',null,oldKey)).status===401,'replaced key: refused');
check((await call('GET','agent',null,'ink_agent_'+'x'.repeat(43))).status===401,'made-up key: refused');
const stored=(await S.pg.query('SELECT key_hash FROM agent_key')).rows[0].key_hash; check(!stored.includes(key),'only a fingerprint is stored');
const A=(m,p,b)=>call(m,p,b,key);
const cat=(await A('GET','agent')).catalog; check(cat&&cat.materials.length>0&&!JSON.stringify(cat).includes('0.41'),'catalog lists names, no costs');

startScenario('G2','Same price as the pricer, to the cent','agent');
await S.route('/api/pricing',{method:'POST',headers:dash,body:JSON.stringify({patch:{printLaborRate:5.5,cutLaborRate:6.5,rushPct:25,minChargeOn:true,minChargeDefault:100,minChargeInstall:150,installPerPieceMins:5,qtyBreaks:[{min:10,pct:5}],
  hardwareList:[{name:'H-stake',price:3.5,cost:1.2},{name:'Business cards (500)',price:85,cost:50}],matMarkup:{vinyl:{'3M IJ175C Cast Vinyl':3},laminate:{},substrate:{}},matWaste:{vinyl:{'3M IJ175C Cast Vinyl':10},substrate:{}},defaultTerms:'50% to start, balance before install or pickup.'}})});
await E('pullFromServerOnLoad()'); await sleep(80);
const M=cat.materials, W='3M IJ175C Cast Vinyl', LAM='3M 8508 Over-Laminate';
const made=(o={})=>({type:'made',description:'Sign',production:'print',material:M[0],width:24,height:18,unit:'in',qty:1,...o});
const job=(o={})=>({description:'Test',designNeeded:false,installNeeded:false,items:[made()],...o});
const cl=(o={})=>({name:'Maria Lopez',email:'Maria@Example.com',phone:'555-0101',addr:'1 Main St',city:'Katy',state:'TX',zip:'77494',...o});
const cases=[
  job(), job({rush:true,items:[made({qty:12,substrate:'Coroplast',doubleSided:true}),{type:'saved',name:'h-stake',qty:12}]}),
  job({installNeeded:true,designNeeded:true,items:[made({material:W,laminate:LAM,width:10,height:4.5,unit:'ft',vehicle:'2022 Ford F-150',vehicleJob:true,installLevel:'advanced',designMinutes:105,designLevel:'standard'})]}),
  job({installNeeded:true,items:[made({production:'cut',material:'Oracal 651 Intermediate Cal',width:12.5,height:7.25,qty:3,installLevel:'basic'})]}),
  job({items:[{type:'saved',name:'Business cards (500)',qty:2}]}),
];
let n=0;
for(const j of cases){
  n++; const r=await A('POST','agent',{action:'create-estimate',requestId:'msg-'+n+'-abc',client:cl(),job:j});
  check(r.status==='created','case '+n+' saved',JSON.stringify(r)); if(r.status!=='created')continue;
  await E('pullFromServerOnLoad()'); await sleep(60);
  const p=E(`getProjects().find(p=>p.estNo==='${r.estNo}')`);
  const calc=E(`gatherPricerPDFDataFromSaved(getProjects().find(p=>p.estNo==='${r.estNo}')).total`);
  check(near(calc,r.total),'case '+n+': recalculated by the Dashboard',calc+' vs '+r.total);
  E(`editInPricer('${p.id}')`); await sleep(40);
  // The Dashboard's live pricer at today's rates, with its own install suggestion applied.
  E('useTodaysRates(true)'); d.querySelectorAll('.line-item').forEach(el=>{ if(el.querySelector('.li-install-chk')?.checked)E(`applyInstallSuggestion('${el.id}')`); }); E('recalc()');
  const live=E('gatherPricerPDFData().total'); check(near(live,r.total),'case '+n+': live pricer total',live+' vs '+r.total);
  check(near(E('Number(document.getElementById("minChargeVal").value)'),j.installNeeded?150:100),'case '+n+': right minimum charge');
  E('pricerCleanState=pricerSnapshot();closePricer()');
  check(near(E(`getProjectAmount(getProjects().find(p=>p.id==='${p.id}'))`),r.total),'case '+n+': Sales total');
  const exp=E(`getExpenses('${p.id}').reduce((s,e)=>s+e.amount,0)`); check(near(exp,r.internal.yourCost),'case '+n+': costs recorded',exp+' vs '+r.internal.yourCost);
  const page=await S.route('/api/proof-public?token='+r.clientLink.split('token=')[1]); const pg=await page.json();
  check(near(pg.estimateSummary.total,r.total)&&near(pg.depositAmount,r.deposit),'case '+n+': client page total and deposit');
}
check(await count('clients')===1,'one client for five jobs'); 
E(`openJobModal(getProjects()[0].id)`); await sleep(40); check(d.body.textContent.includes('[AI agent,')||[...d.querySelectorAll('textarea')].some(t=>t.value.includes('[AI agent,')),'job page says the agent made it');

startScenario('G2b','"If you laminate" price','agent');
{ const O='Oraguard 210 Over-Laminate', V='Orajet 3165 (4 Mil Intermediate Calendered)', big={width:10,height:8,unit:'ft'};
  const price=async j=>A('POST','agent',{action:'price',job:j});
  const bare=await price(job({items:[made({material:V,...big})]})), lam=await price(job({items:[made({material:V,laminate:O,...big})]}));
  check(bare.ifLaminated&&near(bare.ifLaminated.total,lam.total),'equals the real laminated price',JSON.stringify([bare.ifLaminated,lam.total]));
  const L0=E("Number(getLaminate()['"+O+"'])*getRates().markup"), diff=lam.breakdown.items[0].matTotal-bare.breakdown.items[0].matTotal;
  check(Math.abs(diff-(L0+0.15)*80)<0.02,'laminate + $0.15/sqft',diff+' vs '+(L0+0.15)*80);
  check(!lam.ifLaminated,'not offered when already laminated');
  check(!(await price(job({items:[made({material:'Fellers Black Label Banner',...big})]}))).ifLaminated,'not offered on banners');
  check(!(await price(job({items:[made({production:'cut',material:'Oracal 651 Intermediate Cal',...big})]}))).ifLaminated,'not offered on cut vinyl');
  const mix=await price(job({items:[made({material:V,...big}),made({material:'Fellers Black Label Banner',...big})]})), mixL=await price(job({items:[made({material:V,laminate:O,...big}),made({material:'Fellers Black Label Banner',...big})]}));
  check(near(mix.ifLaminated.total,mixL.total),'mixed job: only the print changes');
  const r=await A('POST','agent',{action:'create-estimate',requestId:'lam-option-1',client:cl(),job:job({items:[made({material:V,...big})]})});
  const pg=await (await S.route('/api/proof-public?token='+r.clientLink.split('token=')[1])).json(); check(near(pg.estimateSummary.lamOption.total,r.ifLaminated.total),'client page gets it');
  await E('pullFromServerOnLoad()'); await sleep(60); const id=E(`getProjects().find(p=>p.estNo==='${r.estNo}').id`);
  E(`editInPricer('${id}')`); await sleep(40); check($('lpLamOption')?.textContent.includes(E(`fmt(${r.ifLaminated.total})`)),'pricer preview shows it');
  $('pricerSaveBtn').click(); await sleep(80); check(near(E(`getProjects().find(p=>p.id==='${id}').state.form.estimateSummary.lamOption.total`),r.ifLaminated.total),'same after a Dashboard save'); E('pricerCleanState=pricerSnapshot();closePricer()');
  // a job saved before laminating labor existed keeps its price
  E(`(()=>{const l=getProjects(),p=l.find(x=>x.id==='${id}');const pd=JSON.parse(p.state.form.pricerData);delete pd.rates.lamLaborRate;pd.lines[0].lam='${O}';pd.lines[0].lamCost=1;pd.lines[0].lamMk=2;window.__o={state:{form:{pricerData:JSON.stringify(pd)}}};})()`);
  check(near(E('gatherPricerPDFDataFromSaved(__o).lineData[0].matTotal'),bare.breakdown.items[0].matTotal+160),'older jobs don\'t get the new labor');
  E("(()=>{const d=JSON.parse(localStorage.getItem(PRICING_KEY));d.lamOffer='';localStorage.setItem(PRICING_KEY,JSON.stringify(d));})()"); check(E(`laminateOption(getProjects().find(p=>p.id==='${id}'))`)===null,'can be turned off'); await E('pullFromServerOnLoad()');
}
startScenario('G3','Refuses instead of guessing','agent');
const before=await count('projects'); const say=async(j,c=cl(),extra={})=>A('POST','agent',{action:'create-estimate',requestId:'bad-'+Math.random(),client:c,job:j,...extra});
const asks=(r,f)=>r.status==='needs_info'&&r.missing.some(m=>m.field.includes(f));
check(asks(await say(job({items:[made({unitPrice:5})]})),'unitPrice'),'a price from the agent'); check(asks(await say({...job(),discount:10}),'discount'),'a discount');
check(asks(await say(job({items:[made({material:'Gold leaf'})]})),'material'),'unknown material'); check(asks(await say(job({items:[made({width:0})]})),'width'),'no width');
check(asks(await say(job({items:[made({width:'24'})]})),'width'),'text instead of a number'); check(asks(await say(job({items:[made({qty:1.5})]})),'qty'),'half a piece');
check(asks(await say(job({items:[{type:'saved',name:'Tent',qty:1}]})),'name'),'other-shop item with no saved price'); check(asks(await say(job({designNeeded:true})),'designNeeded'),'design time missing');
check(asks(await say(job({designNeeded:true,items:[made({designMinutes:95,designLevel:'basic'})]})),'designMinutes'),'design time not in 15-minute steps');
check(asks(await say(job({installNeeded:true})),'installLevel'),'install level missing'); check(asks(await say(job({items:[]})),'items'),'no items'); check(asks(await say(null),'job'),'no job');
check(asks(await say(job(),cl({email:'new@example.com',phone:''})),'phone'),'new client with no phone'); check(asks(await say(job(),cl({email:'nope'})),'email'),'bad email');
check(asks(await say(job({items:[made({vehicleJob:true})]})),'vehicle'),'wrap with no vehicle');
check(await count('projects')===before&&await count('clients')===1,'nothing was saved by any of these');
for(const b of [{action:'delete',estNo:'EST-1000'},{action:'pay'},{}])check((await A('POST','agent',b)).status===400,'unknown action refused');
for(const p of ['clients','projects','job-meta','pricing','sync-all','db-transfer'])if(S.H[p]&&process.env.REAL_AUTH)check((await A('GET',p)).status===401,'agent key doesn\'t open '+p);
if(process.env.REAL_AUTH)check((await A('POST','agent-key')).status===401,'agent key can\'t make keys');

startScenario('G4','Retries and existing clients','agent');
const one={action:'create-estimate',requestId:'same-message',client:cl({phone:'999',name:'Someone Else'}),job:job()};
const [a,b]=await Promise.all([A('POST','agent',one),A('POST','agent',one)]); const c=await A('POST','agent',one);
check(a.estNo&&a.estNo===b.estNo&&b.estNo===c.estNo&&c.alreadyExisted&&await count('projects')===before+1,'same message three times makes one estimate',JSON.stringify([a.estNo,b.estNo,c.estNo]));
const cr=(await S.pg.query('SELECT name,phone FROM clients')).rows[0]; check(cr.name==='Maria Lopez'&&cr.phone==='555-0101','the client on file isn\'t overwritten');
const two=await Promise.all([1,2,3].map(i=>A('POST','agent',{...one,requestId:'parallel-'+i}))); check(new Set(two.map(x=>x.estNo)).size===3,'three at once get different numbers',two.map(x=>x.estNo).join());
await S.pg.query(`UPDATE clients SET prefs='{"taxExempt":true,"taxCert":"T1","discountPct":10,"depositPct":0}'`);
const pr=await A('POST','agent',{action:'price',client:{email:'maria@example.com'},job:job()}); check(pr.status==='priced'&&pr.breakdown.tax===0&&pr.breakdown.discount>0&&pr.deposit===0&&!pr.saved,'client settings applied',JSON.stringify(pr));
await S.pg.query(`UPDATE clients SET prefs='{}'`);

startScenario('G5','Deposit → Awaiting Artwork, notes, lookups','agent');
const est=a.estNo, tok=a.clientLink.split('token=')[1];
check((await A('POST','agent',{action:'awaiting-artwork',estNo:est})).status===409,'not before the deposit');
await S.route('/api/proof-public?token='+tok,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'accept-estimate',name:'Maria Lopez',total:a.total})});
check((await A('POST','agent',{action:'awaiting-artwork',estNo:est})).status===409,'accepting without paying isn\'t enough');
await S.route('/api/create-checkout-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:tok,amountType:'deposit'})});
await S.stripe.pay(S.stripe.created.at(-1));
let j=(await A('GET','agent?estNo='+est)).jobs[0]; check(j.depositReceived&&near(j.paid,a.deposit)&&j.accepted,'lookup shows the deposit',JSON.stringify(j));
check((await A('POST','agent',{action:'awaiting-artwork',estNo:est})).status==='art','status moves after the deposit');
await A('POST','agent',{action:'add-note',estNo:est,note:'Similar jobs ran $90-110.'});
await E('pullFromServerOnLoad()'); await sleep(60); const meta=E(`getJobMeta(getProjects().find(p=>p.estNo==='${est}').id)`);
check(meta.status==='art'&&/Made this estimate[\s\S]*Similar jobs/.test(meta.notes),'Dashboard shows the status and both notes',JSON.stringify(meta.notes));
await S.pg.query(`UPDATE job_meta SET status='prod' WHERE project_id=(SELECT id FROM projects WHERE est_no='${est}')`);
check((await A('POST','agent',{action:'awaiting-artwork',estNo:est})).status===409,'never moves a job backwards');
check((await A('GET','agent?email=MARIA@example.com')).jobs.length===before+4&&(await A('GET','agent?jobs=open')).jobs.length===before+4,'jobs by email and all open jobs');
await S.pg.query("UPDATE projects SET state='{\"form\":{}}' WHERE est_no='EST-1000'"); check((await A('GET','agent?jobs=open')).jobs.length===before+4,'an old job with no numbers doesn\'t break the list');

startScenario('G6','Turning it off','agent');
E('turnOffAgent()'); await sleep(60); check((await A('GET','agent')).status===401,'key stops working');
check(!D.errs.length,'no errors on the Dashboard',D.errs.join(' | ')); check(!S.serverLog.length,'no server errors',S.serverLog.join(' | '));
S.restoreConsole(); console.log(`${R.passed}/${R.checks} checks passed`); process.exit(R.fails.length?1:0);
