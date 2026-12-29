// The whiteboard check (Dec 29): the deposit moves the job to Awaiting Artwork, the client can approve the current proof
// after asking for changes, a different job isn't a revision, and a quote's days count from when it was sent.
import * as L from './pass-lib.mjs'; import fs from 'node:fs'; import { JSDOM, VirtualConsole } from 'jsdom';
const {check,sleep,startScenario,R}=L;
const S=await L.bootServer(), D=await L.bootDashboard(S); const {E,d,$}=D, U=L.ui(D), DAY=864e5;
const q=async(sql,p=[])=>(await S.pg.query(sql,p)).rows, pull=async()=>{ E('recentPushes=[]'); await E('pullFromServerOnLoad()'); await sleep(50); };
let n=5000;
const job=async(name,extra={})=>{
  E(`addClient({name:'${name}',email:'c${++n}@x.example',prefs:{}})`); await sleep(40); const cid=E(`getClients().find(c=>c.name==='${name}').id`);
  E(`openPricer(${n},'${cid}')`); await sleep(15); L.fillItem(D,d.querySelector('#lineItemsContainer .line-item'),{desc:'Sign',mode:'flat',price:400}); L.fillJob(D,{setupMins:0,desc:'Sign',fee:false,...extra}); E('recalc()'); $('pricerSaveBtn').click(); await sleep(90); E('closePricer()');
  const id=E(`getProjects().find(p=>p.clientId==='${cid}').id`); E(`openJobPage('${id}')`); await sleep(50); await E(`getOrCreateClientLink('${id}')`); await sleep(60);
  const tok=(await q('select token from proof_shares where project_id=$1',[id]))[0].token, url='/api/proof-public?token='+tok;
  const o={id,cid,tok,est:E(`getProjects().find(p=>p.id==='${id}').estNo`),meta:()=>E(`getJobMeta('${id}')`),amt:()=>E(`getProjectAmount(getProjects().find(p=>p.id==='${id}'))`),
    db:async()=>(await q('select * from job_meta where project_id=$1',[id]))[0]||{}, share:async()=>(await q('select * from proof_shares where project_id=$1',[id]))[0],
    put:m=>E(`setJobMeta('${id}',{...getJobMeta('${id}'),...${JSON.stringify(m)}})`), pub:async()=>(await S.route(url)).json(), post:async b=>(await S.route(url,{method:'POST',body:JSON.stringify(b)})).status,
    card:async type=>{ const v=await o.pub(); await S.route('/api/create-checkout-session',{method:'POST',body:JSON.stringify({token:tok,amountType:type,total:v.estimateSummary.total,terms:v.terms})}); await S.stripe.pay(S.stripe.created.at(-1)); await pull(); },
    cash:async a=>{ E(`openPaymentModal('${id}')`); await sleep(20); $('pmtAmount').value=String(a); E('submitPayment()'); await sleep(50); },
    ask:async note=>{ await o.post({response:'changes',note}); await pull(); await E(`loadClientLinkStatus('${id}')`); },
    upload:async x=>{ o.put({proofLink:`https://drive.google.com/file/d/${x}/view`}); await E(`resetClientResponseAndMarkAwaiting('${id}',true)`); await sleep(60); },
    price:async p=>{ E(`editInPricer('${id}')`); await sleep(20); U.type(d.querySelector('.li-total-price'),p); E('recalc()'); $('pricerSaveBtn').click(); await sleep(90); E('closePricer()'); await E(`loadClientLinkStatus('${id}')`); },
    page:async()=>{ const x=new JSDOM(fs.readFileSync(L.ROOT+'proof.html','utf8'),{url:'https://x.netlify.app/proof.html?token='+tok,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),beforeParse(w){ w.fetch=S.route; }}); await sleep(120); return x.window.document; },
    need:t=>JSON.parse(E('JSON.stringify(notifs.needs)')).find(z=>z.projectId===id&&z.type===t) };
  return o; };

startScenario('X1','The deposit is in: Awaiting Artwork');
const a=await job('Card Deposit'); await a.card('deposit'); check(a.meta().status==='art'&&(await a.db()).status==='art'&&Number((await a.db()).status_at)>0,'by card',a.meta().status);
const b=await job('Cash Deposit'); await b.cash(100); check(b.meta().status==='send','part of the deposit is not enough'); await b.cash(116.5); check(b.meta().status==='art'&&(await b.db()).status==='art'&&/now at "Awaiting Artwork"/.test(d.body.textContent),'by cash, once it adds up');
b.put({status:'send'}); await b.cash(50); check(b.meta().status==='send','put back by hand: a later payment leaves it there');
const c=await job('Paid Late'); c.put({status:'prep'}); await c.card('full'); check(c.meta().status==='prep','a job further along stays where it is',c.meta().status);
const z=await job('No Deposit',{depositPct:0}); await z.cash(100); check(z.meta().status==='send','no deposit: a part payment does not start it'); await z.cash(333); check(z.meta().status==='art','paid in full does',z.meta().status);
const st=await job('Stages'); await q("update projects set state=jsonb_set(state,'{form,estimateSummary,paySchedule}','[25,75]') where id=$1",[st.id]); await st.card('deposit'); check((await st.db()).status==='art'&&L.near(Number((await st.db()).payments[0].amount),108.25),'paid in stages: the first one',JSON.stringify([(await st.db()).status,(await st.db()).payments]));

