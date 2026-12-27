// Refunds that aren't owed again, costs after a refund, the calendar on cancelled jobs, "Who owes me" and the payment list.
import * as L from './pass-lib.mjs'; const {check,near,sleep,startScenario,R}=L;
const S=await L.bootServer(), D=await L.bootDashboard(S), {E,d,w,$}=D, U=L.ui(D);
E("addClient({name:'A Co, \"Best\"',phone:'281 555 0100',leadSource:'google'})"); await sleep(40); E("addClient({name:'=Sum & Co'})"); await sleep(40);
const cid=E("getClients().find(c=>c.phone).id"), cid2=E("getClients().find(c=>!c.phone).id"), now=new Date(), DAY=864e5; let n=200;
const dt=(off,day)=>new Date(now.getFullYear(),now.getMonth()+off,day).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
const job=async(price,cost,status,pays,o={})=>{ E(`openPricer(${++n},'${o.cid||cid}')`); await sleep(15); L.fillItem(D,d.querySelector('#lineItemsContainer .line-item'),{desc:'Sign '+n,mode:'flat',price,cost}); L.fillJob(D,{setupMins:0,fee:false,taxExempt:o.exempt}); E('recalc()'); $('pricerSaveBtn').click(); await sleep(100); E('closePricer()');
  const id=E(`getProjects().find(p=>p.estNo.endsWith('${n}')).id`); for(const [a,when,off] of pays)E(`addPayment('${id}',${a},'${a<0?'Refund — ':''}Cash','${when}',${off||0})`); put(id,{status,...o.meta}); await sleep(30); return {id,est:'EST-'+n}; };
const put=(id,o)=>{ w.__o=o; E(`setJobMeta('${id}',{...getJobMeta('${id}'),...__o})`); }, meta=id=>E(`getJobMeta('${id}')`), owed=id=>E(`getAmountOwed(getProjects().find(p=>p.id==='${id}'))`);
const money=t=>Number(String(t).replace(/[$,]/g,'')), shown=id=>$(id).style.display!=='none', row=async id=>(await S.pg.query('SELECT * FROM job_meta WHERE project_id=$1',[id])).rows[0];
const rep=(p,o=0)=>E(`computeReportsData('${p}',${o})`);
const refundByHand=(id,amount)=>{ E(`openPaymentModal('${id}')`); U.pick($('pmtType'),'refund'); U.type($('pmtAmount'),amount); };

startScenario('S1','A refund on a paid job is not owed again');
const a=await job(400,100,'done',[[433,dt(0,1)]]); check(near(owed(a.id),0),'paid');
refundByHand(a.id,50); check(shown('pmtNotOwedBox')&&$('pmtNotOwed').checked,'the box shows, ticked'); E('submitPayment()'); await sleep(60);
check(near(owed(a.id),0)&&near(E(`getAmountPaid('${a.id}')`),383)&&(await row(a.id)).payments[1].notOwed===50,'nothing owed, $383 kept, saved on the server');
check(E(`getPaymentStatus('${a.id}',433)`)==='paid'&&E(`payEmailsFor('${a.id}').length`)===0&&near(rep('all').outstandingBalance,0),'Paid, no payment emails, nothing owed in Reports');
let r=E(`getJobResult(getProjects()[0],getJobFinancials(getProjects()[0]))`); check(near(r.kept,383/1.0825)&&near(r.profit,383/1.0825-100),'profit goes down by the refund before tax',JSON.stringify(r));
let x=rep('all'); check(near(x.netProfit,r.profit)&&near(x.expenses.total,100),'Reports says the same: the costs stay',JSON.stringify(x.expenses));
E(`openJobPage('${a.id}')`); await sleep(40); check(/not owed again/.test($('job-page').textContent)&&/Price after refund/.test($('job-page').textContent),'job page says so');
refundByHand(a.id,20); $('pmtNotOwed').click(); U.type($('pmtAmount'),30); check(!$('pmtNotOwed').checked,'unticked stays unticked'); E('submitPayment()'); await sleep(40); check(near(owed(a.id),30),'unticked: they owe it, as before');
E(`addPayment('${a.id}',30,'Zelle','${dt(0,2)}')`); check(near(owed(a.id),0)&&near(rep('all').expenses.total,100),'paid another way: settled, costs counted once');

