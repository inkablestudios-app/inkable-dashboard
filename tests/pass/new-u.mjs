// Rush on top of the minimum charge (Dec 29), and the label on the minimum charge box.
import * as L from './pass-lib.mjs'; const {check,near,sleep,startScenario,R}=L;
const S=await L.bootServer(), D=await L.bootDashboard(S), {E,d,w,$}=D, U=L.ui(D);
E("addClient({name:'Rush Co'})"); await sleep(40); const cid=E('getClients()[0].id'); let n=400;
const setX=async vals=>{ E('openSettings()'); await sleep(15); for(const [k,v] of Object.entries(vals)){ const el=$('xs-'+k); if(el.type==='checkbox')el.checked=v; else if(el.options)U.pick(el,String(v)); else el.value=v; } E('saveSettings()'); await sleep(30); E('closeSettings()'); };
const P=id=>`getProjects().find(p=>p.id==='${id}')`, sum=id=>E(`${P(id)}.state.form.estimateSummary`);
const price=o=>{ w.__o={setupTotal:0,minCharge:true,minChargeVal:100,rush:true,rushPct:25,rushOnMin:true,taxRate:0,...o}; return E(`priceJob([{matTotal:${o.work??0}}],__o)`); };
const adds=p=>near(p.sub-p.disc+p.minChargeAdj,p.taxable);

startScenario('U1','The amounts');
let p=price({setupTotal:20}); check(p.taxable===125&&p.rushTotal===25&&p.minChargeAdj===80&&adds(p),'$20 of setup: 100 + 25% = 125',JSON.stringify(p));
check(price({setupTotal:20,rush:false}).taxable===100,'without rush: 100');
check(price({setupTotal:20,rushPct:40}).taxable===140,'40% on this job: 140');
check(price({work:100}).taxable===125&&price({work:99.99}).taxable===125,'no jump at the minimum');
p=price({work:260,setupTotal:20}); check(p.taxable===350&&p.minChargeAdj===0,'a job above the minimum: as before');
check(price({work:90}).taxable===125,'$90 of work: 125, not 112.50');
check(price({work:20,minCharge:false}).taxable===25,'minimum off: only the work');
check(price({work:20,rushOnMin:false}).taxable===100&&price({work:90,rushOnMin:false}).taxable===112.5,'switched off: as before');
p=price({work:20,dtype:'pct',dval:10}); check(p.taxable===125&&adds(p),'with a discount under the minimum: 125');
p=price({work:20,hardware:40}); check(p.taxable===115&&p.rushTotal===15&&adds(p),'hardware is not rushed: 25% of the other 60');
p=price({work:5,hardware:98}); check(p.taxable===104.25&&p.minChargeAdj===0,'over the minimum with hardware: as before',p.taxable);
let last=0, ok=true; for(let c=0;c<=150;c++){ const t=price({work:c,hardware:30,dtype:'pct',dval:10}).taxable; if(t<last-0.011)ok=false; last=t; } check(ok,'more work never costs less');

startScenario('U2','In the app');
await setX({minChargeOn:true,minChargeDefault:100,rushPct:25,feeFixed:0.3,defaultSetupMins:15});
E('openSettings()'); check($('xs-rushOnMin')?.checked,'in Settings, on'); E('closeSettings()');
const make=async rush=>{ E(`openPricer(${++n},'${cid}')`); await sleep(15); $('rushChk').checked=rush; E('rushTicked()'); const scr=E('gatherPricerPDFData().total'); check(/Minimum charge/.test($('minChargeField').textContent),'the box has its name'); $('pricerSaveBtn').click(); await sleep(120); E('closePricer()'); const id=E(`getProjects().find(p=>p.estNo.endsWith('${n}')).id`); return {id,scr,s:sum(id)}; };
const plain=await make(false), r=await make(true);
check(near(plain.s.taxable,100)&&near(r.s.taxable,125),'saved: 100 without rush, 125 with',JSON.stringify([plain.s.taxable,r.s.taxable]));
check(near(r.scr,r.s.total),"screen and saved total agree",JSON.stringify([r.scr,r.s.total]));
check(near(E(`gatherPricerPDFDataFromSaved(${P(r.id)}).total`),r.s.total),'saved job priced again: same');

startScenario('U3','Jobs quoted before keep their price');
w.__c=r.id; E(`(()=>{const l=getProjects(),p=l.find(x=>x.id===__c),pd=JSON.parse(p.state.form.pricerData);delete pd.rates.rushOnMin;p.state.form.pricerData=JSON.stringify(pd);Object.assign(p.state.form.estimateSummary,{total:${plain.s.total}});localStorage.setItem(SAVED_KEY,JSON.stringify(l));})()`);
E(`editInPricer('${r.id}')`); await sleep(30); check(near(E('gatherPricerPDFData().total'),plain.s.total),'opened: the old price',E('gatherPricerPDFData().total')); E('useTodaysRates()'); check(near(E('gatherPricerPDFData().total'),r.s.total),"today's rates: rush on top"); E('pricerCleanState=pricerSnapshot();closePricer()');

startScenario('U4','The switch');
await setX({rushOnMin:false}); const off=await make(true); check(near(off.s.taxable,100),'off: 100',off.s.taxable);
console.log(`\nGROUP U  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',D.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