startScenario('X2','Approving the current proof after asking for changes');
await a.upload('A1'); await a.ask('bluer'); check(a.meta().status==='revision','changes asked'); let doc=await a.page(), g=x=>doc.getElementById(x);
check(/You requested changes/.test(doc.body.textContent)&&!!g('approveBtn')&&!g('changesBtn'),'the page still offers to approve it as it is'); g('approveBtn').click(); check(g('confirmApproveBtn').disabled&&g('approveConfirm').style.display==='block'&&g('mainActions').style.display==='none','with the same three checks'); g('cancelApproveBtn').click(); check(g('mainActions').style.display==='block'&&g('approveConfirm').style.display==='none','Cancel goes back');
g('approveBtn').click(); doc.querySelectorAll('[data-check]').forEach(x=>x.click()); g('confirmApproveBtn').click(); await sleep(120); await pull(); check(a.meta().status==='approved'&&(await a.share()).response==='approved'&&a.amt()===433,'approved, nothing added',a.meta().status);
doc=await a.page(); check(!doc.getElementById('approveBtn'),'nothing left to approve');
const h=await job('By Hand'); await h.card('deposit'); await h.upload('H1'); await h.ask('x'); h.put({status:'approved'}); await sleep(40); check(!(await h.page()).getElementById('approveBtn'),'approved by hand: no button');

startScenario('X3','A new size is not a revision');
const e=await job('Job Change'); await e.card('deposit'); await e.upload('E1'); await e.ask('make it 4x8'); await e.price(600); check(E(`revisionsAsked('${e.id}',clientLinkCache['${e.id}'])`)===0,'new price: not counted');
await e.post({action:'accept-estimate',total:649.5,terms:(await e.pub()).terms}); check(!(await e.page()).getElementById('approveBtn'),'new price accepted: the old proof can not be approved'); await e.upload('E2'); check((await e.share()).changes_count===0&&!e.meta().charges?.length,'nor on the server',(await e.share()).changes_count);
for(const i of [1,2]){ await e.ask('color '+i); await e.upload('E'+(i+2)); } check(e.amt()===649.5&&(await e.share()).changes_count===2,'the two included revisions are still there',e.amt());
await e.ask('bigger'); check(E(`revisionsUsedUp('${e.id}')`),'a third request'); await e.price(800); check(!E(`revisionsUsedUp('${e.id}')`),'priced again: not an extra revision'); await e.upload('E5'); check(L.near(e.amt(),866)&&!e.meta().charges?.length,'no $20 on top of the new price',e.amt());
await e.ask('color 3'); await e.upload('E6'); check(L.near(e.amt(),886)&&e.meta().charges.length===1,'the third real revision: $20',e.amt());
const k=await job('Keeps It'); await k.card('deposit'); await k.upload('K1'); await k.ask('bigger?'); await k.price(600); await k.price(400); const v=await k.pub(); check(!!v.estimateAccepted&&!v.needsAcceptance&&!!(await k.page()).getElementById('approveBtn'),'says no to the new price: the first one back, still accepted, and they can approve');

startScenario('X4','No answer on the quote: counted from when it was sent');
const f=await job('Old Quote'), back=days=>q("update projects set saved_at=$2, state=jsonb_set(state,'{form,estimateSummary,quotedAt}',to_jsonb($3::text)) where id=$1",[f.id,new Date(Date.now()-days*DAY).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}),new Date(Date.now()-days*DAY).toISOString()]);
await q('update job_meta set status_at=0 where project_id=$1',[f.id]); await back(5); await pull(); check(/for 5 days/.test(f.need('stale')?.text),'5 days old, nothing sent from the app',f.need('stale')?.text);
E(`openJobPage('${f.id}')`); await sleep(60); [...$('clientLinkSection-'+f.id).querySelectorAll('a')].find(x=>/Email link/.test(x.textContent)).click(); await sleep(80); check(!f.need('stale')&&/Quote email opened from the app/.test($('job-page').textContent),'email opened: the days start again, and it is in Calls & emails');
await q("update clients set log=(select jsonb_agg(x||jsonb_build_object('id','log_'||$2::text||'_1')) from jsonb_array_elements(log) x) where id=$1",[f.cid,String(Date.now()-3*DAY)]); await pull(); check(/for 3 days/.test(f.need('stale')?.text),'3 days after: reminded',f.need('stale')?.text);
await f.price(500); E('refreshReminders()'); check(!f.need('stale'),'a new price starts them again');

startScenario('X5','What the agent sees as owed');
await q("insert into job_meta(project_id) values($1) on conflict do nothing",[f.id]); await q("update job_meta set status='done', payments=$2 where project_id=$1",[f.id,JSON.stringify([{id:'p1',amount:541.25,method:'Cash',date:'Dec 1, 2026'},{id:'p2',amount:-100,notOwed:100,method:'Refund — Cash',date:'Dec 2, 2026'}])]);
const agent=(await import('./agent.js')).default, {hashKey,newKey}=await import('./_shared/agent-auth.js'), key=newKey(); await q('insert into agent_key(id,key_hash) values(1,$1)',[hashKey(key)]);
const H=()=>agent(new Request('https://x/api/agent?client=Old%20Quote',{headers:{authorization:'Bearer '+key}})).then(r=>r.json()).catch(x=>({error:String(x)}));
let r=await H(); check(r.client?.owedNow===0&&r.client.jobs[0].balance===0,'a refund they do not owe again is not owed',JSON.stringify(r).slice(0,300)); await q("update job_meta set status='cancelled' where project_id=$1",[f.id]); r=await H(); check(r.client?.jobs[0].balance===0&&r.client.jobs[0].nextPayment===null,'a cancelled job owes nothing');

console.log(`\nGROUP X  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',D.errs,S.serverLog.slice(0,6)); process.exit(R.fails.length||D.errs.length?1:0);
