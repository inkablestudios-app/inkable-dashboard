// Tester's list (Dec 20): description length, two minimums, install time,
// re-price open estimates, save, double-sided, saved hardware, settings saved,
// own visits, greeting.
import fs from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';
import * as L from './pass-lib.mjs';
const {check,near,sleep,startScenario,R,cent}=L;
const S=await L.bootServer(); const D=await L.bootDashboard(S); const {E,d,$,w}=D; const U=L.ui(D);
const items=()=>[...d.querySelectorAll('#lineItemsContainer .line-item')];
async function setX(vals){ E('openSettings()'); await sleep(15); for(const [k,v] of Object.entries(vals)){ const el=$('xs-'+k)||$(k); if(el.type==='checkbox')el.checked=!!v; else if(el.tagName==='SELECT')U.pick(el,String(v)); else U.type(el,v); } const ab=D.alerts.length; E('saveSettings()'); await sleep(30); E('closeSettings()'); return D.alerts.length>ab?D.alerts.at(-1):''; }
E("addClient({name:'Brightside Dental',email:'rachel@brightside.example'})"); await sleep(40); const cid=E('getClients()[0].id');
E("addClient({name:'Rachel Gomez'})"); await sleep(40); const cid2=E("getClients().find(c=>c.name==='Rachel Gomez').id");
let num=4001;
const g=()=>E('gatherPricerPDFData()');
async function save(){ $('pricerSaveBtn').click(); await sleep(90); const est=$('pricerEstNo').value; E('closePricer()'); return E(`getProjects().find(p=>p.estNo===${JSON.stringify(est)})`); }

startScenario('G1','Job description up to 200 characters','new');
E(`openPricer(${num++},'${cid}')`); await sleep(15);
const long='Lobby sign + door vinyl for the new Katy location (opening Jan 20) — includes after-hours install and removal of the old sign on the front glass, plus 2 window decals';
U.type($('pricerJobDesc'),long);
check($('pricerJobDesc').maxLength===200&&$('jobDescCount').textContent===long.length+'/200','box takes 200 characters and shows a counter',$('jobDescCount').textContent);
L.fillItem(D,items()[0],{desc:'Sign',mode:'flat',price:300}); let p=await save();
check(p.state.form.jobDesc===long,'saved in full (not cut at 80)',p.state.form.jobDesc.length);

startScenario('G2','Two minimum charges','new');
check(await setX({minChargeDefault:40,minChargeInstall:150,minChargeOn:true})==='','pickup $40, with installation $150');
E(`openPricer(${num++},'${cid}')`); await sleep(15);
check($('minChargeVal').value==='40','new estimate starts at the pickup minimum ($40)');
L.fillItem(D,items()[0],{desc:'Decal',vinyl:'Oracal 651 Intermediate Cal',printed:false,w:12,h:12,install:{hrs:0,mins:15}}); E('recalc()');
check($('minChargeVal').value==='150','an item with installation → $150 minimum',$('minChargeVal').value);
{ const fee=cent((150+cent(150*0.0825))*0.029), tax=cent((150+fee)*0.0825); check(near(g().total,cent(150+tax+fee)),'job billed at the install minimum',g().total); }
U.tick(items()[0].querySelector('.li-install-chk'),false); E('recalc()'); check($('minChargeVal').value==='40','install unticked → back to $40');
U.type($('minChargeVal'),60); U.tick(items()[0].querySelector('.li-install-chk'),true); E('recalc()');
check($('minChargeVal').value==='60','a minimum you typed yourself is kept');
p=await save(); E(`editInPricer('${p.id}')`); await sleep(20); check($('minChargeVal').value==='60','reopened job keeps its own minimum'); E('pricerCleanState=pricerSnapshot();closePricer()');
await setX({minChargeOn:false});

startScenario('G3','Install time suggestion','new');
E(`openPricer(${num++},'${cid}')`); await sleep(15);
L.fillItem(D,items()[0],{desc:'Small decals',vinyl:'Oracal 651 Intermediate Cal',printed:false,qty:10,w:4,h:4,install:{hrs:0,mins:0}}); E('recalc()');
const sug=()=>items()[0].querySelector('.li-install-suggest-text').textContent;
check(/~15min/.test(sug()),'before: 10 small decals suggest 15 min',sug());
E('pricerCleanState=pricerSnapshot();closePricer()');
await setX({installMinMins:30,installPerPieceMins:5});
E(`openPricer(${num++},'${cid}')`); await sleep(15);
L.fillItem(D,items()[0],{desc:'Small decals',vinyl:'Oracal 651 Intermediate Cal',printed:false,qty:10,w:4,h:4,install:{hrs:0,mins:0}}); E('recalc()');
check(/~1h \+ 10 pieces|~1h for/.test(sug())&&/10 pieces/.test(sug()),'with 5 min per piece: 10 decals → ~1h (50 min, rounded up)',sug());
items()[0].querySelector('.li-install-suggest button, .li-install-suggest [onclick]')?.click(); E('recalc()');
check(items()[0].querySelector('.li-install-hrs').value==='1'&&items()[0].querySelector('.li-install-mins').value==='0','"Apply" sets 1 h',items()[0].querySelector('.li-install-hrs').value+'/'+items()[0].querySelector('.li-install-mins').value);
U.type(items()[0].querySelector('.li-qty'),1); E('recalc()'); check(/~30min/.test(sug()),'one piece: never below the 30-min minimum',sug());
E('pricerCleanState=pricerSnapshot();closePricer()');
await setX({installMinMins:15,installPerPieceMins:0});