startScenario('S2','When the box starts unticked, or is not there');
const b=await job(400,100,'art',[[216.5,dt(0,1)]]); refundByHand(b.id,50); check(shown('pmtNotOwedBox')&&!$('pmtNotOwed').checked,'only the deposit paid: unticked'); E('closePaymentModal()');
const c=await job(400,100,'approved',[[433,dt(0,1)]]); refundByHand(c.id,433); check(!$('pmtNotOwed').checked,'all of it back before the job is done: unticked'); U.type($('pmtAmount'),40); check($('pmtNotOwed').checked,'only part of it: ticked'); E('closePaymentModal()');
put(c.id,{status:'done'}); refundByHand(c.id,433); check($('pmtNotOwed').checked,'all of it back on a done job: ticked'); E('submitPayment()'); await sleep(40); check(near(owed(c.id),0)&&E(`salesStatusLabel(getProjects().find(p=>p.id==='${c.id}'),433)`)==='Refunded','a done job refunded in full owes nothing');
const e=await job(400,100,'done',[[500,dt(0,1)]]); refundByHand(e.id,67); check(!shown('pmtNotOwedBox'),'giving back an overpayment: no question'); U.type($('pmtAmount'),100); check(shown('pmtNotOwedBox'),'more than that: asks'); E('submitPayment()'); await sleep(40); check(near(E(`getNotOwed('${e.id}')`),33)&&near(owed(e.id),0),'only the part of the price comes off it');
put(e.id,{status:'cancelled'}); refundByHand(e.id,20); check(!shown('pmtNotOwedBox'),'cancelled: no question'); E("document.getElementById('pmtType').value='payment';drawPaymentNotOwed()"); check(!shown('pmtNotOwedBox'),'a payment: no question'); E('closePaymentModal()');

startScenario('S3','Card refund: the server and the client page');
const f=await job(400,0,'prod',[]), tok='tk-s3';
const post=(p,o)=>S.route(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o)}).then(async q=>({status:q.status,...await q.json()}));
await S.pg.query('INSERT INTO proof_shares (token,project_id) VALUES ($1,$2)',[tok,f.id]); await post('/api/proof-public?token='+tok,{action:'accept-estimate',name:'Pat Lee',total:433});
const page=()=>S.route('/api/proof-public?token='+tok,{method:'GET'}).then(q=>q.json());
await post('/api/create-checkout-session',{token:tok,amountType:'full'}); await S.stripe.pay(S.stripe.created.at(-1));
const pm=(await row(f.id)).payments.find(q=>q.stripeSessionId); check(near(pm.amount,433),'paid by card');
let o=await post('/api/refund-payment',{projectId:f.id,paymentId:pm.id,amount:50,notOwed:9999,requestId:'refund-s3-1'}); check(o.payment.notOwed===50,'never more than the refund itself',JSON.stringify(o));
let g=await page(); check(near(g.balance,0)&&near(g.paid,383)&&g.refundOff===50&&g.nextPayment===null,'client page: paid 383, nothing to pay',JSON.stringify([g.balance,g.paid,g.refundOff,g.nextPayment])); check((await post('/api/create-checkout-session',{token:tok,amountType:'next'})).status===400,'and a checkout is refused');
o=await post('/api/refund-payment',{projectId:f.id,paymentId:pm.id,amount:20,requestId:'refund-s3-2'}); g=await page(); check(!('notOwed' in o.payment)&&near(g.balance,20)&&near(g.nextPayment.amount,20),'without the tick: asked to pay it again');

