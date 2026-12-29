// Items marked done (✓) stay in the Items list when a saved estimate is opened again.
import * as L from './pass-lib.mjs'; const {check,near,sleep,startScenario,R}=L;
const S=await L.bootServer(), D=await L.bootDashboard(S), {E,d,w,$}=D;
E("addClient({name:'Done Co'})"); await sleep(40); const cid=E('getClients()[0].id');
const act=()=>[...d.querySelectorAll('#lineItemsContainer .line-item .line-desc')].map(x=>x.value).join(), done=()=>[...d.querySelectorAll('#doneItemsContainer .line-item.done .line-desc')].map(x=>x.value).join();
startScenario('V1','Saved and opened again');
E(`openPricer(500,'${cid}')`); await sleep(15); E('addLineItem()'); E('addLineItem()'); const li=()=>[...d.querySelectorAll('.line-item')];
['A','B','C'].forEach((x,i)=>L.fillItem(D,li()[i],{desc:x,mode:'flat',price:100*(i+1),cost:0})); E('recalc()');
const ids=li().map(x=>x.id); E(`markItemDone('${ids[0]}')`); E(`markItemDone('${ids[2]}')`); $('pricerSaveBtn').click(); await sleep(120); const total=E('gatherPricerPDFData().total'); E('closePricer()');
const id=E("getProjects().find(p=>p.estNo.endsWith('500')).id"); E(`editInPricer('${id}')`); await sleep(40);
check(act()==='B'&&done()==='A,C','B is open, A and C are in the list',act()+' | '+done()); check($('doneCount').textContent==='(2)','the count'); check(/A/.test(d.querySelector('#doneItemsContainer .li-collapsed').textContent)&&/100/.test(d.querySelector('#doneItemsContainer .li-collapsed').textContent),'its short row has the name and price',d.querySelector('#doneItemsContainer .li-collapsed').textContent);
check(near(E('gatherPricerPDFData().total'),total),'same total'); check(!E('pricerHasUnsavedChanges()'),'nothing to save after opening');
E(`markItemActive(document.querySelector('#doneItemsContainer .line-item').id)`); check(E('pricerHasUnsavedChanges()')&&act()==='B,A','brought back for editing'); $('pricerSaveBtn').click(); await sleep(120); E('closePricer()'); E(`editInPricer('${id}')`); await sleep(40); check(act()==='B,A'&&done()==='C','and that is kept too',act()+' | '+done()); E('closePricer()');
startScenario('V2','The installation minimum counts items in the list');
w.__s=E('setting'); E("setting=(k=>k==='minChargeInstall'?150:k==='minChargeDefault'?100:__s(k))"); E(`openPricer(501,'${cid}')`); await sleep(15); const one=d.querySelector('.line-item'); one.querySelector('.li-install-chk').checked=true; E('recalc()'); check($('minChargeVal').value==='150','open item: 150',$('minChargeVal').value); E(`markItemDone('${one.id}')`); check($('minChargeVal').value==='150','marked done: still 150',$('minChargeVal').value);
console.log(`\nGROUP V  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',D.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
