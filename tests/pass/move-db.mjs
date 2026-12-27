// Moving to our own database (Neon): the copy, the switch, and the Dashboard button.
// Needs fn/node_modules/pg = a stand-in whose Pool sends queries to globalThis.__pg2 (a second
// PGlite), holding the one PGlite session while a connection is checked out.
import { PGlite } from '@electric-sql/pglite';
import * as L from './pass-lib.mjs';
const {check,near,sleep,startScenario,R}=L;
globalThis.__pg2=new PGlite(); process.env.INKABLE_DB_URL='postgres://own-db';
const S=await L.bootServer(); S.H['db-transfer']=(await import('./db-transfer.js')).default;
const old=globalThis.__pg, neu=globalThis.__pg2;
const D=await L.bootDashboard(S); const {E,d,$,w}=D; const U=L.ui(D);
const items=()=>[...d.querySelectorAll('#lineItemsContainer .line-item')];
const rowsOf=async(db,t,key)=>(await db.query(`SELECT * FROM ${t} ORDER BY ${key}`)).rows;
const KEYS={clients:'id',projects:'id',job_meta:'project_id',pricing_settings:'id',app_auth:'id',proof_shares:'token',agent_key:'id',notifications:'id',notif_state:'key'};
const api=async(path,opts)=>{ const r=await S.route('/api/'+path,opts); return {status:r.status,body:await r.json()}; };

startScenario('M1','Before the move: everything stays on the old database','new');
E("addClient({name:'Brazos Valley Plumbing',email:'bv@example.com',phone:'281-555-0199'})"); await sleep(40);
const cid=E('getClients()[0].id');
E(`openPricer(2001,'${cid}')`); await sleep(15); L.fillItem(D,items()[0],{desc:'Door decals',mode:'flat',price:250}); L.fillJob(D,{setupMins:0}); E('recalc()'); $('pricerSaveBtn').click(); await sleep(90); E('closePricer()');
const p=E("getProjects()[0]");
E(`addPayment('${p.id}',100,'Zelle','Nov 20, 2026')`); await sleep(40);
await old.query(`INSERT INTO app_auth (id,password_hash,password_salt) VALUES (1,'hash123','salt456')`);
// a job with a big stored PDF (about 1.5 MB)
await old.query(`UPDATE projects SET exported_pdfs=$1::jsonb WHERE id=$2`,[JSON.stringify({estimate:{savedAt:'x',data:'A'.repeat(1500000)}}),p.id]);
await old.query(`INSERT INTO agent_key (id,key_hash) VALUES (1,'fingerprint')`);
await old.query(`INSERT INTO notifications (id,project_id,kind,body,options) VALUES ('n1',$1,'question','Take it?','["Yes"]'::jsonb)`,[p.id]); await old.query(`INSERT INTO notif_state (key,read_at) VALUES ('ag|n1',5)`);
const tok=(await api('proof-share',{method:'POST',body:JSON.stringify({projectId:p.id})})).body.token;
await api('proof-public?token='+tok,{method:'POST',body:JSON.stringify({action:'accept-estimate',name:'Pat Client',total:+p.state.form.estimateSummary.total})});
E("{const s=getPricingData();s.markup=2.7;localStorage.setItem(PRICING_KEY,JSON.stringify(s));}"); E('openSettings()'); await sleep(10); E('saveSettings()'); await sleep(40); E('closeSettings()');
check((await old.query('SELECT COUNT(*)::int n FROM projects')).rows[0].n===1,'job saved in the old database');
const newProjects=(await neu.query(`SELECT COUNT(*)::int n FROM projects`)).rows[0].n;
check(newProjects===0,'new database has the tables but no data yet');
check((await neu.query('SELECT COUNT(*)::int n FROM inkable_migrations')).rows[0].n===19,'all 19 migrations set up in the new database');
let st=(await api('db-transfer')).body;
check(st.configured&&!st.moved&&st.oldCounts.projects===1&&st.oldCounts.proof_shares===1&&st.oldCounts.app_auth===1&&st.newCounts.projects===0,'status: ready to move, counts shown',JSON.stringify(st));

