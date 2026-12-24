// Refund button (Stripe), deleting test payments, and the override that deletes a job with payments.
import * as L from './pass-lib.mjs';
const {check,sleep,startScenario,R,near}=L;
const S=await L.bootServer(); const D=await L.bootDashboard(S), D2=await L.bootDashboard(S); const {E,d,$}=D; const U=L.ui(D);
const items=()=>[...d.querySelectorAll('#lineItemsContainer .line-item')];
const row=async id=>(await S.pg.query('SELECT * FROM job_meta WHERE project_id=$1',[id])).rows[0];
const sync=async X=>{ X.E('recentPushes=[]'); await X.E('pullFromServerOnLoad()'); await sleep(40); };
const open=id=>$(id).classList.contains('open');
E("addClient({name:'Katy Bikes',email:'shop@bikes.example'})"); await sleep(50);
const cid=E("getClients().find(c=>c.name==='Katy Bikes').id");
let tk=0;
async function job(price){ const n=E('nextProjectNum()'); E(`openPricer(${n},'${cid}')`); await sleep(15); L.fillItem(D,items()[0],{desc:'Sign',mode:'flat',price}); L.fillJob(D,{setupMins:0}); E('recalc()'); $('pricerSaveBtn').click(); await sleep(90); E('closePricer()');
  const p=E('getProjects()').find(p=>Number(p.projectNum)===Number(n)); const token='tk-'+(++tk);
  await S.pg.query('INSERT INTO proof_shares (token,project_id) VALUES ($1,$2)',[token,p.id]); p.token=token; p.total=E(`getProjectAmount(getProjects().find(p=>p.id==='${p.id}'))`);
  await S.route('/api/proof-public?token='+token,{method:'POST',body:JSON.stringify({action:'accept-estimate',name:'Pat Lee',total:p.total})}); return p; }
const checkout=async(p,type,prefix)=>{ S.stripe.opt.prefix=prefix; const r=await S.route('/api/create-checkout-session',{method:'POST',body:JSON.stringify({token:p.token,amountType:type})}); return {ok:r.ok,...(await r.json())}; };
const payCard=async(p,type='deposit',prefix='cs_live_')=>{ const r=await checkout(p,type,prefix); check(r.ok,'checkout opened',r.error); const s=S.stripe.created.at(-1); await S.stripe.pay(s); await sync(D); return E(`getPayments('${p.id}')`).at(-1); };
const refundBtn=()=>$('job-page').querySelector('.refund-btn');
const press=async()=>{ $('refundGo').click(); await sleep(60); };

startScenario('J1','Partial, then the rest');
const a=await job(400), pa=await payCard(a); const dep=pa.amount;
E(`openJobPage('${a.id}')`); refundBtn().click(); check(open('refundModal')&&+$('refundAmount').value===dep,'opens with the full amount',$('refundAmount').value);
U.type($('refundAmount'),dep+1); check($('refundGo').disabled&&/most you can refund/.test($('refundNote').textContent),'not more than was paid');
U.type($('refundAmount'),50); await press();
let m=await row(a.id); check(m.payments.length===2&&m.payments[1].amount===-50&&m.payments[1].refundOf===pa.id&&S.stripe.refunds.length===1&&S.stripe.refunds[0].amount===5000,'$50 sent in Stripe and saved on the job',JSON.stringify(m.payments));
check(!open('refundModal')&&!open('cancelJobModal')&&near(E(`getAmountPaid('${a.id}')`),dep-50),'partial: job goes on'); check(m.expenses.some(e=>e.stripeSessionId===pa.stripeSessionId),'Stripe fee stays');
E("switchTab('sales')"); check(/\$50\.00 refunded/.test(d.getElementById('tab-sales')?.textContent||d.body.textContent),'Sales shows it'); check(near(E("computeReportsData('month',0).revenueCollected"),dep-50),'Reports too');
await sync(D2); check(near(D2.E(`getAmountPaid('${a.id}')`),dep-50),'other device agrees');
E(`openJobPage('${a.id}')`); refundBtn().click(); check(near(+$('refundAmount').value,dep-50),'only what is left'); await press();
check(open('cancelJobModal')&&near(E(`getAmountPaid('${a.id}')`),0),'all refunded: offers to cancel'); E('closeCancelJob()'); check(E(`getJobMeta('${a.id}').status`)!=='cancelled','"Keep the job" keeps it'); check(!refundBtn()&&/Refunded in full/.test($('job-page').textContent),'button gone');

