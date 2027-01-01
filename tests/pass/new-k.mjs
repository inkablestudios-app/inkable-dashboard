// Proof emails, what the client confirms when approving, and when they opened the proof.
import * as L from './pass-lib.mjs'; import fs from 'node:fs'; import { JSDOM, VirtualConsole } from 'jsdom';
const {check,sleep,startScenario,R}=L;
const S=await L.bootServer(), D=await L.bootDashboard(S); const {E,d,$}=D, U=L.ui(D), DAY=864e5;
const q=async(sql,p=[])=>(await S.pg.query(sql,p)).rows;
E("addClient({name:'Gulf Coast Dental',email:'office@gcd.example',prefs:{contact:'Rachel Kim'}})"); await sleep(40); const cid=E('getClients()[0].id');
E(`openPricer(3001,'${cid}')`); await sleep(15); L.fillItem(D,d.querySelector('#lineItemsContainer .line-item'),{desc:'Lobby sign',mode:'flat',price:400}); L.fillJob(D,{setupMins:0,desc:'Lobby sign & door'}); E('recalc()'); $('pricerSaveBtn').click(); await sleep(90); E('closePricer()');
const id=E('getProjects()[0].id'), est=E('getProjects()[0].estNo'), meta=()=>E(`getJobMeta('${id}')`), put=m=>E(`setJobMeta('${id}',{...getJobMeta('${id}'),...${JSON.stringify(m)}})`);
const sec=()=>$('clientLinkSection-'+id), txt=()=>sec().textContent.replace(/\s+/g,' '), mails=()=>[...sec().querySelectorAll('a[href^="mailto:"]')];
const read=a=>{ const u=new URL(a.getAttribute('href')); return {to:decodeURIComponent(u.pathname),subject:u.searchParams.get('subject'),body:u.searchParams.get('body')}; };
const reload=async()=>{ await E(`loadClientLinkStatus('${id}')`); await sleep(20); };
const upload=async n=>{ put({proofLink:`https://drive.google.com/file/d/${n}/view`}); await E(`resetClientResponseAndMarkAwaiting('${id}')`); await sleep(60); E('renderJobPage()'); await reload(); };
E(`openJobPage('${id}')`); await sleep(60); sec().querySelector('button').click(); await sleep(120);
const tok=(await q('select token from proof_shares'))[0].token, row=async()=>(await q('select * from proof_shares'))[0];
const post=(b,ua)=>S.route('/api/proof-public?token='+tok,{method:'POST',body:JSON.stringify(b),headers:ua?{'user-agent':ua}:{}});
const page=async({owner,act,bot}={})=>{ const cp=new JSDOM(fs.readFileSync(L.ROOT+'proof.html','utf8'),{url:'https://x.netlify.app/proof.html?token='+tok,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),beforeParse(w){ w.fetch=S.route; if(owner)w.localStorage.setItem('inkable_auth_token','x.y'); if(bot)Object.defineProperty(w.navigator,'webdriver',{value:true}); }}); await sleep(90); if(act){ cp.window.dispatchEvent(new cp.window.Event('pointerdown')); await sleep(60); } return {w:cp.window,d:cp.window.document,get alerts(){ return [...cp.window.document.querySelectorAll('.msg-box #msgText')].map(x=>x.textContent); }}; };
const ALL={spelling:true,sizes:true,colors:true};

