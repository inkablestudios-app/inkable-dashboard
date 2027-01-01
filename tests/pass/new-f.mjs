// Job page does everything (the old job window is gone).
import * as L from './pass-lib.mjs';
const {check,sleep,startScenario,R}=L;
const S=await L.bootServer(); const D=await L.bootDashboard(S); const {E,d,$,w}=D; const U=L.ui(D);
const items=()=>[...d.querySelectorAll('#lineItemsContainer .line-item')];
const q=async(sql,p=[])=>(await S.pg.query(sql,p)).rows;
E("addClient({name:'Gulf Coast Dental',email:'office@gcd.example',phone:'281-555-0123'})"); await sleep(40);
const cid=E('getClients()[0].id');
E(`openPricer(3001,'${cid}')`); await sleep(15); L.fillItem(D,items()[0],{desc:'Lobby sign',mode:'flat',price:400}); L.fillJob(D,{setupMins:0}); E('recalc()'); $('pricerSaveBtn').click(); await sleep(90); E('closePricer()');
const p=E('getProjects()[0]'); const id=p.id;
const page=()=>$('job-page'); const txt=()=>page().textContent.replace(/\s+/g,' ');

startScenario('F1','Job page: send to client','new');
E(`openJobPage('${id}')`); await sleep(80);
check(!/Status, proof/.test(txt())&&!page().querySelector('[onclick*="openJobModal"]'),'no "Status, proof & notes" button, nothing opens the old window');
check(/Send to client/.test(txt())&&page().querySelector(`#clientLinkSection-${id} button`)?.textContent.includes('Get Client Link'),'"Send to client" box with Get Client Link at the top');
page().querySelector(`#clientLinkSection-${id} button`).click(); await sleep(120);
const a=page().querySelector(`#clientLinkSection-${id} a[href^="mailto:"]`);
check(a&&/office%40gcd\.example/.test(a.getAttribute('href'))&&/proof\.html%3Ftoken%3D/.test(a.getAttribute('href')),'link made; Email link goes to the client with the link in it',a?.getAttribute('href')?.slice(0,120));
check(!!page().querySelector(`#clientLinkSection-${id} input[readonly]`)&&/Copy/.test(page().querySelector(`#clientLinkSection-${id}`).textContent),'link shown with a Copy button');
check((await q('select count(*)::int n from proof_shares where project_id=$1',[id]))[0].n===1,'link saved on the server');
E('renderJobPage()'); await sleep(10); check(page().querySelector(`#clientLinkSection-${id} a[href^="mailto:"]`),'redrawing the page keeps the link (no "checking…" flash)');

startScenario('F2','Job page: install, tags, notes','new');
U.type($('jp-install-date'),'2026-12-30'); U.type($('jp-install-time'),'09:30'); await sleep(60);
let m=E(`getJobMeta('${id}')`); check(m.installDate==='2026-12-30'&&m.installTime==='09:30','install date and time saved',JSON.stringify(m));
let row=(await q('select install_date,install_time,tags,notes from job_meta where project_id=$1',[id]))[0];
check(row&&row.install_date==='2026-12-30'&&row.install_time==='09:30','…and on the server',JSON.stringify(row));
check(/Dec 30, 2026 at 9:30/.test(txt()),'install shows at the top',txt().slice(0,0));
[...page().querySelectorAll('button')].find(b=>/Rush/.test(b.textContent)).click(); await sleep(60);
check(JSON.stringify(E(`getJobMeta('${id}').tags`))==='["rush"]'&&/RUSH/.test(txt()),'Rush tag on (shown in the header)');
[...page().querySelectorAll('button')].find(b=>/On Hold/.test(b.textContent)).click(); await sleep(40);
[...page().querySelectorAll('button')].find(b=>/Rush/.test(b.textContent)).click(); await sleep(60);
check(JSON.stringify(E(`getJobMeta('${id}').tags`))==='["hold"]','Rush off, On Hold on');
$('jp-notes').value='Gate code 4411 <b>back door</b>'; $('jp-notes').dispatchEvent(new w.Event('input',{bubbles:true}));
check($('jp-notes-save').style.display!=='none','"Save notes" appears when typing');
$('jp-notes-save').click(); await sleep(60);
row=(await q('select tags,notes from job_meta where project_id=$1',[id]))[0];
check(E(`getJobMeta('${id}').notes`)==='Gate code 4411 <b>back door</b>'&&row.notes==='Gate code 4411 <b>back door</b>'&&JSON.stringify(row.tags)==='["hold"]','notes and tags saved (also on the server)',JSON.stringify(row));
check($('jp-notes').value.includes('<b>back door</b>')&&!page().querySelector('.jp-notes b'),'notes shown as text');
[...page().querySelectorAll('button')].find(b=>b.textContent==='Clear').click(); await sleep(60);
check(!E(`getJobMeta('${id}').installDate`),'install date cleared');

startScenario('F3','Job page: calls & emails','new');
U.pick($('jp-log-type'),'call'); U.type($('jp-log-note'),'Asked about <i>brushed</i> aluminum'); [...page().querySelectorAll('button')].find(b=>/＋ Add/.test(b.textContent)&&b.closest('.jp-log-add')).click(); await sleep(60);
const log=E(`getClientLog('${cid}')`); check(log.length===1&&log[0].jobId===id&&log[0].type==='call','entry saved for this job and client');
check(/Asked about <i>brushed<\/i> aluminum/.test(txt())&&!page().querySelector('.cp-box i'),'shown as text on the job page');
D.w.__confirmAnswer=true; page().querySelector('[title="Delete entry"]').click(); await sleep(60);
check(E(`getClientLog('${cid}')`).length===0,'entry deleted');

startScenario('F4','Opened from other places','new');
E("switchTab('sales')"); await sleep(20); E(`openJobModal('${id}')`); await sleep(60);
check(d.getElementById('tab-job-page').classList.contains('active')&&!$('jobModal').classList.contains('open'),'opening a job from Sales shows the job page, not the old window');
check(/← Sales/.test(txt()),'Back button says "← Sales"');
[...page().querySelectorAll('button')].find(b=>/← Sales/.test(b.textContent)).click(); await sleep(30);
check(d.getElementById('tab-sales').classList.contains('active'),'Back returns to Sales');
E(`openClientProfile('${cid}')`); await sleep(20); E(`openJobPage('${id}')`); await sleep(40);
check(/← Client/.test(txt()),'from a client\'s page: "← Client"'); E('closeJobPage()'); await sleep(20);
check(d.getElementById('tab-client-profile').classList.contains('active'),'…and back to the client\'s page');
const ab=D.alerts.length; E(`openJobPage('${id}')`); await sleep(30);
[...page().querySelectorAll('button')].find(b=>/\u{F2B06} Upload$/u.test(b.textContent.trim())).click();
await sleep(20); check(D.alerts.length>ab&&/Google (Drive|sign-in)/.test(D.alerts.at(-1)),'estimate visual upload asks to connect Google Drive first');
check(E("fmtStoredDate('2026-12-19T07:57:02.511Z')")==='Dec 19, 2026'&&E("fmtStoredDate('Dec 19, 2026')")==='Dec 19, 2026','created date shown as "Dec 19, 2026"');
check(/Dashboard v2\.39/.test(d.querySelector('.topbar-version').textContent),'version label v2.39');

console.log(`\nGROUP F  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); R.fails.forEach(f=>console.log(' FAIL',f.scen,f.what,f.detail));
console.log('errors',D.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