startScenario('G4','Double-sided','new');
E(`openPricer(${num++},'${cid}')`); await sleep(15);
L.fillItem(D,items()[0],{desc:'A-frame panel',vinyl:'Orajet 3165 (4 Mil Intermediate Calendered)',lam:'Oraguard 210 Over-Laminate',w:24,h:36,sub:'Coroplast'}); E('recalc()');
const one=g().lineData[0].matTotal;
items()[0].querySelector('.li-double-chk').click(); E('recalc()');
const r=E('getRates()'), sub=E('getSubstrate()').Coroplast, sq=6;
const faces=(0.41+0.15+0.42)*r.markup*sq+0.15*sq, board=sub*r.markup*sq;
check(near(one,cent(faces+board))&&near(g().lineData[0].matTotal,cent(2*faces+board)),'double-sided: print + laminate twice, the board once',one+' → '+g().lineData[0].matTotal);
check(/\(double-sided\)/.test(g().lineData[0].desc),'estimate line says "(double-sided)"');
p=await save(); check(JSON.parse(p.state.form.pricerData).lines[0].doubleSided===true,'saved with the job');
E(`editInPricer('${p.id}')`); await sleep(20); check(items()[0].querySelector('.li-double-chk').checked&&near(g().lineData[0].matTotal,cent(2*faces+board)),'reopened: still double-sided, same price'); E('pricerCleanState=pricerSnapshot();closePricer()');
E(`openJobPage('${p.id}')`); await sleep(30); check(/both sides/.test($('job-page').textContent),'job page shows "(both sides)" on the print and laminate rows');

startScenario('G5','Saved hardware','new');
check(/one per line/.test(await setX({hardwareList:'H-stake 3.50'})),'a line it can\'t read is refused');
check(await setX({hardwareList:'H-stake | 3.50 | 1.20\nGrommets (set of 4) | 2 | 0.40'})==='','list saved');
check(JSON.stringify(E("setting('hardwareList')"))==='[{"name":"H-stake","price":3.5,"cost":1.2},{"name":"Grommets (set of 4)","price":2,"cost":0.4}]','stored as name, price and your cost');
E(`openPricer(${num++},'${cid}')`); await sleep(15); L.fillItem(D,items()[0],{desc:'Yard signs',mode:'flat',price:200}); L.fillJob(D,{setupMins:0});
E('toggleHwPicker()'); U.pick($('hwPick'),'0'); U.type($('hwQty'),25); E('addHardwareItem()'); await sleep(10);
const it=items()[1]; check(items().length===2&&it.querySelector('.line-desc').value==='H-stake','"＋ Add hardware" adds H-stake as its own item');
check(near(g().lineData[1].matTotal,87.5)&&/H-stake/.test(g().lineData[1].desc),'25 × $3.50 = $87.50, shown by name on the estimate',g().lineData[1].matTotal);
p=await save(); const costs=E(`getExpenses('${p.id}')`); check(costs.some(c=>near(c.amount,30)),'your cost recorded (25 × $1.20 = $30)',JSON.stringify(costs.map(c=>c.description+' '+c.amount)));

startScenario('G6','Settings saved message','new');
const tc=d.querySelectorAll('.toast').length; await setX({tripBase:0}); await sleep(10);
check([...d.querySelectorAll('.toast, #toastContainer *')].some(t=>/Settings saved/.test(t.textContent)),'"Settings saved" message shown',d.body.innerHTML.match(/Settings saved/)?'':'not found');

