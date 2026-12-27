// Replacing a proof that's already approved: the pop-up, each answer, and the $20 extra revision.
import * as L from './pass-lib.mjs';
const {check,sleep,startScenario,R}=L;
const S=await L.bootServer(), D=await L.bootDashboard(S); const {E,d,w,$}=D;
const q=async(sql,p=[])=>(await S.pg.query(sql,p)).rows, CHECKS={spelling:true,sizes:true,colors:true};
E("addClient({name:'Gulf & <b>Coast</b>',email:'office@gcd.example'})"); await sleep(40); const cid=E('getClients()[0].id');
const job=async desc=>{ E(`openPricer(E2E_NO=(typeof E2E_NO==='undefined'?3000:E2E_NO)+1,'${cid}')`); await sleep(15); L.fillItem(D,d.querySelector('#lineItemsContainer .line-item'),{desc,mode:'flat',price:400}); L.fillJob(D,{setupMins:0,desc,fee:false}); E('recalc()'); $('pricerSaveBtn').click(); await sleep(90); E('closePricer()'); return E('getProjects()').find(p=>JSON.stringify(p.state).includes(desc)).id; };
const meta=id=>E(`getJobMeta('${id}')`), put=(id,m)=>E(`setJobMeta('${id}',{...getJobMeta('${id}'),...${JSON.stringify(m)}})`), amt=id=>E(`getProjectAmount(getProjects().find(p=>p.id==='${id}'))`);
const row=async id=>(await q('select status,proof_link,charges from job_meta where project_id=$1',[id]))[0], share=async id=>(await q('select response,changes_count from proof_shares where project_id=$1',[id]))[0];
// Google Drive stand-in: every upload gets its own link
let n=0, uploads=0, serverDown=false; const real=w.fetch;
w.fetch=async(u,o={})=>{ u=String(u); const r=j=>({ok:true,status:200,json:async()=>j}); if(serverDown&&/proof-share/.test(u))return {ok:false,status:500,json:async()=>({})}; if(!/googleapis/.test(u))return real(u,o);
  if(/upload\/drive/.test(u)){ uploads++; n++; return r({id:'N'+n}); } if(/webViewLink/.test(u))return r({webViewLink:`https://drive.google.com/file/d/N${n}/view`}); if(/files\?q=/.test(u))return r({files:[{id:'dir',name:'x'}]}); return r({id:'x'}); };
E("driveAccessToken='t';driveExpiresAt=Date.now()+3e6");
const open=()=>$('proofAgainModal').classList.contains('open'), text=()=>$('proofAgainModal').textContent.replace(/\s+/g,' ');
// The real file picker's handler, with a file in it
const pick=async(id,name='new version.pdf')=>{ const i=$('rowProofFileInput'); i.dataset.jobId=id; Object.defineProperty(i,'files',{value:[new w.File(['x'],name)],configurable:true}); E("handleRowProofFileSelected(document.getElementById('rowProofFileInput'))"); await sleep(120); };
const link=async id=>{ await E('getOrCreateClientLink')(id); return (await q('select token from proof_shares where project_id=$1',[id]))[0].token; };
const answer=async(id,response)=>{ const t=(await q('select token from proof_shares where project_id=$1',[id]))[0].token, pl=meta(id).proofLink.replace('/view','/preview'); await sleep(5); const r=await S.route('/api/proof-public?token='+t,{method:'POST',body:JSON.stringify({response,note:'x',proof:pl,checks:CHECKS})}); if(!r.ok)throw new Error('answer '+r.status+JSON.stringify(await r.json())); };
const pull=async()=>{ E('recentPushes=[]'); await E('pullFromServerOnLoad()'); await sleep(50); };
const client=async t=>(await S.route('/api/proof-public?token='+t)).json();

const a=await job('Lobby sign'), tok=await link(a); E(`openJobPage('${a}')`); await sleep(60);

startScenario('P1','No pop-up when nothing was approved');
await pick(a); check(!open()&&meta(a).proofLink.includes('N1')&&meta(a).status==='awaiting','first proof: no question',meta(a).status);
await pick(a); check(!open()&&meta(a).proofLink.includes('N2')&&meta(a).status==='awaiting','client still looking at it: no question');
await answer(a,'changes'); await pull(); await pick(a); check(!open()&&meta(a).proofLink.includes('N3')&&meta(a).status==='awaiting'&&(await share(a)).response===null,'the client asked for changes: no question');

startScenario('P2','Approved: closing it changes nothing');
await answer(a,'approved'); await pull(); check(meta(a).status==='approved','approved by the client'); const before=uploads;
await pick(a,'sign <i>v4</i>.pdf'); check(open()&&/already approved\. Should the client approve the new version too\?/.test(text()),'asks'); check(text().includes('Gulf & <b>Coast</b>')&&text().includes('sign <i>v4</i>.pdf')&&!$('proofAgainLine').querySelector('*'),'names the job and the file, as typed',text());
check(/goes back to "Awaiting Proof Approval"/.test(text())&&/stays at "Proof Approved"\. Their page will show/.test(text())&&/Neither choice adds the \$20 extra revision/.test(text()),'says what each choice does',text()); check(uploads===before,'nothing uploaded while it asks');
d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true})); await sleep(80); check(!open()&&uploads===before&&meta(a).proofLink.includes('N3')&&meta(a).status==='approved'&&(await share(a)).response==='approved','Escape: old proof, still approved'); check(/Not replaced/.test($('jp-proof-status').textContent),'and the job says so',$('jp-proof-status').textContent);
await pick(a); $('proofAgainModal').querySelector('.modal-close').click(); await sleep(80); check(!open()&&uploads===before&&meta(a).proofLink.includes('N3'),'the ✕ too');

