// Extra revisions on the last payment, the final invoice's date, and the payment reminders.
import * as L from './pass-lib.mjs'; import fs from 'node:fs'; import { JSDOM, VirtualConsole } from 'jsdom';
const {check,sleep,startScenario,R}=L;
const S=await L.bootServer(), D=await L.bootDashboard(S); const {E,d,$}=D, U=L.ui(D), DAY=864e5;
const q=async(sql,p=[])=>(await S.pg.query(sql,p)).rows;
E("addClient({name:'Gulf Coast Dental',email:'office@gcd.example',prefs:{contact:'Rachel Kim'}})"); await sleep(40); const cid=E('getClients()[0].id');
E(`openPricer(3001,'${cid}')`); await sleep(15); L.fillItem(D,d.querySelector('#lineItemsContainer .line-item'),{desc:'Lobby sign',mode:'flat',price:400}); L.fillJob(D,{setupMins:0,desc:'Lobby sign',fee:false}); E('recalc()'); $('pricerSaveBtn').click(); await sleep(90); E('closePricer()');
const id=E('getProjects()[0].id'), meta=()=>E(`getJobMeta('${id}')`), put=m=>E(`setJobMeta('${id}',{...getJobMeta('${id}'),...${JSON.stringify(m)}})`), amt=()=>E(`getProjectAmount(getProjects().find(p=>p.id==='${id}'))`);
const page=()=>$('job-page').textContent.replace(/\s+/g,' '), sec=()=>$('clientLinkSection-'+id), mails=()=>[...sec().querySelectorAll('a[href^="mailto:"]')], names=()=>mails().map(a=>a.textContent.trim()).join();
const read=a=>{ const u=new URL(a.getAttribute('href')); return {subject:u.searchParams.get('subject'),body:u.searchParams.get('body')}; };
const pull=async()=>{ E('recentPushes=[]'); await E('pullFromServerOnLoad()'); await sleep(50); await E(`loadClientLinkStatus('${id}')`); E('renderJobPage()'); await sleep(20); };
const upload=async n=>{ put({proofLink:`https://drive.google.com/file/d/${n}/view`}); await E(`resetClientResponseAndMarkAwaiting('${id}',true)`); await sleep(60); };
E(`openJobPage('${id}')`); await sleep(60); sec().querySelector('button').click(); await sleep(120);
const tok=(await q('select token from proof_shares'))[0].token, post=b=>S.route('/api/proof-public?token='+tok,{method:'POST',body:JSON.stringify(b)}), pub=async()=>(await S.route('/api/proof-public?token='+tok)).json();
const co=async(type,extra={})=>{ const r=await S.route('/api/create-checkout-session',{method:'POST',body:JSON.stringify({token:tok,amountType:type,...extra})}); return {status:r.status,...await r.json()}; };
const ask=async(i,note)=>{ await post({response:'changes',note,proof:`https://drive.google.com/file/d/R${i}/preview`}); await pull(); };
const base=433, late=()=>JSON.parse(E('JSON.stringify(notifs.needs)')).find(n=>n.type==='overdue'&&n.projectId===id);

startScenario('M1','The deposit, then two included revisions');
check(amt()===base,'the estimate',amt()); let c=await co('deposit',{total:base,terms:(await pub()).terms}); await S.stripe.pay(S.stripe.created.at(-1)); await pull(); check(E(`getAmountPaid('${id}')`)===216.5,'deposit in',c.error);
await upload('R1'); for(const i of [1,2]){ await ask(i,'v'+i); await upload('R'+(i+1)); } check(!meta().charges?.length&&amt()===base,'both included: nothing added');