startScenario('G7','Re-price open estimates','new');
E(`openPricer(${num++},'${cid}')`); await sleep(15); L.fillItem(D,items()[0],{desc:'Banner',vinyl:'Fellers Black Label Banner',w:8,wFt:true,h:3,hFt:true}); L.fillJob(D,{setupMins:0}); const open=await save();
E(`openPricer(${num++},'${cid}')`); await sleep(15); L.fillItem(D,items()[0],{desc:'Banner',vinyl:'Fellers Black Label Banner',w:8,wFt:true,h:3,hFt:true}); L.fillJob(D,{setupMins:0}); const paidJob=await save();
E(`addPayment('${paidJob.id}',20,'Cash','Dec 20, 2026')`); await sleep(30);
const oldOpen=E(`getProjectAmount(getProjects().find(p=>p.id==='${open.id}'))`), oldPaid=E(`getProjectAmount(getProjects().find(p=>p.id==='${paidJob.id}'))`);
await setX({settingMarkup:3});
E('openSettings()'); await sleep(10); E("switchSettingsTab('data',document.querySelectorAll('.settings-tab')[5])"); await sleep(20);
let rows=E('repriceOpenEstimates(false)');
const ro=rows.find(x=>x.p.id===open.id);
check(ro&&ro.after>ro.before+0.5&&!rows.some(x=>x.p.id===paidJob.id),'check: the open estimate would go up; the paid job isn\'t touched',JSON.stringify(rows.map(x=>[x.p.estNo,x.before,x.after])));
check(near(E(`getProjectAmount(getProjects().find(p=>p.id==='${open.id}'))`),oldOpen),'checking changes nothing');
check(/Re-price \d+ job/.test($('repriceResult').textContent),'shows old → new and a "Re-price" button',$('repriceResult').textContent.slice(0,120));
[...$('repriceResult').querySelectorAll('button')][0].click(); await sleep(120);
const newOpen=E(`getProjectAmount(getProjects().find(p=>p.id==='${open.id}'))`);
check(near(newOpen,ro.after)&&newOpen>oldOpen,'re-priced at today\'s rates',oldOpen+' → '+newOpen);
check(near(E(`getProjectAmount(getProjects().find(p=>p.id==='${paidJob.id}'))`),oldPaid),'paid job keeps its price');
const srv=(await S.pg.query('select state from projects where id=$1',[open.id])).rows[0].state; check(near(+srv.form.estimateSummary.total,newOpen),'new price saved on the server');
check(!$('pricerOverlay').classList.contains('open'),'pricer closed again afterwards');
E('closeSettings()'); await setX({settingMarkup:2.5});

startScenario('G8','Greeting and contact person','new');
E(`openClientForm('${cid}')`); await sleep(10); check(!!$('cf-contact'),'client form has "Contact person"');
let mail=E(`buildClientLinkEmail('${open.id}','https://x/proof.html?token=t')`); check(/^Hi there,/.test(mail.body),'business with no contact: "Hi there"',mail.body.slice(0,20));
U.type($('cf-contact'),'Rachel Kim'); E('saveClientForm()'); await sleep(60);
mail=E(`buildClientLinkEmail('${open.id}','https://x/proof.html?token=t')`); check(/^Hi Rachel,/.test(mail.body),'with a contact: "Hi Rachel"',mail.body.slice(0,20));
check(E(`getClients().find(c=>c.id==='${cid}').prefs.contact`)==='Rachel Kim'&&(await S.pg.query('select prefs from clients where id=$1',[cid])).rows[0].prefs.contact==='Rachel Kim','contact saved (also on the server)');
E(`openPricer(${num++},'${cid2}')`); await sleep(15); L.fillItem(D,items()[0],{desc:'x',mode:'flat',price:50}); const pp=await save();
mail=E(`buildClientLinkEmail('${pp.id}','https://x/proof.html?token=t')`); check(/^Hi Rachel,/.test(mail.body),'a person\'s name still gets their first name',mail.body.slice(0,20));

startScenario('G9','Your own visits aren\'t counted','new');
const tok=(await (await S.route('/api/proof-share',{method:'POST',body:JSON.stringify({projectId:open.id})})).json()).token;
const visit=async owner=>{ const cp=new JSDOM(fs.readFileSync(L.ROOT+'proof.html','utf8'),{url:'https://x.netlify.app/proof.html?token='+tok,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:new VirtualConsole(),beforeParse(cw){ cw.fetch=S.route; if(owner)cw.localStorage.setItem('inkable_auth_token','x.y'); }}); await sleep(100); cp.window.dispatchEvent(new cp.window.Event('pointerdown')); await sleep(60); return cp.window.document; };
let doc=await visit(true);
let vc=(await S.pg.query('select view_count from proof_shares where token=$1',[tok])).rows[0].view_count;
check(vc===0&&!!doc.getElementById('ownerNote'),'logged-in visit: not counted, with a note saying so',vc);
doc=await visit(false); vc=(await S.pg.query('select view_count from proof_shares where token=$1',[tok])).rows[0].view_count;
check(vc===1&&!doc.getElementById('ownerNote'),'the client\'s visit is counted',vc);

startScenario('G10','Save takes the box you were typing in','new');
E(`openPricer(${num++},'${cid}')`); await sleep(15); L.fillItem(D,items()[0],{desc:'Panel',mode:'flat',price:100});
const box=items()[0].querySelector('.li-total-price'); box.focus(); box.value='250'; // typed, no event yet
$('pricerSaveBtn').click(); await sleep(90); const est=$('pricerEstNo').value; E('closePricer()');
const sp=E(`getProjects().find(p=>p.estNo===${JSON.stringify(est)})`); check(near(+sp.state.form.estimateSummary.lineItems[0].matTotal,250),'the value in the box is what gets saved',sp.state.form.estimateSummary.lineItems[0].matTotal);

console.log(`\nGROUP G  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); R.fails.forEach(f=>console.log(' FAIL',f.scen,f.what,f.detail));
console.log('errors',D.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