startScenario('P3','No, keep it approved');
await pick(a); $('proofAgainNo').click(); await sleep(120); let r=await row(a); check(!open()&&/N4/.test(r.proof_link)&&r.status==='approved'&&(await share(a)).response==='approved','new file, still approved, on the server too',JSON.stringify(r));
let c=await client(tok); check(/N4/.test(c.proofEmbedUrl)&&c.response==='approved','the client sees the new file and isn\'t asked');

startScenario('P4','Yes, ask them again');
await pick(a); $('proofAgainYes').click(); await sleep(150); r=await row(a); check(/N5/.test(r.proof_link)&&r.status==='awaiting'&&(await share(a)).response===null,'new file, waiting on the client again, on the server too',JSON.stringify(r)); await pull(); check(meta(a).status==='awaiting','and it stays that way after a sync',meta(a).status);
c=await client(tok); check(/N5/.test(c.proofEmbedUrl)&&!c.response&&c.status==='awaiting','the client can approve or ask for changes'); check([...$('job-page').querySelectorAll('a[href^="mailto:"]')].some(x=>/proof/i.test(x.textContent)),'the proof email is offered');
await answer(a,'approved'); await pull(); check(meta(a).status==='approved','approved again');

startScenario('P5','In production, done, cancelled');
for(const [st,label] of [['prod','In Production'],['done','Done']]){ put(a,{status:st}); await sleep(40); await pick(a); check(open()&&text().includes(`stays at "${label}"`),st+': asks'); $('proofAgainNo').click(); await sleep(120); check(meta(a).status===st&&(await share(a)).response==='approved',st+': kept',meta(a).status); }
put(a,{status:'prod'}); await pick(a); $('proofAgainYes').click(); await sleep(150); check((await row(a)).status==='awaiting','in production, yes: waits for the client again');
put(a,{status:'cancelled'}); await pick(a); check(!open()&&meta(a).status==='cancelled','cancelled: no question, stays cancelled'); put(a,{status:'awaiting'}); await sleep(40);

startScenario('P6','The answer this device hasn\'t heard about yet');
await answer(a,'approved'); check(meta(a).status==='awaiting','this device still thinks it\'s waiting'); await pick(a); check(open(),'asks anyway'); $('proofAgainNo').click(); await sleep(120); await pull(); check(meta(a).status==='approved'&&(await share(a)).response==='approved','kept approved',meta(a).status);

startScenario('P7','The $20 extra revision');
const b=await job('Window decals'); await link(b); await pick(b); const base=amt(b), n$=()=>(meta(b).charges||[]).length;
for(let i=0;i<2;i++){ await answer(b,'changes'); await pull(); await pick(b); } check(n$()===0,'two included');
await answer(b,'changes'); await pull(); await pick(b); check(!open()&&n$()===1&&L.near(amt(b),base+20),'the third is $20',amt(b));
await answer(b,'approved'); await pull(); await pick(b); $('proofAgainNo').click(); await sleep(120); check(n$()===1,'kept approved: nothing added'); await pick(b); $('proofAgainYes').click(); await sleep(150); check(n$()===1&&meta(b).status==='awaiting','asked again: nothing added');
await pick(b); check(!open()&&n$()===1,'a corrected file after that: nothing added'); await answer(b,'approved'); await pull(); check(n$()===1&&L.near(amt(b),base+20),'approved: still just the one',amt(b));
await pick(b); $('proofAgainYes').click(); await sleep(150); await answer(b,'changes'); await pull(); check(n$()===1,'they ask for another change: nothing yet'); await pick(b); check(!open()&&n$()===2&&L.near(amt(b),base+40)&&(await row(b)).charges.length===2,'that new version is one more, once',amt(b)); await pick(b); check(n$()===2,'and not twice');
// Marked approved by hand (on the phone) while their last answer was "changes"
await answer(b,'changes'); await pull(); put(b,{status:'approved'}); await sleep(40); await pick(b); check(open()&&!/approved by them/.test(text()),'approved by hand: asks, without saying they approved it'); $('proofAgainYes').click(); await sleep(150); check(n$()===2&&(await share(b)).response===null&&meta(b).status==='awaiting','nothing added by surprise',n$());

startScenario('P8','No client link yet, and no connection');
const e=await job('Banner'); put(e,{proofLink:'https://drive.google.com/file/d/OLD/view',status:'approved'}); await sleep(40); await pick(e); check(open()&&!/approved by them/.test(text()),'approved by hand, no link: asks'); $('proofAgainYes').click(); await sleep(150); check(meta(e).status==='awaiting'&&!meta(e).proofLink.includes('OLD'),'waits for the client'); check(/Get the client link/.test(d.querySelector('.toast-container').textContent),'reminds to send the link');
put(a,{status:'approved'}); await sleep(40); const old=meta(a).proofLink; serverDown=true; D.alerts.length=0; await pick(a); check(open(),'server down: still asks'); $('proofAgainYes').click(); await sleep(150); check(meta(a).proofLink===old&&meta(a).status==='approved'&&D.alerts.some(x=>/old proof is still up/.test(x)),'server down: the old proof stays, and it says so',D.alerts.join()); serverDown=false;
await pick(a); $('proofAgainYes').click(); await sleep(150); check(meta(a).status==='awaiting'&&meta(a).proofLink!==old,'works when it\'s back');
console.log(`\nGROUP P  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',D.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