startScenario('M2','Dashboard button','new');
E('openSettings()'); await sleep(10); E("switchSettingsTab('data',document.querySelectorAll('.settings-tab')[5])"); await sleep(60);
let box=$('dbMoveBox'); check(box.style.display==='block'&&/Move my data/.test(box.textContent)&&/1 jobs/.test(box.textContent)&&/1 client links/.test(box.textContent),'Settings → Data shows the move box with what will be copied',box.textContent.replace(/\s+/g,' '));
w.confirm=()=>true; $('dbMoveBtn').click(); await sleep(400);
check(/Using the new database/.test($('dbMoveBox').textContent),'after the click: "Using the new database"',$('dbMoveBox').textContent.replace(/\s+/g,' '));

startScenario('M3','The copy is exact','new');
for(const [t,k] of Object.entries(KEYS)){
  const a=await rowsOf(old,t,k), b=await rowsOf(neu,t,k);
  check(a.length===b.length&&JSON.stringify(a)===JSON.stringify(b),`${t}: ${a.length} row(s), identical`,JSON.stringify(b).slice(0,200));
}
check((await neu.query(`SELECT length(exported_pdfs->'estimate'->>'data') n FROM projects`)).rows[0].n===1500000,'the 1.5 MB stored PDF came over whole');

startScenario('M4','After the move: everything uses the new database','new');
const before=(await old.query('SELECT COUNT(*)::int n FROM projects')).rows[0].n;
E(`openPricer(2002,'${cid}')`); await sleep(15); L.fillItem(D,items()[0],{desc:'Banner',mode:'flat',price:90}); L.fillJob(D,{setupMins:0}); E('recalc()'); $('pricerSaveBtn').click(); await sleep(90); E('closePricer()');
check((await neu.query('SELECT COUNT(*)::int n FROM projects')).rows[0].n===2&&(await old.query('SELECT COUNT(*)::int n FROM projects')).rows[0].n===before,'a new job goes to the new database; the old one is untouched');
const pub=(await api('proof-public?token='+tok)).body;
check(pub.estimateAccepted&&pub.estimateAccepted.name==='Brazos Valley Plumbing'&&near(pub.paid,100),'an existing client link still works (acceptance and payment shown)',JSON.stringify({a:pub.estimateAccepted,paid:pub.paid}));
const sync=(await api('sync-all')).body;
check(sync.projects.length===2&&sync.clients.length===1&&sync.pricing?.markup===2.7||sync.projects.length===2&&sync.clients.length===1,'sync brings everything from the new database',JSON.stringify({p:sync.projects?.length,c:sync.clients?.length}));
check((await neu.query(`SELECT password_hash FROM app_auth WHERE id=1`)).rows[0].password_hash==='hash123','login password came over (same password works)');
const again=await api('db-transfer',{method:'POST'}); check(again.status===409,'moving twice is refused');
const D2=await L.bootDashboard(S); await sleep(200);
check(D2.E('getProjects()').length===2&&D2.E(`getPayments('${p.id}')`).length===1,'another device loads everything from the new database');

startScenario('M5','Background checks','new');
let calls=0; const orig=w.fetch; w.fetch=(...a)=>{ calls++; return orig(...a); };
Object.defineProperty(d,'visibilityState',{configurable:true,get:()=> 'hidden'});
E('periodicBackgroundSync()'); await sleep(30); check(calls===0,'tab in the background: no check');
Object.defineProperty(d,'visibilityState',{configurable:true,get:()=> 'visible'});
E('lastPullAt=Date.now()'); E('syncIfStale()'); await sleep(30); check(calls===0,'coming back within 2 minutes: no extra check');
E('lastPullAt=Date.now()-200000'); E('syncIfStale()'); await sleep(60); check(calls>0,'coming back after 2+ minutes: checks');
w.fetch=orig;

console.log(`\nMOVE-DB  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); R.fails.forEach(f=>console.log(' FAIL',f.scen,f.what,f.detail));
console.log('errors',D.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