startScenario('K1','Before there is a proof');
check(mails().length===1&&/Email link/.test(mails()[0].textContent)&&/not opened yet, as far as the app can tell/.test(txt()),'only the estimate email',txt());
await page(); check((await row()).view_count===0,'loading the page alone is not an open (link checkers do that)'); await page({owner:true,act:true}); check((await row()).view_count===0,'your own device is not an open'); await page({bot:true,act:true}); check((await row()).view_count===0,'an automatic browser is not an open');
await post({action:'opened',proof:''},'Mozilla/5.0 (compatible; Barracuda Sentinel)'); check((await row()).view_count===0,'a visitor that says it is a scanner is not an open');
await page({act:true}); await reload(); check((await row()).view_count===1&&/Link opened/.test(txt())&&/can't tell who/.test(txt()),'someone using the page is',txt());
check((await post({response:'approved',checks:ALL})).status===400,'nothing to approve yet: refused');

startScenario('K2','The proof email');
await upload('P1'); check(meta().status==='awaiting'&&mails().map(a=>a.textContent).join()==='\u{F2709} Send proof,\u{F2709} Follow up','proof up: send it, or follow up',mails().map(a=>a.textContent).join());
check(/Proof not opened yet/.test(txt())&&/last opened/.test(txt()),'the earlier visit does not count for the proof',txt());
let m=read(mails()[0]); check(m.to==='office@gcd.example'&&m.subject===`Your proof is ready (${est})`&&/^Hi Rachel,/.test(m.body)&&m.body.includes('proof for Lobby sign & door is ready')&&m.body.includes('https://x.netlify.app/proof.html?token='+tok)&&/2 revisions are included/.test(m.body)&&/revision is \$20\./.test(m.body)&&!/[{}]/.test(m.body),'filled in',JSON.stringify(m));
put({status:'proof'}); E('renderJobPage()'); mails()[0].click(); await sleep(80);
check(meta().status==='awaiting'&&E(`getClientLog('${cid}')`).filter(e=>e.jobId===id&&/^Proof email opened/.test(e.note)).length===1,'clicked: waits on the client, logged once'); check(/Follow up/.test(mails()[0].textContent)&&/Last: Proof email/.test(txt()),'then the follow-up comes first',txt());

startScenario('K3','When they opened it');
await page({act:true}); await page({act:true}); await reload(); let r=await row(); check(r.proof_open_count===1&&/Proof opened/.test(txt())&&!/visits/.test(txt()),'two loads in a row: one visit',txt());
await S.pg.query("update proof_shares set proof_last_open_at=now()-interval '2 days',proof_first_open_at=now()-interval '2 days',last_viewed_at=now()-interval '2 days'"); await page({act:true}); await reload(); check(/2 visits, last/.test(txt()),'back two days later: 2 visits',txt());
const old=await page(); await upload('P2'); check(/Proof not opened yet/.test(txt()),'new version: starts over',txt()); old.w.dispatchEvent(new old.w.Event('pointerdown')); await sleep(60); await reload(); check(/Proof not opened yet/.test(txt()),'a tab still showing the old version does not count',txt());

startScenario('K4','Reminder and follow-up');
const age=async n=>{ await S.pg.query('update job_meta set status_at=$1',[Date.now()-n*DAY]); E('recentPushes=[]'); await E('pullFromServerOnLoad()'); await sleep(50); }, due=()=>JSON.parse(E('JSON.stringify(notifs.needs)')).filter(n=>n.type==='proof').length;
await age(4); check(due()===1,'4 days, no answer: reminder'); const card=[...$('job-page').querySelectorAll('.nt-acts button')].find(b=>/Follow up/.test(b.textContent)); check(!!card,'the reminder has a Follow up button'); card?.click(); await sleep(80);
check(due()===0&&/Last: Proof follow-up email/.test(txt()),'followed up: quiet for now',txt()); const key='proofwait|'+id+'|'+meta().statusAt, until=JSON.parse(E('JSON.stringify(getNotifData().states)'))[key]?.snoozeUntil; check(Math.abs(until-Date.now()-3*DAY)<6e4,'comes back in 3 days',until);
await S.pg.query('update notif_state set snooze_until=1'); await age(7); check(due()===1,'still no answer: reminder again');

startScenario('K5','Approving');
let c=await page({act:true}); const g=x=>c.d.getElementById(x), boxes=()=>[...c.d.querySelectorAll('[data-check]')]; g('approveBtn').click(); check(g('confirmApproveBtn').disabled&&boxes().length===3,'three things to confirm, button off'); boxes()[0].click(); boxes()[1].click(); check(g('confirmApproveBtn').disabled,'two ticked: still off'); boxes()[2].click(); check(!g('confirmApproveBtn').disabled,'all ticked: on');
check((await post({response:'approved'})).status===400&&(await post({response:'approved',checks:{...ALL,sizes:false}})).status===400&&!(await row()).response,'the server refuses without all three');
await upload('P3'); g('confirmApproveBtn').click(); await sleep(80); check(!(await row()).response&&/newer version/.test(c.alerts[0]||''),'a newer proof went up meanwhile: not approved, told why',c.alerts[0]);
c=await page({act:true}); g('approveBtn').click(); boxes().forEach(b=>b.click()); g('confirmApproveBtn').click(); await sleep(120); r=await row(); check(r.response==='approved'&&r.approval_checks==='spelling,sizes,colors'&&/You approved this proof/.test(c.d.body.textContent),'approved'); await age(0); await reload(); E('renderJobPage()'); check(/confirmed the spelling, sizes and colors/.test(txt())&&mails().length===1&&/Email link/.test(mails()[0].textContent),'shown on the job',txt());

startScenario('K6','Revisions');
for(let i=1;i<=3;i++){ await upload('R'+i); await S.pg.query("update job_meta set status='awaiting'"); await post({response:'changes',note:'v'+i,proof:`https://drive.google.com/file/d/R${i}/preview`}); await post({response:'changes',note:'again'}); await age(0); await reload(); if(i===2)check(/2 times, 2 included/.test(txt())&&!/before you revise/.test(txt()),'two rounds: both included',txt()); }
check((await row()).changes_count===3&&/3 times, 2 included\. Send the \$20 email before you revise/.test(txt()),'third: warns about the $20',txt()); m=read(mails()[0]); check(mails().length===1&&/another revision for \$20/.test(m.body)&&/first proof and 2 revisions, and/.test(m.body)&&!/[{}]/.test(m.body),'and offers that email',m.body); mails()[0].click(); await sleep(60); check(meta().status==='revision','it does not move the job');

startScenario('K7','Changing the wording');
E('openSettings()'); await sleep(10); const ta=$('xs-mailProof'); check(ta&&/Your proof for \{job\}/.test(ta.value),'in Settings'); U.type(ta,'No link here'); check(/keep \{link\}/.test(E('readExtraSettings(settingsDraft)')),'refused without the link'); U.type(ta,'Hey {name}: {link} </textarea><b>"x"'); U.type($('xs-revisionFee'),'25'); check(E('readExtraSettings(settingsDraft)')==='','accepted'); E('localStorage.setItem(PRICING_KEY,JSON.stringify({...getPricingData(),...settingsDraft}))'); E('renderExtraSettings()'); check($('xs-mailProof').value.endsWith('</textarea><b>"x"'),'odd characters kept as typed'); U.type($('xs-mailFollowup'),'  '); E('readExtraSettings(settingsDraft)'); check(E('settingsDraft.mailFollowup===PROOF_MAILS.followup.text'),'emptied: original wording back'); E('closeSettings()');
await upload('Z1'); m=read(mails()[0]); check(/^Hey Rachel: https/.test(m.body)&&m.body.includes('<b>"x"')&&!sec().querySelector('b'),'the email uses it',m.body);
console.log(`\nGROUP K  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',D.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
