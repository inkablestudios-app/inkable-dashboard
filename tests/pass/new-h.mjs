// Retest bugs (Dec 20): Copy as new uses today's defaults; ticking the minimum
// on an old job uses today's minimum; the description counter when a job opens.
import * as L from './pass-lib.mjs';
const {check,sleep,startScenario,R}=L;
const S=await L.bootServer(); const D=await L.bootDashboard(S); const {E,d,$}=D; const U=L.ui(D);
const items=()=>[...d.querySelectorAll('#lineItemsContainer .line-item')];
async function setX(vals){ E('openSettings()'); await sleep(15); for(const [k,v] of Object.entries(vals)){ const el=$('xs-'+k)||$(k); if(el.type==='checkbox')el.checked=!!v; else if(el.tagName==='SELECT')U.pick(el,String(v)); else U.type(el,v); } E('saveSettings()'); await sleep(30); E('closeSettings()'); }
E("addClient({name:'Keystone Realty'})"); await sleep(40); const cid=E('getClients()[0].id');
// an old job: 15-min setup, minimum off, no terms
E(`openPricer(5001,'${cid}')`); await sleep(15); U.type($('pricerJobDesc'),'Open house signs (opening Jan 20)'); U.type($('pricerTerms'),'');
L.fillItem(D,items()[0],{desc:'Yard sign',vinyl:'Orajet 3165 (4 Mil Intermediate Calendered)',w:24,h:18,sub:'Coroplast',qty:5}); E('recalc()');
$('pricerSaveBtn').click(); await sleep(90); E('closePricer()');
const old=E("getProjects().find(p=>p.estNo==='EST-5001')");
// new defaults
await setX({defaultSetupMins:0,minChargeOn:true,minChargeDefault:100,settingDefaultTerms:'50% deposit, balance on pickup.'});

startScenario('H1','Copy as new uses today\'s defaults','new');
E(`copyJobToNewEstimate('${old.id}')`); await sleep(30);
check($('setupHrs').value==='0'&&$('setupMins').value==='0','setup time from Settings (0 min), not the old 15',$('setupMins').value);
check($('minChargeChk').checked&&$('minChargeVal').value==='100','minimum charge on at $100',$('minChargeVal').value);
check($('pricerTerms').value==='50% deposit, balance on pickup.','default terms filled in',$('pricerTerms').value);
check(items().length===1&&items()[0].querySelector('.line-desc').value==='Yard sign'&&$('pricerJobDesc').value==='Open house signs (opening Jan 20)','items and description copied');
check($('jobDescCount').textContent==='33/200','counter shows the copied description\'s length',$('jobDescCount').textContent);
$('pricerSaveBtn').click(); await sleep(90); const est=$('pricerEstNo').value; E('closePricer()');
const cp=E(`getProjects().find(p=>p.estNo===${JSON.stringify(est)})`); const pd=JSON.parse(cp.state.form.pricerData);
check(pd.minCharge===true&&pd.minChargeVal==='100'&&pd.setupMins==='0'&&cp.state.form.terms==='50% deposit, balance on pickup.','the copy is saved that way',JSON.stringify({m:pd.minCharge,v:pd.minChargeVal,s:pd.setupMins}));
check(E(`getProjects().find(p=>p.id==='${old.id}')`).state.form.terms==='','the old job is untouched');

startScenario('H2','Ticking the minimum on an old job','new');
E(`editInPricer('${old.id}')`); await sleep(30);
check(!E('pricerHasUnsavedChanges?pricerHasUnsavedChanges():false')&&E('JSON.stringify(pricerSnapshot())===JSON.stringify(pricerCleanState)'),'opening it changes nothing');
check($('jobDescCount').textContent==='33/200','counter shows the saved description\'s length when the job opens',$('jobDescCount').textContent);
U.tick($('minChargeChk'),true); await sleep(10);
check($('minChargeVal').value==='100','ticking the minimum shows today\'s $100, not $25',$('minChargeVal').value);
E('pricerCleanState=pricerSnapshot();closePricer()');
// an old job that had its own minimum keeps it
const n2=E('nextProjectNum()'); E(`openPricer(${n2},'${cid}')`); await sleep(15); L.fillItem(D,items()[0],{desc:'x',mode:'flat',price:50}); U.type($('minChargeVal'),75); E('recalc()');
$('pricerSaveBtn').click(); await sleep(90); E('closePricer()');
const own=E(`getProjects().find(p=>p.estNo==='EST-${n2}')`); E(`editInPricer('${own.id}')`); await sleep(30);
check($('minChargeVal').value==='75','a job saved with its own minimum ($75) keeps it',$('minChargeVal').value);
E('pricerCleanState=pricerSnapshot();closePricer()');

console.log(`\nGROUP H  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); R.fails.forEach(f=>console.log(' FAIL',f.scen,f.what,f.detail));
console.log('errors',D.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
