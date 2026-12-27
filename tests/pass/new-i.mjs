// Cancel reasons, "on hold for 8 months", the payment window's % button, starting without a deposit, and
// the AI agent's look at a client's page.
import * as L from './pass-lib.mjs';
const {check,sleep,startScenario,R,near}=L;
const S=await L.bootServer(); const D=await L.bootDashboard(S), D2=await L.bootDashboard(S); const {E,d,$}=D; const U=L.ui(D);
const items=()=>[...d.querySelectorAll('#lineItemsContainer .line-item')];
const notes=async id=>(await S.pg.query('SELECT * FROM job_meta WHERE project_id=$1',[id])).rows[0];
const sync=async X=>{ X.E('recentPushes=[]'); await X.E('pullFromServerOnLoad()'); await sleep(40); };
E("addClient({name:'Katy Bikes',email:'shop@bikes.example',phone:'281-555-0101',city:'Katy'})"); E("addClient({name:'Katy Bakery',email:'hi@bakery.example'})"); await sleep(50);
const cid=E("getClients().find(c=>c.name==='Katy Bikes').id");
async function job(its,o={}){ const n=E('nextProjectNum()'); E(`openPricer(${n},'${cid}')`); await sleep(15); its.forEach((it,i)=>{ if(i)E('addLineItem()'); L.fillItem(D,items()[i],it); }); L.fillJob(D,{setupMins:0,...o}); E('recalc()'); $('pricerSaveBtn').click(); await sleep(90); E('closePricer()'); return E('getProjects()').find(p=>Number(p.projectNum)===Number(n)); }
const sel=v=>{ const s=d.querySelector('#job-page select.status-badge'); U.pick(s,v); };
const pickReason=t=>[...d.querySelectorAll('.cancel-reason')].find(b=>b.textContent===t).click();
const a=await job([{desc:'Shop banner',vinyl:'3M IJ35C Cast Vinyl',lam:'3M 8508 Over-Laminate',w:8,wFt:true,h:3,hFt:true,qty:2,design:{hrs:1}},{desc:'Board',vinyl:'3M IJ35C Cast Vinyl',sub:'Coroplast',w:24,h:18,qty:4}],{desc:'Storefront'});
const b=await job([{desc:'Decals',mode:'flat',price:200}]), c=await job([{desc:'Cards',mode:'flat',price:100}]);

startScenario('I1','Cancelling asks why');
E(`openJobPage('${b.id}')`); $('jp-notes').value='Gate code 12'; E(`jpSaveNotes('${b.id}')`); await sleep(40);
sel('cancelled'); check($('cancelJobModal').classList.contains('open')&&E(`getJobMeta('${b.id}').status`)!=='cancelled','asks first, nothing changed yet');
E('closeCancelJob()'); check(d.querySelector('#job-page select.status-badge').value==='send'&&E(`getJobMeta('${b.id}').status`)==='send','"Keep the job": back to the old status');
sel('cancelled'); D.alerts.length=0; E('confirmCancelJob()'); check(D.alerts.length===1&&$('cancelJobModal').classList.contains('open'),'a reason is needed');
pickReason('Other'); E('confirmCancelJob()'); check(D.alerts.length===2,'"Other" needs words');
$('jp-notes').value='Gate code 12\nBring ladder'; U.fire($('jp-notes'),'input');
pickReason('Price'); $('cancelJobText').value='  $80 <b>cheaper</b>\n elsewhere '; E('confirmCancelJob()'); await sleep(60);
let row=await notes(b.id); check(row.status==='cancelled'&&/^Gate code 12\nBring ladder\n\[Cancelled, \w{3} \d{1,2}, \d{4}\] Reason: Price — \$80 <b>cheaper<\/b> elsewhere$/.test(row.notes),'status and reason saved, notes kept (typed ones too)',row.notes);
check($('jp-notes').value===row.notes&&!$('job-page').querySelector('.jp-notes b'),'shown in the notes, as plain text');
check($('jp-notes-save').style.display==='none','nothing left to save: the reason can\'t be overwritten');
$('jp-notes').value+='\nCall first'; U.fire($('jp-notes'),'input');
sel('send'); await sleep(60); row=await notes(b.id); check(row.status==='send'&&row.notes==='Gate code 12\nBring ladder','reopened: only the reason is taken off',row.notes);
check($('jp-notes').value==='Gate code 12\nBring ladder\nCall first','and off notes still being typed',$('jp-notes').value);
E("switchTab('projects')"); const rs=[...d.querySelectorAll('#projects-list .job-row')].find(r=>r.textContent.includes(b.estNo)).querySelector('select'); U.pick(rs,'cancelled'); pickReason('We passed'); E('confirmCancelJob()'); await sleep(60);
check(/Reason: We passed$/.test((await notes(b.id)).notes),'same from the Projects list'); check(![...d.querySelectorAll('#projects-list .job-row')].some(r=>r.textContent.includes(b.estNo)),'and it leaves the list');