startScenario('M2','The third one is added to the last payment');
await ask(3,'one more'); check(amt()===base&&/adds it to the last payment/.test(sec().textContent),'asking for it adds nothing yet',sec().textContent);
E("applyStatusChange('"+id+"','awaiting')"); await sleep(60); check(amt()===base,'changing the status by hand adds nothing'); await ask(3,'one more'); await q("update proof_shares set changes_count=3"); await pull();
await upload('R4'); check(L.near(amt(),453)&&meta().charges.length===1&&meta().charges[0].id==='rev_3','the new version does: $20, once',amt()); await upload('R4b'); check(meta().charges.length===1,'a corrected file for the same round is not another one');
await pull(); check((await q('select charges from job_meta'))[0].charges.length===1&&meta().charges.length===1&&/Extra revision · .*tax included.*\$20\.00/.test(page()),'saved on the server, shown on the job',page().slice(0,900));
let v=await pub(); check(v.estimateSummary.total===453&&v.balance===236.5&&!!v.estimateAccepted&&!v.needsAcceptance&&v.hideEstimate&&v.depositAmount===216.5,'client page: new balance, still accepted, same deposit',JSON.stringify([v.balance,v.needsAcceptance,v.depositAmount]));
const cp=new JSDOM(fs.readFileSync(L.ROOT+'proof.html','utf8'),{url:'https://x.netlify.app/proof.html?token='+tok,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),beforeParse(w){ w.fetch=S.route; }}); await sleep(120); const ct=cp.window.document.getElementById('mainCard').textContent; check(/total includes 1 extra revision: \$20\.00/.test(ct)&&/Pay Remaining Balance — \$236\.50/.test(ct),'and why',ct.replace(/\s+/g,' '));
const f=()=>E(`JSON.parse(JSON.stringify(getJobFinancials(getProjects().find(p=>p.id==='${id}'))))`); check(L.near(f().tax,33+1.52)&&L.near(f().taxable,400+18.48)&&f().revenue===453,'the tax inside the $20 is in the tax report',JSON.stringify(f()));

startScenario('M3','Taking it off, and adding one by hand');
[...$('job-page').querySelectorAll('button')].find(b=>b.textContent==='Take off').click(); await sleep(60); check(amt()===base&&(await q('select charges from job_meta'))[0].charges.length===0,'taken off here and on the server'); await pull(); check(amt()===base,'and stays off');
[...$('job-page').querySelectorAll('button')].find(b=>/＋ Extra revision \(\$20\)/.test(b.textContent)).click(); await sleep(60); check(amt()===453,'added by hand (asked by phone)');
const dl=E(`(()=>{ const p=getProjects().find(x=>x.id==='${id}'), d=savedPDFData(p); d.payments=getPayments('${id}'); return JSON.stringify([d.total,prepInvoice(d,'${id}').total,d.extraTotal]); })()`); check(dl==='[433,453,20]','estimate PDF as accepted, invoice with the extra',dl);
D.pdfs.length=0; await E(`generateSavedPDF('${id}','invoice')`); await sleep(50); const inv=L.pdfText(D.pdfs[0].buf); check(L.lineAmount(inv,'Extra Revision')===20&&L.lineAmount(inv,'BALANCE DUE')===236.5&&/453\.00/.test(inv),'printed on the invoice',inv.slice(0,1500));

startScenario('M4','The final invoice');
put({status:'prod'}); await pull(); check(names()==='\u{F2709} Final invoice','in production: the final invoice email',names()); let m=read(mails()[0]);
check(m.subject.startsWith('Your project is finished (EST-')&&/^Hi Rachel,/.test(m.body)&&/balance is \$236\.50\. That includes 1 extra revision \(\$20\.00\)\./.test(m.body)&&/due before installation or pickup/.test(m.body)&&m.body.includes('proof.html?token='+tok)&&!/[{}]/.test(m.body),'filled in',m.body); check(!late(),'not late');
mails()[0].click(); await sleep(100); check(Math.abs(E(`payMailState(getJobMeta('${id}')).invoiceAt`)-Date.now())<5000&&(await q('select pay_mails from job_meta'))[0].pay_mails.length===1,'the date is saved'); check(meta().status==='prod','the job does not move'); check(names()==='\u{F2709} Payment reminder,\u{F2709} Final invoice'&&mails()[0].className.includes('btn-ghost'),'then the reminder is there, not pushed',names());
const client=async()=>{ const x=new JSDOM(fs.readFileSync(L.ROOT+'proof.html','utf8'),{url:'https://x.netlify.app/proof.html?token='+tok,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),beforeParse(w){ w.fetch=S.route; }}); await sleep(120); return x.window.document.getElementById('mainCard').textContent; };
await q('update proof_shares set response=null'); check(/Pay Remaining Balance — \$236\.50/.test(await client()),'the link opens and can be paid on a job in production they never approved online'); await q("update job_meta set status='cancelled'"); check(/This job was cancelled/.test(await client()),'also a cancelled one'); await q("update job_meta set status='prod'"); await pull();
const setAt=async n=>{ const pmails=(await q('select pay_mails from job_meta'))[0].pay_mails; const last=pmails.reduce((a,b)=>a.at>b.at?a:b).at, by=Date.now()-n*DAY-last; await q('update job_meta set pay_mails=$1',[JSON.stringify(pmails.map(x=>({id:x.id==='invoice'?x.id:'rem_'+(x.at+by),at:x.at+by})))]); await pull(); };
await setAt(2); check(!late(),'2 days: not late'); await setAt(3); check(/\$236\.50 still owed, final invoice sent 3 days ago$/.test(late()?.text),'3 days: late',late()?.text);

