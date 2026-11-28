// The live version (main) + the database move: copy, switch, Dashboard box.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';
const ROOT='/home/user/inkable-dashboard/netlify-deploy/';
let checks=0, fails=0; const check=(c,m,d='')=>{ checks++; if(!c){ fails++; console.log('FAIL '+m+' '+String(d).slice(0,300)); } };
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const old=new PGlite(), neu=new PGlite(); globalThis.__pg=old; globalThis.__pg2=neu;
for(const f of ['001_initial_schema/migration.sql','002_auth/migration.sql','003_lead_source_migration.sql','004_expenses_migration.sql','005_exclusion_migration.sql','006_proof_shares_migration.sql','007_calendar_sync_migration.sql'])
  await old.exec(fs.readFileSync(ROOT+'netlify/database/migrations/'+f,'utf8'));
process.env.INKABLE_DB_URL='postgres://own-db';
const H={}; for(const n of ['clients','projects','job-meta','sync-all','proof-share','proof-public','pricing','db-transfer']) H[n]=(await import('./'+n+'.js')).default;
const route=async(url,opts={})=>{ const u=new URL(url,'https://x.netlify.app'); const n=u.pathname.replace(/^\/api\//,''); if(!H[n])return new Response('{}',{status:404});
  return H[n](new Request(u.href,{method:opts.method||'GET',body:opts.body,headers:opts.headers})); };
const api=async(p,o)=>{ const r=await route('/api/'+p,o); return {status:r.status,body:await r.json()}; };
const post=(p,b)=>api(p,{method:'POST',body:JSON.stringify(b)});

// data as the live app has it today
await post('clients',{id:'c1',name:'Brazos Valley Plumbing',phone:'281-555-0199',log:[{id:'l1',text:'called'}]});
await post('projects',{id:'p1',name:'Brazos',estNo:'EST-1001',projectNum:'1001',clientId:'c1',savedAt:'Nov 1, 2026',state:{form:{estimateSummary:{total:250}}},exportedPdfs:{estimate:{savedAt:'x',data:'B'.repeat(800000)}}});
await post('job-meta',{projectId:'p1',status:'prod',payments:[{id:'pay1',amount:100,method:'Zelle',date:'Nov 2, 2026'}],notes:'gate 4411',proofLink:'https://drive.google.com/file/d/abc/view'});
await post('pricing',{markup:2.7});
const tok=(await post('proof-share',{projectId:'p1'})).body.token;
await old.query(`INSERT INTO app_auth (id,password_hash,password_salt) VALUES (1,'h','s')`);
check((await neu.query('SELECT COUNT(*)::int n FROM clients')).rows[0].n===0,'before: new database empty, app on the old one');
check((await neu.query('SELECT COUNT(*)::int n FROM inkable_migrations')).rows[0].n===7,'new database set up with the live version\'s 7 migrations');

// Dashboard (live version) — Settings → Data box
const vc=new VirtualConsole(); const errs=[]; vc.on('jsdomError',e=>{ const m=String(e.message||e); if(!/Not implemented|getContext/.test(m))errs.push(m); });
const dom=new JSDOM(fs.readFileSync(ROOT+'index.html','utf8'),{url:'https://inkable-dashboard.netlify.app/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
  beforeParse(w){ w.fetch=route; w.matchMedia=()=>({matches:false,addListener(){},addEventListener(){}}); w.HTMLCanvasElement.prototype.getContext=()=>null; w.alert=()=>{}; w.confirm=()=>true;
    w.localStorage.setItem('inkable_auth_token',Buffer.from(JSON.stringify({exp:Date.now()+9e9})).toString('base64url')+'.s'); }});
const w=dom.window, d=w.document, E=x=>w.eval(x); await sleep(400);
E('openSettings()'); await sleep(20);
const dataBtn=[...d.querySelectorAll('.settings-tab')].find(b=>/Data/.test(b.textContent)); dataBtn.click(); await sleep(80);
const box=d.getElementById('dbMoveBox');
check(box.style.display==='block'&&/1 jobs/.test(box.textContent)&&/1 client links/.test(box.textContent)&&/1 login/.test(box.textContent),'live Dashboard shows the move box',box.textContent.replace(/\s+/g,' '));
d.getElementById('dbMoveBtn').click(); await sleep(500);
check(/Using the new database/.test(box.textContent),'after the click: using the new database',box.textContent.replace(/\s+/g,' '));
const KEYS={clients:'id',projects:'id',job_meta:'project_id',pricing_settings:'id',app_auth:'id',proof_shares:'token'};
for(const [t,k] of Object.entries(KEYS)){ const a=(await old.query(`SELECT * FROM ${t} ORDER BY ${k}`)).rows, b=(await neu.query(`SELECT * FROM ${t} ORDER BY ${k}`)).rows;
  check(a.length===1&&JSON.stringify(a)===JSON.stringify(b),`${t} copied exactly`,JSON.stringify(b).slice(0,150)); }
await post('projects',{id:'p2',name:'New',estNo:'EST-1002',projectNum:'1002',clientId:'c1',state:{form:{}}});
check((await neu.query('SELECT COUNT(*)::int n FROM projects')).rows[0].n===2&&(await old.query('SELECT COUNT(*)::int n FROM projects')).rows[0].n===1,'after: new jobs go to the new database, old one untouched');
const pub=(await api('proof-public?token='+tok)).body; check(pub&&!pub.error&&/drive/.test(JSON.stringify(pub)),'old client link still opens with its proof',JSON.stringify(pub).slice(0,120));
const sy=(await api('sync-all')).body; check(sy.projects.length===2&&sy.clients.length===1,'sync reads from the new database');
// background checks
let calls=0; const of=w.fetch; w.fetch=(...a)=>{calls++;return of(...a);};
Object.defineProperty(d,'visibilityState',{configurable:true,get:()=>'hidden'}); E('periodicBackgroundSync()'); await sleep(20);
check(calls===0,'tab in the background: no check');
check(/setInterval\(periodicBackgroundSync,30\*60\*1000\)/.test(fs.readFileSync(ROOT+'index.html','utf8')),'checks every 30 minutes');
check(errs.length===0,'no page errors',errs.slice(0,2));
console.log(`\nMOVE-LIVE  CHECKS ${checks}  FAILED ${fails}`); process.exit();