startScenario('S4','Costs when the refund is in a later month');
const base=[rep('month',1),rep('month',0),rep('all')].map(q=>q.expenses.total), diff=()=>[rep('month',1),rep('month',0),rep('all')].map((q,i)=>q.expenses.total-base[i]);
const h=await job(200,90,'done',[[216.5,dt(-1,10)],[-216.5,dt(0,3),216.5]]); let z=diff(); check(near(z[0],90)&&near(z[1],0)&&near(z[2],90),'job made: its costs stay in the month they were counted',JSON.stringify(z));
put(h.id,{status:'cancelled'}); z=diff(); check(near(z[0],90)&&near(z[1],-90)&&near(z[2],0),'cancelled: they come back in the month of the refund, and the months add up',JSON.stringify(z));
E("switchTab('reports');setReportsPeriod('month',null)"); check(!/height="-/.test(d.getElementById('tab-reports').innerHTML),'the chart has no broken bars');

startScenario('S5','Invoice, receipt and printed list');
E(`openJobPage('${a.id}')`); const inv=E(`(()=>{const p=getProjects().find(p=>p.id==='${a.id}'),d=savedPDFData(p);d.payments=getPayments(p.id);return prepInvoice(d,p.id)})()`); check(inv.dueLine==='Paid in full','invoice: paid in full',inv.dueLine); const rc=E(`gatherReceiptData(getProjects().find(p=>p.id==='${a.id}'))`); check(near(rc.balance,0)&&rc.notOwed===50,'receipt too');
w.__printed=''; E('printSalesList()'); check(/Refunds taken off the price/.test(w.__printed),'printed Sales list explains the difference');

startScenario('S6','The install on Google Calendar');
{ const real=w.fetch, calls=[]; let fail=0; w.fetch=async(u,q={})=>{ u=String(u); if(!/googleapis/.test(u))return real(u,q); calls.push((q.method||'GET')+' '+u.split('/').pop()); const st=q.method==='DELETE'&&fail?fail:200; return {ok:st<400,status:st,json:async()=>({id:'ev-new'})}; };
  const on=()=>E("driveAccessToken='t';driveExpiresAt=Date.now()+3e6"), soon=E(`dayValue(Date.now()+${10*DAY})`), cancel=async id=>{ E(`openCancelJob('${id}')`); E("cancelReason='Price';confirmCancelJob()"); await sleep(80); }; on();
  const k=await job(300,0,'approved',[],{meta:{installDate:soon,calendarEventId:'ev1'}}); await cancel(k.id); check(calls.join()==='DELETE ev1'&&meta(k.id).calendarEventId===''&&meta(k.id).installDate===soon&&(await row(k.id)).calendar_event_id==='','cancelled: taken off, the date stays on the job',calls.join());
  calls.length=0; E(`applyStatusChange('${k.id}','approved')`); await sleep(80); check(calls.length===1&&/^POST/.test(calls[0])&&meta(k.id).calendarEventId==='ev-new','reopened: back on the calendar',calls.join());
  await cancel(k.id); put(k.id,{installDate:'2020-01-01'}); calls.length=0; E(`applyStatusChange('${k.id}','approved')`); await sleep(60); check(!calls.length,'reopened after that day: nothing');
  put(k.id,{installDate:soon,calendarEventId:'ev2'}); fail=500; await cancel(k.id); check(meta(k.id).calendarEventId==='ev2'&&/still on your Google Calendar/.test(d.body.textContent),'Google did not answer: says so and keeps the link to it'); fail=0;
  calls.length=0; E(`deleteProjectNow('${k.id}')`); await sleep(80); check(calls.join()==='DELETE ev2'&&!E(`getMeta()['${k.id}']`),'deleted job: taken off, nothing left behind',calls.join());
  const q=await job(100,0,'send',[]); calls.length=0; await cancel(q.id); E(`deleteProjectNow('${q.id}')`); await sleep(40); check(!calls.length,'no install: Google is not called'); w.fetch=real; }

startScenario('S7','Who owes me');
await sleep(80); const t0=Date.now(), at=k=>t0-k*DAY, before=E('owedJobs()').length;
const p1=await job(100,0,'prod',[],{meta:{payMails:[{id:'invoice',at:at(20)}]}}), p2=await job(200,0,'done',[[100,dt(0,1)]]), p3=await job(300,0,'art',[[162.38,dt(0,1)]]), p4=await job(400,0,'send',[]), p5=await job(500,0,'done',[],{meta:{excluded:true}});
put(p2.id,{statusAt:at(5)}); E("switchTab('sales')"); $('salesOwedPill').click(); const rows=()=>[...d.querySelectorAll('#sales-list .sales-row')].map(q=>q.textContent), list=E('owedJobs()'), ids=list.map(q=>q.p.id);
check(rows().length===list.length&&list.length===before+3&&!ids.includes(p4.id)&&!ids.includes(p5.id),'only jobs that owe: no open estimate, no excluded job',list.length);
check(ids.indexOf(p1.id)<ids.indexOf(p2.id)&&ids.indexOf(p2.id)<ids.indexOf(p3.id),'to collect now first, oldest first');
check(/Invoice sent .*20 days ago/.test(rows()[ids.indexOf(p1.id)])&&/Done .*5 days ago/.test(rows()[ids.indexOf(p2.id)])&&/Not due yet/.test(rows()[ids.indexOf(p3.id)])&&/281 555 0100/.test(rows()[0]),'each says since when, with the phone',rows()[ids.indexOf(p2.id)].slice(0,140));
const total=$('sales-owed-total').textContent; check(near(money(total.match(/^\$[\d,.]+/)[0]),rep('all').outstandingBalance),'the total is the one in Reports',total); check(total.includes(E('fmt')(list.filter(q=>q.due).reduce((s,q)=>s+q.owed,0))+' of it is to collect now'),'and what to collect now',total);
w.__printed=''; E('printSalesList()'); check(/Who owes me/.test(w.__printed)&&!w.__printed.includes(p4.est),'Print prints this view');
$('salesAllPill').click(); check(!shown('sales-owed-total')&&rows().length===E('getProjects().length'),'All jobs: as before');

startScenario('S8','Payment list to download');
const s1=await job(300,0,'done',[[300,dt(0,1)]],{exempt:true,cid:cid2}); let blob=null,name=''; w.eval("downloadBlob=(b,n)=>{ window.__blob=b; window.__name=n; }"); w.eval("Blob=function(p){ this.t=p.join(''); }");
E("switchTab('reports');setReportsPeriod('month',null)"); E('downloadPaymentList()'); const csv=w.__blob.t; name=w.__name;
const parse=l=>[...l.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map(q=>q[1].replace(/^"|"$/g,'').replace(/""/g,'"')).slice(0,11), lines=csv.replace(/^\ufeff/,'').split('\r\n').map(parse), end=lines.findIndex(l=>l[0]==='TOTAL'), body=lines.slice(1,end), T=lines[end].map(Number), M=rep('month');
check(body.length===E("paymentListRows(getPeriodRange('month',0)).length")&&body.every(l=>l.length===11&&/^\d\d\/\d\d\/\d{4}$/.test(l[0])),'one line per payment',JSON.stringify(body[0]));
check(near(T[9],M.revenueCollected)&&near(T[7],M.taxCollected)&&near(T[10],M.taxableCollected)&&near(T[6]+T[7]+T[8],T[9]),'its totals are the ones in Reports',JSON.stringify([T.slice(6),M.revenueCollected,M.taxCollected,M.taxableCollected]));
check([6,7,8,9,10].every(i=>near(body.reduce((s,l)=>s+Number(l[i]),0),T[i],0.001)),'and the columns add up to the cent'); check(body.every(l=>near(Number(l[6])+Number(l[7])+Number(l[8]),Number(l[9]),0.001)),'so does each line');
check(body.some(l=>l[1]==='A Co, "Best"')&&body.some(l=>l[1]==="'=Sum & Co"&&l[7]==='0.00'&&l[10]==='0.00'),'odd names are safe; tax-exempt shows 0'); check(body.some(l=>l[4]==='Refund'&&l[5]==='Cash'&&Number(l[9])<0),'refunds are negative');
check(/^inkable-payments-\d{4}-\d\d-01-to-\d{4}-\d\d-\d\d\.csv$/.test(name),'file name says the dates',name); check(!csv.includes(E(`getProjects().find(p=>p.id==='${p5.id}').estNo`)),'excluded job left out');
w.__blob=null; E("navigateReportsPeriod(1);navigateReportsPeriod(1);navigateReportsPeriod(1)"); E('downloadPaymentList()'); check(!w.__blob,'empty period: says so, no file');
console.log(`\nGROUP S  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',D.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