startScenario('J2','A cancelled job can be refunded any time');
const b=await job(300), pb=await payCard(b); E(`openCancelJob('${b.id}')`); E("cancelReason='Price';confirmCancelJob()"); await sleep(60); check((await row(b.id)).status==='cancelled','cancelled, payment kept'); 
E(`openJobPage('${b.id}')`); check(!!refundBtn(),'Refund button still there'); refundBtn().click(); await press(); m=await row(b.id); check(near(m.payments.reduce((s,p)=>s+p.amount,0),0)&&m.status==='cancelled'&&!open('cancelJobModal'),'refunded, stays cancelled');

startScenario('J3','Trouble: never refunded twice');
const c=await job(200), pc=await payCard(c); let n=S.stripe.refunds.length; E(`openRefund('${c.id}','${pc.id}')`);
S.stripe.opt.refund='declined'; await press(); check(open('refundModal')&&/declined/.test($('refundError').textContent)&&S.stripe.refunds.length===n&&(await row(c.id)).payments.length===1,'Stripe says no: nothing changes',$('refundError').textContent);
S.stripe.opt.refund='lost'; await press(); check(/won't be sent twice/.test($('refundError').textContent)&&S.stripe.refunds.length===n+1,'answer lost'); check((await row(c.id)).payments.length===1,'not on the job yet');
await press(); m=await row(c.id); check(S.stripe.refunds.length===n+1&&m.payments.length===2&&near(m.payments[1].amount,-pc.amount),'second press finds it and saves it once',JSON.stringify(m.payments)); E('closeCancelJob()');
const post=(o,h)=>S.route('/api/refund-payment',{method:'POST',headers:h,body:JSON.stringify(o)});
const same={projectId:c.id,paymentId:pc.id,amount:pc.amount,requestId:S.stripe.refunds.at(-1).metadata.request_id}; const [r1,r2]=await Promise.all([post(same),post(same)]); check(r1.ok&&r2.ok&&S.stripe.refunds.length===n+1&&(await row(c.id)).payments.length===2,'same request twice: one refund');
check((await post({...same,requestId:'another-request'})).status===400&&S.stripe.refunds.length===n+1,'a new one is refused: nothing left');
const f=await job(100), pf=await payCard(f); n=S.stripe.refunds.length; const q={projectId:f.id,paymentId:pf.id,amount:10,requestId:'double-click-1'}; await Promise.all([post(q),post(q)]); check(S.stripe.refunds.length===n+1&&(await row(f.id)).payments.length===2,'two at once: one refund');
E(`addPayment('${f.id}',20,'Cash')`); await sleep(40); const cash=E(`getPayments('${f.id}')`).find(x=>x.method==='Cash'); check((await post({projectId:f.id,paymentId:cash.id,amount:5,requestId:'cash-refund-1'})).status===400,'cash: not through Stripe'); check((await post({...q,amount:-5})).status===400&&(await post({...q,amount:'x'})).status===400,'bad amounts refused');

startScenario('J4','Card fee charged on top goes back too');
const g=await job(500); await S.pg.query("UPDATE projects SET state=jsonb_set(jsonb_set(state,'{form,estimateSummary,cardFeeOnCard}','true'),'{form,estimateSummary,cardFeePct}','3') WHERE id=$1",[g.id]); const pg=await payCard(g); check(pg.cardFee>0,'paid with a fee',JSON.stringify(pg));
E(`openRefund('${g.id}','${pg.id}')`); check(near(+$('refundAmount').value,pg.amount+pg.cardFee),'offers everything charged'); U.type($('refundAmount'),20); await press(); E(`openRefund('${g.id}','${pg.id}')`); await press(); E('closeCancelJob()');
m=await row(g.id); check(near(m.payments.reduce((s,p)=>s+p.amount,0),0)&&near(m.payments.reduce((s,p)=>s+(p.cardFee||0),0),0),'price and fee both back to 0',JSON.stringify(m.payments));

startScenario('J5','Deleting one payment');
E(`openPaymentModal('${f.id}')`); D.alerts.length=0; const cb=D.confirms.length; E(`deletePaymentFromModal('${pf.id}')`); check(D.alerts.length===1&&/real card payment/.test(D.alerts[0])&&D.confirms.length===cb,'real card payment: refused, points to Refund');
E(`deletePaymentFromModal('${cash.id}')`); await sleep(40); check(!(await row(f.id)).payments.some(x=>x.id===cash.id),'cash: deleted as before'); E('closePaymentModal()');
const t=await job(150), pt=await payCard(t,'deposit','cs_test_'); check(/^cs_test_/.test(pt.stripeSessionId),'test payment'); E(`openRefund('${t.id}','${pt.id}')`); U.type($('refundAmount'),5); await press();
E(`openPaymentModal('${t.id}')`); E(`deletePaymentFromModal('${pt.id}')`); await sleep(80); m=await row(t.id); check(m.payments.length===0&&m.expenses.filter(e=>e.source==='stripe').length===0,'test payment: gone with its fee and refund',JSON.stringify([m.payments,m.expenses])); E('closePaymentModal()');
check((await checkout(t,'deposit','cs_test_')).ok,'and the client page can take a payment again');

startScenario('J6','Delete a job that has payments');
const pt2=await payCard(t,'deposit','cs_test_'); E(`openJobPage('${t.id}')`); [...$('job-page').querySelectorAll('button')].find(x=>/Delete job/.test(x.textContent)).click();
check(open('wipeJobModal')&&/Only Stripe test payments/.test($('wipeJobWarn').textContent)&&$('wipeJobGo').disabled,'asks first',$('wipeJobWarn').textContent); U.type($('wipeJobText'),'delet'); E('confirmWipeJob()'); check(E(`getProjects().some(p=>p.id==='${t.id}')`),'wrong word: nothing happens');
const rn=S.stripe.refunds.length; U.type($('wipeJobText'),'delete'); check(!$('wipeJobGo').disabled,'ready'); $('wipeJobGo').click(); await sleep(80);
check(!E(`getProjects().some(p=>p.id==='${t.id}')`)&&!(await row(t.id))&&(await S.pg.query('SELECT 1 FROM projects WHERE id=$1',[t.id])).rows.length===0&&(await S.pg.query('SELECT 1 FROM proof_shares WHERE project_id=$1',[t.id])).rows.length===0,'gone everywhere'); check(S.stripe.refunds.length===rn&&!E('jobPageVisible()'),'nothing refunded, job page closed');
await sync(D); await sync(D2); check(!D2.E(`getProjects().some(p=>p.id==='${t.id}')`)&&!E(`getProjects().some(p=>p.id==='${t.id}')`),'does not come back');
E(`deleteProjectConfirm('${f.id}')`); check(/REAL card payment/.test($('wipeJobWarn').textContent)&&$('wipeJobWarn').textContent.includes(E(`fmt(${pf.amount-10})`)),'real card money: says how much is not refunded',$('wipeJobWarn').textContent); E('closeWipeJob()'); check(E(`getProjects().some(p=>p.id==='${f.id}')`),'"Keep the job"');
const e=await job(80); const c0=D.confirms.length; E(`deleteProjectConfirm('${e.id}')`); await sleep(50); check(D.confirms.length===c0+1&&!E(`getProjects().some(p=>p.id==='${e.id}')`),'no payments: the simple question, as before');

startScenario('J7','Only the login can refund');
const key=(await (await S.route('/api/agent-key',{method:'POST'})).json()).key; const real=process.env.REAL_AUTH==='1';
if(real)check((await post(q,{Authorization:'Bearer '+key})).status===401&&(await post(q)).status===401,'agent key and no login: refused');
console.log(`\nGROUP J  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',JSON.stringify(D.errs),JSON.stringify(D2.errs),JSON.stringify(S.serverLog)); process.exit(R.fails.length?1:0);
