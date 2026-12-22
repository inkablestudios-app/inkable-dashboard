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

startScenario('G2b','Laminating labor: only if the item has laminate','agent');
{ const O='Oraguard 210 Over-Laminate', V='Orajet 3165 (4 Mil Intermediate Calendered)', big={width:10,height:8,unit:'ft'};
  const price=async o=>(await A('POST','agent',{action:'price',job:job({items:[made({material:V,...big,...o})]})})).breakdown.items[0].matTotal;
  const r=E('getRates()'), v=E(`getVinyl()['${V}']`), l=E(`getLaminate()['${O}']`);
  const bare=await price({}), lam=await price({laminate:O});
  check(near(bare,((v+r.printCost)*r.markup+r.printLaborRate)*80),'no laminate: nothing added',bare);
  check(near(lam,((v+r.printCost+l)*r.markup+r.printLaborRate+0.15)*80),'laminate: its price + $0.15/sqft',lam);
  const old=lab=>E(`gatherPricerPDFDataFromSaved({state:{form:{pricerData:JSON.stringify({rates:(()=>{const x=rateSnapshot();${lab?'':'delete x.lamLaborRate;'}return x;})(),lines:[{vinyl:'${V}',vinylCost:1,lam:'${O}',lamCost:1,printed:true,w:'10',h:'8',wFt:true,hFt:true,qty:'1'}]})}}}).lineData[0].matTotal`);
  check(near(old(true)-old(false),12),'a job saved before this keeps its price',old(true)+' '+old(false));
}
startScenario('G3','Refuses instead of guessing','agent');
const before=await count('projects'); const say=async(j,c=cl(),extra={})=>A('POST','agent',{action:'create-estimate',requestId:'bad-'+Math.random(),client:c,job:j,...extra});
const asks=(r,f)=>r.status==='needs_info'&&r.missing.some(m=>m.field.includes(f));
check(asks(await say(job({items:[made({unitPrice:5})]})),'unitPrice'),'a price from the agent'); check(asks(await say({...job(),discount:10}),'discount'),'a discount');
check(asks(await say(job({items:[made({material:'Gold leaf'})]})),'material'),'unknown material'); check(asks(await say(job({items:[made({width:0})]})),'width'),'no width');
check(asks(await say(job({items:[made({width:'24'})]})),'width'),'text instead of a number'); check(asks(await say(job({items:[made({qty:1.5})]})),'qty'),'half a piece');
check(asks(await say(job({items:[{type:'saved',name:'Tent',qty:1}]})),'name'),'other-shop item with no saved price');
check(asks(await say(job({designNeeded:true,items:[made({designMinutes:95,designLevel:'basic'})]})),'designMinutes'),'design time not in 15-minute steps');
check(asks(await say(job({installNeeded:true,items:[made({installLevel:'hard'})]})),'installLevel'),'made-up install level');
check(asks(await say(job({designNeeded:true,items:[made({designLevel:'hard'})]})),'designLevel'),'made-up design level'); check(asks(await say(job({items:[made({designMinutes:60})]})),'designMinutes'),'design time with no design asked for');
check(asks(await say(job({designNeeded:'yes'})),'designNeeded'),'text instead of true/false'); check(asks(await say(job({items:[]})),'items'),'no items'); check(asks(await say(null),'job'),'no job');
check(asks(await say(job(),cl({email:'new@example.com',phone:''})),'phone'),'new client with no phone'); check(asks(await say(job(),cl({email:'nope'})),'email'),'bad email');
check(asks(await say(job({items:[made({vehicleJob:true})]})),'vehicle'),'wrap with no vehicle');
check(await count('projects')===before&&await count('clients')===1,'nothing was saved by any of these');
for(const b of [{action:'delete',estNo:'EST-1000'},{action:'pay'},{}])check((await A('POST','agent',b)).status===400,'unknown action refused');
for(const p of ['clients','projects','job-meta','pricing','sync-all','db-transfer','notifications'])if(S.H[p]&&process.env.REAL_AUTH)check((await A('GET',p)).status===401,'agent key doesn\'t open '+p);
if(process.env.REAL_AUTH)check((await A('POST','agent-key')).status===401,'agent key can\'t make keys');

startScenario('G3b','Defaults instead of stopping, each one marked','agent');
{ const price=j=>A('POST','agent',{action:'price',job:j}), same=async(short,full,what,marks)=>{ const x=await price(short), y=await price(full);
    check(x.status==='priced'&&y.status==='priced'&&near(x.total,y.total),what+': same price as spelling it out',JSON.stringify([x,y]));
    check(x.assumptions?.length===marks.length&&marks.every((m,i)=>m.test(x.assumptions[i])),what+': marked',JSON.stringify(x.assumptions)); check(y.assumptions?.length===0,what+': nothing marked when it was given',JSON.stringify(y.assumptions)); };
  const big={width:10,height:8,unit:'ft'}, bare=(o={})=>{ const j=job(o); for(const k of ['designNeeded','installNeeded'])if(!(k in o))delete j[k]; return j; };
  await same(bare({items:[made(big)]}),job({items:[made(big)]}),'not mentioned',[/artwork ready/,/pickup/]);
  await same(job({installNeeded:true,items:[made(big)]}),job({installNeeded:true,items:[made({...big,installLevel:'standard'})]}),'install level',[/install level set to Standard/]);
  await same(job({designNeeded:true,items:[made(big),made(big)]}),job({designNeeded:true,items:[made({...big,designMinutes:60,designLevel:'standard'}),made(big)]}),'design hour, once per job',[/Item 1: design time set to 1 hour, standard/]);
  await same(job({designNeeded:true,items:[made({...big,designMinutes:90})]}),job({designNeeded:true,items:[made({...big,designMinutes:90,designLevel:'standard'})]}),'design level only',[/design level set to Standard/]);
  await same(job({designNeeded:true,items:[{type:'saved',name:'Business cards (500)',qty:2}]}),job({designNeeded:true,items:[{type:'saved',name:'Business cards (500)',qty:2,designMinutes:60,designLevel:'standard'}]}),'design on a saved item',[/1 hour/]);
  check(asks(await price(bare({items:[made({width:undefined})]})),'width'),'a missing size still goes to the client');
  check(asks(await price(bare({items:[made({installLevel:'basic'})]})),'installNeeded'),'an install level is never silently priced as pickup');
  const n0=await count('projects'), r=await A('POST','agent',{action:'create-estimate',requestId:'defaults-1',client:cl(),job:bare({designNeeded:true,items:[{type:'saved',name:'Business cards (500)',qty:2}]})});
  check(r.status==='created'&&r.assumptions.length===2,'saved with defaults',JSON.stringify(r));
  await E('pullFromServerOnLoad()'); await sleep(60); const p=E(`getProjects().find(p=>p.estNo==='${r.estNo}')`), notes=E(`getJobMeta('${p.id}').notes`);
  check((notes.match(/CHECK \(assumed\)/g)||[]).length===2&&/1 hour/.test(notes)&&/pickup/.test(notes),'internal notes list each default',notes);
  E(`editInPricer('${p.id}')`); await sleep(40); check(near(E('gatherPricerPDFData().total'),r.total),'pricer shows the same total'); E('pricerCleanState=pricerSnapshot();closePricer()');
  const pg=await (await S.route('/api/proof-public?token='+r.clientLink.split('token=')[1])).text(); check(!/assumed|CHECK/.test(pg),'the client never sees the marks');
  await S.pg.query('DELETE FROM projects WHERE est_no=$1',[r.estNo]); check(await count('projects')===n0,'test estimate removed'); await E('pullFromServerOnLoad()'); }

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