startScenario('M5','Reminders');
const btn=t=>[...$('job-page').querySelectorAll('.nt-acts button')].find(b=>t.test(b.textContent)); m=read(mails()[0]); check(mails()[0].className.includes('btn-primary')&&/balance of \$236\.50\. The balance is due before/.test(m.body)&&!/[{}]/.test(m.body),'now it stands out',m.body);
btn(/Send reminder/).click(); await sleep(100); check(!late()&&/1 payment reminder sent/.test(page()),'sent: quiet again',page().slice(0,600)); await setAt(3); check(/1 reminder sent$/.test(late()?.text)&&!btn(/Close the job/),'3 more days: late again',late()?.text);
btn(/Send reminder/).click(); await sleep(80); await setAt(3); btn(/Send reminder/).click(); await sleep(80); check(!late(),'third one sent'); await setAt(3); check(/3 reminders sent: wait, or close the job\?$/.test(late()?.text)&&!!btn(/Close the job/)&&!!btn(/Remind me in 3 days/),'after 3: wait or close',late()?.text);
[...$('job-page').querySelectorAll('button')].find(b=>b.textContent==='Undo last').click(); await sleep(60); check(E(`payMailState(getJobMeta('${id}')).reminders.length`)===2,'one can be undone'); check((await q('select log from clients'))[0].log.filter(e=>/^(Final invoice|Payment reminder) email opened/.test(e.note)).length===2,'in Calls & emails, once a day');

startScenario('M6','The date by hand, net terms, and paid');
const today=E('dayValue(Date.now())'), past=E(`dayValue(Date.now()-5*${DAY})`); E(`setInvoiceDate('${id}','2999-01-01')`); check(D.alerts.some(a=>/today or earlier/.test(a)),'no future date'); put({payMails:[]}); E('refreshReminders()'); check(!E(`payMailState(getJobMeta('${id}')).invoiceAt`)&&!late(),'cleared');
E(`setInvoiceDate('${id}','${past}')`); await sleep(50); check(!!late()&&d.querySelector('.jp-date').value===past,'5 days ago by hand: late'); E(`setInvoiceDate('${id}','${today}')`); check(!late(),'today: not late');
E(`setInvoiceDate('${id}','${past}')`); E('localStorage.setItem(PRICING_KEY,JSON.stringify({...getPricingData(),invoiceTerms:"net15"}))'); E('refreshReminders()'); check(!late()&&/It's due on/.test(E(`buildJobEmail('${id}','invoice','x').body`)),'Net 15: waits for the due date'); E('localStorage.setItem(PRICING_KEY,JSON.stringify({...getPricingData(),invoiceTerms:"receipt"}))');
await sleep(60); c=await co('next'); const st=S.stripe.created.at(-1); check(st.amount===23650&&st.desc==='Remaining balance','Stripe asks for the balance with the extra',st.amount+c.error); await S.stripe.pay(st); await pull(); check(!late()&&E(`getPaymentStatus('${id}',${amt()})`)==='paid'&&(await pub()).balance===0&&/Email link/.test(names()),'paid: nothing left to ask for',names());

startScenario('M7','A new price, stages, and the agent');
await q("update projects set state=jsonb_set(jsonb_set(state,'{form,estimateSummary,total}','500'),'{form,estimateSummary,paySchedule}','[50,40,10]')"); v=await pub(); check(v.needsAcceptance&&v.estimateSummary.total===520,'re-priced: accept the new total'); check((await post({action:'accept-estimate',total:500})).status===409&&(await post({action:'accept-estimate',total:520,terms:v.terms})).status===200&&Number((await q('select estimate_accepted_total t from proof_shares'))[0].t)===500,'they accept what is on screen; the estimate is what is kept'); v=await pub(); check(!!v.estimateAccepted&&!v.estimateChangedSinceAccepted,'accepted');
const P=await import('./_shared/pay.js'), s=P.withCharges({total:500,paySchedule:[50,40,10]},[{id:'a',amount:20}]), n=x=>P.nextPayment(s,{},x)?.amount; check(n(0)===250&&n(250)===200&&n(450)===70&&n(520)===undefined,'in stages: only the last one grows',[n(0),n(250),n(450)]);
const older=await S.route('/api/job-meta',{method:'POST',body:JSON.stringify({projectId:id,status:'prod',payments:[],statusAt:1})}); check((await older.json()).charges.length===1,'an older app version saving the job keeps them');
console.log(`\nGROUP M  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',D.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