startScenario('I2','On hold for 8 months');
E(`jpToggleTag('${c.id}','hold')`); await sleep(60); let h=Number((await notes(c.id)).hold_at); check(Math.abs(h-Date.now())<5000,'date kept when put on hold');
E(`openJobPage('${c.id}')`); $('jp-notes').value='x'; E(`jpSaveNotes('${c.id}');jpToggleTag('${c.id}','rush')`); await sleep(60); check(Number((await notes(c.id)).hold_at)===h||Math.abs(Number((await notes(c.id)).hold_at)-h)<50,'other changes keep it');
const hold=X=>JSON.parse(X.E('JSON.stringify(notifs.needs)')).filter(n=>n.type==='hold');
const ago=(m,days=0)=>{ const t=new Date(); t.setMonth(t.getMonth()-m); return t.getTime()-days*864e5; };
await S.pg.query('UPDATE job_meta SET hold_at=$2 WHERE project_id=$1',[c.id,ago(8,-3)]); await sync(D); check(hold(D).length===0,'not yet: 3 days short');
await S.pg.query('UPDATE job_meta SET hold_at=$2 WHERE project_id=$1',[c.id,ago(8,3)]); await sync(D); await sync(D2); check(hold(D).length===1&&hold(D2).length===1,'after 8 months: a reminder on both devices',JSON.stringify(hold(D)));
check((await notes(c.id)).status==='send','the app did not cancel it by itself');
E(`openJobPage('${c.id}')`); const go=[...$('job-page').querySelectorAll('.nt-acts button')].find(x=>x.textContent==='Cancel the job'); check(!!go,'with a Cancel button'); go.click(); pickReason('Timing'); E('confirmCancelJob()'); await sleep(60);
check((await notes(c.id)).status==='cancelled'&&hold(D).length===0,'cancelled with a reason, reminder gone');
sel('art'); await sleep(40); check(hold(D).length===1,'back open and still on hold: reminded again'); E(`jpToggleTag('${c.id}','hold')`); await sleep(60); check(Number((await notes(c.id)).hold_at)===0&&hold(D).length===0,'taken off hold: date and reminder gone');
// full records (a restored backup)
const full=async o=>{ await S.route('/api/job-meta',{method:'POST',body:JSON.stringify({projectId:c.id,status:'art',statusAt:Date.now(),...o})}); return Number((await notes(c.id)).hold_at); };
check(await full({tags:['hold'],holdAt:12345})===12345&&await full({tags:['hold']})===12345&&await full({tags:[]})===0&&Math.abs(await full({tags:['hold']})-Date.now())<5000,'a restored backup keeps the date'); await full({tags:[]});

startScenario('I3','The % button when recording a payment'); await sync(D);
const total=E(`getProjectAmount(getProjects().find(p=>p.id==='${a.id}'))`), amt=()=>$('pmtAmount').value, half=E(`cents(${total}*50/100).toFixed(2)`);
E(`openPaymentModal('${a.id}')`); check($('pmtPercent').value==='50','first payment: the deposit % is filled in'); $('pmtPercentBtn').click(); check(amt()===half,'one press gives the deposit',amt()+' vs '+half);
U.type($('pmtPercent'),25); $('pmtPercentBtn').click(); check(amt()===E(`cents(${total}*25/100).toFixed(2)`),'another %',amt());
$('pmtAmount').value=''; $('pmtPercent').value=''; D.alerts.length=0; $('pmtPercentBtn').click(); check(amt()===''&&D.alerts.length===1,'empty: says so instead of $0.00',amt());
U.type($('pmtPercent'),50); $('pmtPercentBtn').click(); E('submitPayment()'); await sleep(60); check(near(E(`getAmountPaid('${a.id}')`),+half),'saved'); E(`openPaymentModal('${a.id}')`); check($('pmtPercent').value==='','later payments: no % guessed'); E('closePaymentModal()');

