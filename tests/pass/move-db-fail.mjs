import { PGlite } from '@electric-sql/pglite';
import * as L from './pass-lib.mjs';
const {check,sleep,startScenario,R}=L;
globalThis.__pg2=new PGlite(); process.env.INKABLE_DB_URL='postgres://own-db';
const S=await L.bootServer(); S.H['db-transfer']=(await import('./db-transfer.js')).default;
const old=globalThis.__pg, neu=globalThis.__pg2;
const api=async(path,opts)=>{ const r=await S.route('/api/'+path,opts); return {status:r.status,body:await r.json()}; };
await api('clients',{method:'POST',body:JSON.stringify({id:'c1',name:'A'})});
await api('clients',{method:'POST',body:JSON.stringify({id:'c2',name:'B'})});
await api('projects',{method:'POST',body:JSON.stringify({id:'p1',name:'A',estNo:'EST-1',projectNum:'1',clientId:'c1',state:{form:{}}})});

startScenario('F1','A copy that fails halfway is undone','new');
await neu.exec(`ALTER TABLE projects ADD CONSTRAINT boom CHECK (name <> 'A')`); // the job insert will fail
let r=await api('db-transfer',{method:'POST'});
check(r.status===500&&/undone/.test(r.body.error),'move reports the problem and says it was undone',JSON.stringify(r.body));
check((await neu.query('SELECT COUNT(*)::int n FROM clients')).rows[0].n===0,'clients copied before the failure were removed again');
check((await neu.query(`SELECT COUNT(*)::int n FROM inkable_meta WHERE key='moved_at'`)).rows[0].n===0,'not marked as moved');
const pr=(await api('projects')).body; check(Array.isArray(pr)&&pr.length===1,'the app keeps working on the old database');
await neu.exec(`ALTER TABLE projects DROP CONSTRAINT boom`);
r=await api('db-transfer',{method:'POST'}); check(r.status===200&&r.body.moved&&r.body.copied.clients===2&&r.body.copied.projects===1,'trying again after fixing it works',JSON.stringify(r.body));

startScenario('F2','A new database that already has data is refused','new');
const neu2=new PGlite(); globalThis.__pg2=neu2;
// a fresh function start pointed at a non-empty database
const mod=await import('./_shared/db.js?fresh='+Date.now());
await mod.ensureOwnSchema(); await neu2.exec(`INSERT INTO clients (id,name) VALUES ('x','Someone else')`);
const H2=(await import('./db-transfer.js?fresh='+Date.now())).default;
const res=await H2(new Request('https://x/api/db-transfer',{method:'POST'})); const b=await res.json();
check(res.status===409&&/already has data/.test(b.error),'refused, nothing copied',JSON.stringify(b));
check((await neu2.query('SELECT COUNT(*)::int n FROM clients')).rows[0].n===1,'its data is left alone');

console.log(`\nMOVE-DB-FAIL  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); R.fails.forEach(f=>console.log(' FAIL',f.scen,f.what,f.detail));
process.exit();
