// Refreshing keeps the same place (Dec 29). Real Chromium, the real page, a stand-in server.
// Run: node same-place.cjs [folder for screenshots]
const { chromium }=require('playwright'); const fs=require('fs'), path=require('path');
const PAGE=path.join(__dirname,'../../netlify-deploy/index.html'), OUT=process.argv[2];
let checks=0, bad=0; const check=(ok,what,d='')=>{ checks++; if(!ok)bad++; console.log(ok?'  ok  ':'  FAIL',what,ok?'':JSON.stringify(d)); };
const clients=Array.from({length:3},(_,i)=>({id:'cl_'+i,name:'Client '+i,phone:'',email:'',prefs:{}}));
const projects=Array.from({length:40},(_,i)=>({id:'p'+i,projectNum:String(7000+i),estNo:'EST-'+(7000+i),name:'Job '+i,clientId:'cl_'+i%3,savedAt:'Dec '+(1+i%28)+', 2026',docType:'estimate',
  state:{form:{estNo:'EST-'+(7000+i),clientId:'cl_'+i%3,jobDesc:'Banner '+i,notes:'',terms:'',pricerData:JSON.stringify({lines:[{desc:'Banner '+i,pricingMode:'flat',flatSubMode:'total',totalPrice:'100',qty:'1'}],taxRate:8.25}),estimateSummary:{total:108.25,lineItems:[{desc:'Banner '+i,price:100}]}}}}));
const jobMeta=Object.fromEntries(projects.map((p,i)=>[p.id,{status:i%2?'send':'prod',tags:[],payments:i%2?[]:[{id:'y'+i,amount:20,method:'Cash',date:'Dec 20, 2026'}],installDate:'2027-01-'+String(1+i%28).padStart(2,'0')}]));