startScenario('I4','The agent opens a client');
const key=(await (await S.route('/api/agent-key',{method:'POST'})).json()).key;
const ag=async(q,k=key)=>{ const r=await S.route('/api/agent?'+q,{headers:{Authorization:'Bearer '+k}}); return {http:r.status,...(await r.json())}; };
E(`toggleJobExclusion('${c.id}')`); E(`addClientLogEntry('${cid}','call','Likes matte','')`); await sleep(60);
check((await ag('client=shop@bikes.example','bad')).http===401,'no key: refused');
const r=await ag('client='+encodeURIComponent(' Shop@Bikes.example ')), k=r.client; check(r.matchedBy==='email'&&k&&k.name==='Katy Bikes'&&k.jobs.length===3&&k.jobCount===3,'all the jobs, cancelled and excluded ones too',JSON.stringify(r).slice(0,300));
const ja=k.jobs.find(j=>j.estNo===a.estNo), jb=k.jobs.find(j=>j.estNo===b.estNo), jc=k.jobs.find(j=>j.estNo===c.estNo), [i1,i2]=ja.items;
check(i1.width===8&&i1.height===3&&i1.unit==='ft'&&i1.qty===2&&i1.material==='3M IJ35C Cast Vinyl'&&i1.laminate==='3M 8508 Over-Laminate'&&i1.production==='print'&&i1.design.hours===1&&i1.price>0,'size, material, laminate, design',JSON.stringify(i1));
check(i2.width===24&&i2.unit==='in'&&i2.substrate==='Coroplast'&&i2.qty===4,'second item',JSON.stringify(i2)); check(ja.ordered&&near(ja.total,total)&&near(ja.paid,+half),'money matches the Dashboard');
check(jb.status==='cancelled'&&jb.internal.cancelReason==='We passed'&&!jb.ordered,'cancelled, with its reason',JSON.stringify(jb.internal)); check(jc.excluded===true&&jc.items[0].type==='flat','excluded job is marked');
check(near(k.owedNow,total-+half)&&near(k.paidToDate,+half)&&k.hasOrderedBefore&&k.internal.callsAndEmails[0].note==='Likes matte','totals like the client page',k.owedNow);
const many=await ag('client=katy'), one=await ag('client=bakery'), none=await ag('client=zzzz'), wild=await ag('client=%25%25%25');
check(many.client===null&&many.matches.length===2&&!JSON.stringify(many).includes('281-555')&&one.client.name==='Katy Bakery'&&!one.client.hasOrderedBefore&&none.matches.length===0&&wild.matches.length===0,'by name: one opens, several are only listed',JSON.stringify(many));
check((await ag('client=a')).http===400,'too short: refused');
// a job from before totals were saved
await S.pg.query("UPDATE projects SET state=state #- '{form,estimateSummary}' WHERE id=$1",[a.id]); const old=(await ag('client=shop@bikes.example')).client.jobs.find(j=>j.estNo===a.estNo); check(old.total>0&&near(old.total,total,0.02),'older job: total worked out again',old.total+' vs '+total);
check((await ag('estNo='+c.estNo)).jobs.length===0&&(await ag('email=shop@bikes.example')).jobs.length===2,'the other lookups work as before');
startScenario('I5','Start without deposit');
{ const j=await job([{desc:'Sign',mode:'flat',price:400}]), id=j.id, T=E(`getProjectAmount(getProjects().find(p=>p.id==='${id}'))`), box=()=>$('job-page').querySelector('.jp-nodep'), press=()=>box().querySelector('button').click();
await S.pg.query('INSERT INTO proof_shares (token,project_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',['tk-nodep',id]); const token=(await S.pg.query('SELECT token FROM proof_shares WHERE project_id=$1',[id])).rows[0].token;
const pub=async()=>(await S.route('/api/proof-public?token='+token)).json(), look=async()=>(await ag('estNo='+j.estNo)).jobs[0], pay=async t=>{ const r=await S.route('/api/create-checkout-session',{method:'POST',body:JSON.stringify({token,amountType:t})}); return {ok:r.ok,...(await r.json())}; };
E(`jpToggleTag('${id}','rush')`); E(`openJobPage('${id}')`); check(/50% deposit/.test(box().textContent)&&(await pub()).nextPayment.label==='50% deposit'&&!(await look()).depositReceived&&!E(`isJobCommitted('${id}')`),'before: waiting for the deposit');
press(); await sleep(60); let m=await notes(id); check(m.status==='art'&&m.payments.length===0&&JSON.stringify(m.tags)==='["rush","nodeposit"]','moves to Awaiting Artwork, nothing recorded as paid',JSON.stringify(m.tags));
check(box().textContent.includes(E(`fmt(${T})`))&&E(`isJobCommitted('${id}')`),'the full balance is owed',box().textContent); let v=await pub(), l=await look();
check(v.nextPayment===null&&v.depositWaived&&near(v.balance,T),'client page: no deposit asked, full balance'); check(l.depositWaived&&l.depositReceived&&l.paid===0&&near(l.balance,T)&&l.nextPayment===null&&!l.tags.includes('nodeposit'),'agent: started, nothing paid',JSON.stringify(l));
check((await ag('client=shop@bikes.example')).client.jobs.find(x=>x.estNo===j.estNo).ordered,'agent: counts as an order');
check((await S.route('/api/proof-public?token='+token,{method:'POST',body:JSON.stringify({action:'accept-estimate',name:'Pat Lee',total:T})})).ok&&!(await pay('deposit')).ok&&(await pay('full')).ok&&near(S.stripe.created.at(-1).amount/100,T),'by card: only the full amount');
E(`openPaymentModal('${id}')`); check($('pmtPercent').value==='','payment window: no deposit % suggested'); E('closePaymentModal()'); check(!/deposit/.test(E(`buildClientLinkEmail('${id}','x').body`)),'link email does not ask for it');
await sync(D2); check(D2.E(`depositWaived('${id}')`),'other device agrees');
const late=()=>JSON.parse(E('JSON.stringify(notifs.needs)')).filter(n=>n.projectId===id&&n.type==='overdue'); check(late().length===0,'not late yet');
await S.pg.query("UPDATE job_meta SET status='done',status_at=$2 WHERE project_id=$1",[id,Date.now()-4*864e5]); await S.pg.query('UPDATE projects SET saved_at=$2 WHERE id=$1',[id,new Date(Date.now()-10*864e5).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})]); await sync(D); check(late().length===1&&late()[0].text.includes(E(`fmt(${T})`)),'done 4 days and unpaid: late, for the full amount',JSON.stringify(late()));
await S.pg.query("UPDATE job_meta SET status='art' WHERE project_id=$1",[id]); await sync(D); E(`openJobPage('${id}')`); press(); await sleep(60); m=await notes(id); check(m.status==='send'&&JSON.stringify(m.tags)==='["rush"]'&&(await pub()).nextPayment.label==='50% deposit'&&!(await look()).depositWaived,'Undo: waiting for the deposit again',m.status+JSON.stringify(m.tags));
press(); await sleep(30); E(`applyStatusChange('${id}','prod')`); press(); await sleep(60); check((await notes(id)).status==='prod','Undo later: the job stays where it is');
press(); E(`addPayment('${id}',50,'Cash')`); E(`openJobPage('${id}')`); await sleep(40); check(near((await pub()).nextPayment.amount,T-50),'part paid: the rest is next'); press(); await sleep(40); check(!box(),'money in: button gone'); }
console.log(`\nGROUP I  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',JSON.stringify(D.errs),JSON.stringify(D2.errs),JSON.stringify(S.serverLog)); process.exit(R.fails.length?1:0);
