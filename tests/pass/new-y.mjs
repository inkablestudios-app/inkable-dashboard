// The two Production steps from the whiteboard (Dec 29): the Vended tag, and asking before an unpaid job is marked Done.
import * as L from './pass-lib.mjs';
const {check,sleep,startScenario,R}=L;
const S=await L.bootServer(), D=await L.bootDashboard(S); const {E,d,$,w}=D, U=L.ui(D);
const q=async(sql,p=[])=>(await S.pg.query(sql,p)).rows;
E("addClient({name:'Bayou Prints',email:'b@x.example',prefs:{}})"); await sleep(40); const cid=E('getClients()[0].id');
E(`openPricer(6001,'${cid}')`); await sleep(15); L.fillItem(D,d.querySelector('#lineItemsContainer .line-item'),{desc:'Flyers',mode:'flat',price:400}); L.fillJob(D,{setupMins:0,desc:'Flyers',fee:false}); E('recalc()'); $('pricerSaveBtn').click(); await sleep(90); E('closePricer()');
const id=E('getProjects()[0].id'), meta=()=>E(`getJobMeta('${id}')`), put=m=>E(`setJobMeta('${id}',{...getJobMeta('${id}'),...${JSON.stringify(m)}})`), db=async()=>(await q('select * from job_meta'))[0];
const btn=(root,t)=>[...root.querySelectorAll('button')].find(b=>t.test(b.textContent));
const list=()=>$('projects-list'), row=()=>list().querySelector('select.status-badge');
E('renderProjects()');

startScenario('Y1','The Vended tag');
E(`openJobPage('${id}')`); await sleep(40); btn($('job-page'),/Vended/).click(); await sleep(60);
check((await db()).tags.includes('vended')&&/VENDED/.test(list().textContent)&&!!$('job-page').querySelector('.tag-vended')&&!!$('job-page').querySelector('.active-vended'),'set on the job page: saved, and in the list',JSON.stringify((await db()).tags));
btn($('job-page'),/Vended/).click(); await sleep(60); check(!(await db()).tags.includes('vended')&&!/VENDED/.test(list().textContent),'and taken off');
E(`setDepositWaived('${id}',true)`); await sleep(40); btn($('job-page'),/Vended/).click(); await sleep(60);
check((await db()).tags.slice().sort().join()==='nodeposit,vended','the job stays started without a deposit',JSON.stringify((await db()).tags));
const pub=JSON.stringify(await (await S.route('/api/proof-share',{method:'POST',body:JSON.stringify({projectId:id})}).then(r=>r.json()).then(x=>S.route('/api/proof-public?token='+x.token))).json()); check(!/vended/i.test(pub),'the client page never gets it');

startScenario('Y2','Done with money owed');
put({status:'prod'}); E('renderProjects()'); let n=D.confirms.length; w.__confirmAnswer=false; U.pick(row(),'done'); await sleep(40);
check(D.confirms.length===n+1&&/Bayou Prints still owes \$433\.00 on /.test(D.confirms.at(-1)),'asks',D.confirms.at(-1)); check(meta().status==='prod'&&row().value==='prod','No: still in production, and the list says so',row().value);
const sel=()=>$('job-page').querySelector('select.status-badge'); U.pick(sel(),'done'); await sleep(30); check(D.confirms.length===n+2&&meta().status==='prod'&&sel().value==='prod','the job page asks too');
w.__confirmAnswer=true; U.pick(sel(),'done'); await sleep(40); check(meta().status==='done','Yes: Done');
put({status:'prod'}); w.__realPopups=true; E('renderProjects()'); U.pick(row(),'done'); await sleep(60); const yes=[...d.querySelectorAll('button')].find(b=>b.textContent.trim()==='Mark it Done'); check(!!yes&&meta().status==='prod','the real pop-up: nothing changes until the answer'); yes?.click(); await sleep(60); check(meta().status==='done','then Yes marks it Done'); w.__realPopups=false;
put({status:'prod'}); E(`addPayment('${id}',433,'Cash','Dec 29, 2026')`); E('renderProjects()'); n=D.confirms.length; U.pick(row(),'done'); await sleep(40); check(D.confirms.length===n&&meta().status==='done','paid: no question');

console.log(`\nGROUP Y  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',D.errs,S.serverLog.slice(0,4)); process.exit(R.fails.length||D.errs.length?1:0);