async function run(browser,name,ctxOpt){
  console.log(name);
  const ctx=await browser.newContext(ctxOpt), errs=[]; let delay=0, expired=false, down=false;
  const server={clients,projects:JSON.parse(JSON.stringify(projects)),jobMeta};
  await ctx.route('**/*',async r=>{ const u=new URL(r.request().url());
    if(u.host!=='shop.test')return r.abort();
    if(/^\/(themes\.js|fonts\/|logo)/.test(u.pathname))return r.fulfill({path:path.join(path.dirname(PAGE),u.pathname)});
    if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:fs.readFileSync(PAGE,'utf8')});
    const body=JSON.stringify(u.pathname==='/api/sync-all'?server:u.pathname==='/api/auth'?{configured:true,token:tok}:{ok:true});
    if(u.pathname==='/api/sync-all'){ if(down)return r.abort(); if(delay)await new Promise(x=>setTimeout(x,delay)); if(expired)return r.fulfill({status:401,body:'{}'}).catch(()=>{}); }
    return r.fulfill({contentType:'application/json',body}).catch(()=>{}); });
  const tok=Buffer.from(JSON.stringify({exp:Date.now()+9e9})).toString('base64url')+'.s';
  await ctx.addInitScript(t=>{ if(!sessionStorage.getItem('t')){ sessionStorage.setItem('t','1'); localStorage.setItem('inkable_auth_token',t); } },tok);
  const pg=await ctx.newPage(); pg.on('pageerror',e=>errs.push(String(e))); pg.on('console',m=>{ if(/same place/.test(m.text()))errs.push(m.text()); });
  let warned=0; pg.on('dialog',d=>{ warned++; d.accept(); });
  const wait=()=>pg.waitForTimeout(350), reload=async()=>{ await pg.reload({waitUntil:'domcontentloaded'}); await wait(); };
  const E=x=>pg.evaluate(x), tab=()=>E(`document.querySelector('.tab-content.active').id`), nav=()=>E(`document.querySelector('.nav-item.active').textContent.trim().split(/\\s+/)[1]`);
  const shot=n=>OUT&&pg.screenshot({path:path.join(OUT,name+'-'+n+'.png')});
  await pg.goto('http://shop.test/'); await wait();
  check(await tab()==='tab-projects','a new visit starts at Projects');
  for(const t of ['sales','installs','clients','reports','projects']){ await E(`switchTab('${t}')`); await reload(); check(await tab()==='tab-'+t&&(await nav()).toLowerCase()===t,t+' stays',[await tab(),await nav()]); }
  // list: filter, search, sort, scroll
  await E(`setStatusFilter('send',document.querySelector('[data-status=send]'))`); await pg.fill('#search-input','banner'); await E(`sortBy('client')`);
  const sc=`Math.max(...PLACE_SCROLL.map(q=>document.querySelector(q)?.scrollTop||0))`;
  await E(`PLACE_SCROLL.forEach(q=>{ const e=document.querySelector(q); if(e)e.scrollTop=300; })`); const y=await E(sc); const first=await E(`document.querySelector('#projects-list .job-number').textContent`);
  await reload(); check(y>50&&Math.abs(await E(sc)-y)<=5,'the list is scrolled to the same spot',[y,await E(sc)]);
  check(await E(`currentFilter+document.querySelector('#tab-projects .filter-pill.active').dataset.status+document.getElementById('search-input').value+sortCol+sortDir`)==='sendsendbannerclientasc'&&await E(`document.querySelector('#projects-list .job-number').textContent`)===first,'same filter, search and sorting');
  await E(`sortBy('client')`); await reload(); check(await E('sortCol+sortDir')==='clientdesc','sorting the other way too');
  // sales view, reports period
  await E(`switchTab('sales');setSalesView('owed')`); await reload(); check(await E(`document.getElementById('sales-owed-total').style.display`)!=='none','Sales: still on Who owes me');
  await E(`switchTab('reports');setReportsPeriod('month',document.querySelector('[data-period=month]'));navigateReportsPeriod(1);navigateReportsPeriod(1)`); const lab=await E(`document.getElementById('reports-history-label').textContent`);
  await reload(); check(await E(`document.getElementById('reports-history-label').textContent`)===lab&&await E(`document.querySelector('#reports-period-row .active').dataset.period`)==='month','Reports: same month '+lab);
  // job page, opened from Sales; scroll; Back
  await E(`switchTab('sales');openJobPage('p6')`); await E(`PLACE_SCROLL.forEach(q=>{ const e=document.querySelector(q); if(e)e.scrollTop=200; })`); const jy=await E(sc);
  await reload(); check(await tab()==='tab-job-page'&&await E('jobPageId')==='p6','the same job is open',await tab()); check(jy>50&&Math.abs(await E(sc)-jy)<=5,'scrolled to the same spot',[jy,await E(sc)]); await shot('job');
  await reload(); await E('closeJobPage()'); check(await tab()==='tab-sales','after two refreshes, Back still goes to Sales',await tab());
  // client page, and a job opened from it
  await E(`openClientProfile('cl_1');setClientProfileFilter('open')`); await reload(); check(await tab()==='tab-client-profile'&&await E('clientProfileId+clientProfileFilter')==='cl_1open','the same client is open',await tab());
  await E(`openJobPage('p1')`); await reload(); await E('closeJobPage()'); check(await tab()==='tab-client-profile'&&await E('clientProfileId')==='cl_1','Back goes to that client');
  // saved estimate: reopened with the server's latest
  await E(`openJobPage('p6');editInPricer('p6')`); check(await E('pricerHasUnsavedChanges()')===false,'(estimate open, nothing unsaved)');
  server.projects[6].state.form.jobDesc='Changed on the phone';
  await reload(); check(await E(`pricerIsOpen()&&pricerState.editingId+document.getElementById('pricerJobDesc').value`)==='p6Changed on the phone','the same estimate is open, with the latest from the server',await E(`pricerIsOpen()&&document.getElementById('pricerJobDesc').value`));
  await shot('estimate'); check(warned===0&&!await E('pricerHasUnsavedChanges()'),'no "unsaved" question for it');
  delay=1500; await reload(); check(!await E('pricerIsOpen()'),'(slow connection: not open yet)'); await reload(); await pg.waitForTimeout(1500); check(await E('pricerIsOpen()'),'refreshed twice quickly: still comes back');
  await reload(); await E(`document.querySelector('.nav-item').click()`); await pg.waitForTimeout(1500); check(!await E('pricerIsOpen()')&&await tab()==='tab-projects','clicked elsewhere meanwhile: it does not pop up'); delay=0;
  // unsaved changes: the browser still asks
  await E(`editInPricer('p6')`); await pg.click('#pricerJobDesc'); await pg.keyboard.type('x'); await reload(); check(warned===1,'unsaved changes: the browser still asks first',warned); check(await E('pricerState.editingId')==='p6','then the saved version opens'); await E('closePricer()');
  await E(`proceedNewEstimate(null,'cl_2')`); await reload(); check(await E(`pricerIsOpen()&&pricerState.editingId===null&&pricerState.clientId`)==='cl_2','an untouched new estimate comes back for the same client'); await E('closePricer()');
  // Settings
  await E(`openSettings();switchSettingsTab('vinyl',[...document.querySelectorAll('.settings-tab')][2])`); await reload(); check(await E(`document.getElementById('settingsOverlay').classList.contains('open')&&document.querySelector('.settings-tab-panel.active').id+document.querySelector('.settings-tab.active').textContent`)==='stab-vinylVinyl','Settings: same tab'); await E('closeSettings()'); await reload(); check(!await E(`document.getElementById('settingsOverlay').classList.contains('open')`),'closed: stays closed');
  // no connection
  down=true; await E(`openJobPage('p8');editInPricer('p8')`); await reload(); check(await E(`jobPageId+pricerIsOpen()`)==='p8true','no connection: same job and estimate'); down=false; await E('closePricer()');
  // the job was deleted on another device
  await E(`switchTab('sales');openJobPage('p9')`); server.projects=server.projects.filter(p=>p.id!=='p9'); await reload(); check(await tab()==='tab-sales','a job deleted elsewhere: back to the list, no error',await tab());
  // login expired, then logging in; logging out
  await E(`openJobPage('p3');editInPricer('p3')`); expired=true; await reload(); check(await E(`document.getElementById('authGate').style.display`)==='flex','login expired: asks for the password'); expired=false;
  await pg.fill('#authPasswordInput','secret'); await E('submitAuthGate()'); await wait(); check(await E(`jobPageId+pricerIsOpen()`)==='p3true','after logging in: same place',await E(`jobPageId+pricerIsOpen()`)); await E('closePricer()');
  await Promise.all([pg.waitForNavigation(),E('logout()').catch(()=>{})]); await wait(); await pg.fill('#authPasswordInput','secret'); await E('submitAuthGate()'); await wait(); check(await tab()==='tab-projects','after logging out: starts at Projects',await tab());
  const p2=await ctx.newPage(); await E(`switchTab('sales')`); await p2.goto('http://shop.test/'); await p2.waitForTimeout(300); check(await p2.evaluate(`document.querySelector('.tab-content.active').id`)==='tab-projects','a second browser tab starts at Projects');
  check(!errs.length,'no errors on the page',errs); await ctx.close();
}
(async()=>{ const b=await chromium.launch();
  await run(b,'computer',{viewport:{width:1280,height:800}}); await run(b,'phone',{viewport:{width:390,height:800},isMobile:true,hasTouch:true});
  await b.close(); console.log(`\n${checks} checks, ${bad} failed`); process.exit(bad?1:0); })();
