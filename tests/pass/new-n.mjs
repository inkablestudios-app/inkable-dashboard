// Rush % on one job, and items made by other shops (their cost + your %, at
// least your minimum per item line). All costs here are made up.
import * as L from './pass-lib.mjs';
const {check,near,sleep,startScenario,R,pdfText,cent}=L;
const S=await L.bootServer(), D=await L.bootDashboard(S), {E,d,$}=D, U=L.ui(D);
const items=()=>[...d.querySelectorAll('#lineItemsContainer .line-item')];
async function setX(vals){ E('openSettings()'); await sleep(15); for(const [k,v] of Object.entries(vals))U.type($('xs-'+k),v); const n=D.alerts?.length; E('saveSettings()'); await sleep(40); E('closeSettings()'); return n; }
let num=9001;
E("addClient({name:'Test Co',email:'t@example.com'})"); await sleep(40); const cid=E('getClients()[0].id');
const open=async()=>{ E(`openPricer(${num++},'${cid}')`); await sleep(15); return num-1; };
const flat=(i,desc,price)=>{ if(i>0)d.querySelector('.add-line-btn').click(); L.fillItem(D,items()[i],{desc,mode:'flat',price}); };
const vendor=(i,desc,cost,o={})=>{ if(i>0)d.querySelector('.add-line-btn').click(); const el=items()[i]; U.type(el.querySelector('.line-desc'),desc); el.querySelector('.li-pm-btn[data-pm="flat"]').click(); el.querySelector('.li-fm-btn[data-fm="vendor"]').click();
  if(o.qty)U.type(el.querySelector('.li-qty'),o.qty); if(o.each)U.pick(el.querySelector('.li-vendor-per'),'each'); U.type(el.querySelector('.li-vendor-cost'),cost); return el; };
const save=async n=>{ $('pricerSaveBtn').click(); await sleep(90); E('closePricer()'); return E(`getProjects().find(p=>p.estNo==='EST-${n}')`); };
const g=()=>E('gatherPricerPDFData()'), saved=id=>E(`gatherPricerPDFDataFromSaved(getProjects().find(p=>p.id==='${id}'))`), pd=id=>JSON.parse(E(`getProjects().find(p=>p.id==='${id}').state.form.pricerData`));
const close=()=>E('pricerCleanState=pricerSnapshot();closePricer()'), shown=id=>$(id).style.display!=='none';

startScenario('N1','Rush % on one job','new');
let n=await open(); flat(0,'old job',200); $('rushChk').click(); check(shown('rushPctField')&&$('rushPctInput').value==='0','no rush fee in Settings: the box shows 0'); $('rushChk').click(); const before=await save(n), total0=saved(before.id).total;
await setX({rushPct:25});
n=await open(); flat(0,'sign',200); check(!shown('rushPctField')&&g().rushTotal===0,'not ticked: no box, no fee');
$('rushChk').click(); check(shown('rushPctField')&&$('rushPctInput').value==='25'&&near(g().rushTotal,cent(210*.25)),'ticked: starts at 25%',g().rushTotal);
const plain=await save(n); check(!('rushPct' in pd(plain.id))&&near(saved(plain.id).rushTotal,52.5),'left at 25%: saved as before');
n=await open(); flat(0,'sign',200); $('rushChk').click(); U.type($('rushPctInput'),'40'); check(/\+40%/.test($('rushLabel').textContent)&&near(g().rushTotal,84),'40% on this job',g().rushTotal);
const hot=await save(n); check(near(saved(hot.id).rushTotal,84)&&near(E(`getProjectAmount(getProjects().find(p=>p.id==='${hot.id}'))`),saved(hot.id).total),'saved job, Sales: 40%');
check(near(saved(plain.id).rushTotal,52.5)&&near(saved(before.id).total,total0)&&E("setting('rushPct')")===25,'other jobs and Settings unchanged');
await setX({rushPct:30}); check(near(saved(hot.id).rushTotal,84)&&near(saved(plain.id).rushTotal,52.5),'Settings to 30%: saved jobs keep theirs');
E(`editInPricer('${hot.id}')`); await sleep(40); check($('rushPctInput').value==='40'&&near(g().rushTotal,84)&&$('pricerRatesNotice').style.display==='none'&&!E('pricerHasUnsavedChanges()'),'reopened: 40%, no notice, nothing unsaved');
E('useTodaysRates(true)'); check(near(g().rushTotal,84),"today's rates: the % typed on the job stays"); U.type($('rushPctInput'),''); check(near(g().rushTotal,63),'box emptied: back to the usual %'); $('rushPctInput').dispatchEvent(new D.w.Event('change')); check($('rushPctInput').value==='30','and it shows it'); U.type($('rushPctInput'),'0'); check(g().rushTotal===0,'0 = no fee on this job'); U.type($('rushPctInput'),'-5'); check(g().rushTotal>=0,'never negative'); close();
E(`editInPricer('${plain.id}')`); await sleep(40); check($('rushPctInput').value==='25','untouched rush job still shows its 25%'); close();
E(`editInPricer('${before.id}')`); await sleep(40); check(near(g().total,total0),'older job opens at its price'); $('rushChk').click(); check($('rushPctInput').value==='30'&&near(g().rushTotal,63),"rush added to an older job starts at today's Settings"); close();
E(`copyJobToNewEstimate('${hot.id}')`); await sleep(40); check($('rushChk').checked&&$('rushPctInput').value==='30','a copy starts at the Settings %'); close();
await open(); check(!$('rushChk').checked&&!shown('rushPctField'),'the next new estimate is clean'); close();

startScenario('N2','Other shop: cost + 30%, at least $30','new');
n=await open(); vendor(0,'Business cards','300'); check(near(g().lineData[0].matTotal,390),'$300 → $390 (30%)',g().lineData[0].matTotal);
vendor(1,'Flyers','83.17',{qty:'500'}); check(near(g().lineData[1].matTotal,113.17),'$83.17 → $113.17 ($30 minimum), quantity doesn\'t multiply it');
vendor(2,'Tents','100',{qty:'2',each:true}); check(near(g().lineData[2].matTotal,260),'2 at $100 each → $260 (one minimum per line)');
check(/Client pays \$113\.17/.test(items()[1].querySelector('.li-vendor-out').textContent),'the price shows as you type');
U.type(items()[0].querySelector('.li-vendor-cost'),'100'); check(near(g().lineData[0].matTotal,130),'$100: both rules give $130'); U.type(items()[0].querySelector('.li-vendor-cost'),'300');
items()[0].querySelector('.li-design-chk').click(); U.type(items()[0].querySelector('.li-design-hrs'),'1'); check(near(g().designTotal,65)&&near(g().lineData[0].matTotal,390),'design time is separate');
const live=g().total, job=await save(n); check(near(saved(job.id).total,live)&&near(E(`getProjectAmount(getProjects().find(p=>p.id==='${job.id}'))`),live),'saved total = pricer total',live);
check(near(E(`getExpenses('${job.id}').find(e=>e.category==='materials').amount`),583.17),'your cost is recorded for the margin',E(`JSON.stringify(getExpenses('${job.id}'))`));
E(`editInPricer('${job.id}')`); await sleep(40); check(items().length===3&&items()[2].querySelector('.li-vendor-per').value==='each'&&near(g().total,live)&&!E('pricerHasUnsavedChanges()'),'reopens the same'); close();
await setX({vendorPct:50,vendorMin:40}); check(near(saved(job.id).total,live),'changing Settings leaves saved jobs alone');
await open(); vendor(0,'Cards','30'); check(near(g().lineData[0].matTotal,70),'new estimate: new minimum'); U.type(items()[0].querySelector('.li-vendor-cost'),'300'); check(near(g().lineData[0].matTotal,450),'new estimate: new %'); close();
E(`editInPricer('${job.id}')`); await sleep(40); E('useTodaysRates(true)'); check(near(g().lineData[0].matTotal,450),"\"Use today's rates\" picks them up"); close(); await setX({vendorPct:30,vendorMin:30});
// a job from before this rule: an item added to it isn't priced with nothing added, and the numbers stay with it
{ const r=pd(plain.id); delete r.rates.vendorPct; delete r.rates.vendorMin; E(`(()=>{ const l=getProjects(); l.find(p=>p.id==='${plain.id}').state.form.pricerData=${JSON.stringify(JSON.stringify(r))}; localStorage.setItem(SAVED_KEY,JSON.stringify(l)); })()`);
  check(!('vendorPct' in pd(plain.id).rates),'(older job set up)'); E(`editInPricer('${plain.id}')`); await sleep(40); const t=g().total; check(near(t,saved(plain.id).total)&&!E('pricerHasUnsavedChanges()'),'older job opens the same'); vendor(1,'Cards','300'); check(near(g().lineData[1].matTotal,390),'item added to it: $390'); $('pricerSaveBtn').click(); await sleep(90); close(); check(pd(plain.id).rates.vendorPct===30&&pd(plain.id).rates.rushPct===25,'and it keeps its numbers from then on'); }
await open(); vendor(0,'Cards',''); check(g().lineData[0].matTotal===0&&/"Cards" has no cost/.test(E('priceWarnings()')),'no cost typed: no price made up, and saving asks'); close();

startScenario('N3','The client never sees the cost, the % or the minimum','new');
E(`openJobPage('${job.id}')`); await sleep(40); await E(`getOrCreateClientLink('${job.id}')`); await sleep(40); E(`openJobPage('${job.id}')`); await sleep(40);
const tok=(await S.pg.query('SELECT token FROM proof_shares WHERE project_id=$1',[job.id])).rows[0].token, page=await (await S.route('/api/proof-public?token='+tok)).text();
const leak=t=>/83\.17(?!\d)/.test(t.replace(/113\.17/g,''))||/300\.00|"300"|vendor|markup|other shop|30%/i.test(t);
check(/113\.17/.test(page)&&!leak(page),'client page data',(page.match(/.{40}(vendor|markup|other shop|30%|300\.00).{40}/i)||[])[0]);
for(const type of ['estimate','invoice']){ const k=D.pdfs.length; await E(`generateSavedPDF('${job.id}','${type}')`); await sleep(40); const t=pdfText(D.pdfs.at(-1).buf); check(D.pdfs.length>k&&/113\.17/.test(t)&&!leak(t),type+' PDF',(t.match(/.{20}(vendor|markup|other shop|30%|300\.00).{20}/i)||[])[0]); }
{ const all=[...d.querySelectorAll('a[href^="mailto:"],a[href*="mail.google"]')].map(a=>decodeURIComponent(a.href)).join('\n'); check(all.length>0&&!leak(all),'emails'); }

startScenario('N4','Saved list and the agent','agent');
E('openSettings()'); await sleep(15); U.type($('xs-hardwareList'),'H-stake | 3.50 | 1.20\nCards A | other shop | 45\nCards B | Other Shop'); E('saveSettings()'); await sleep(40); E('closeSettings()');
check(E("JSON.stringify(setting('hardwareList'))")==='[{"name":"H-stake","price":3.5,"cost":1.2},{"name":"Cards A","price":0,"cost":45,"vendor":true},{"name":"Cards B","price":0,"cost":0,"vendor":true}]','stored',E("JSON.stringify(setting('hardwareList'))"));
check(E("hwListText(setting('hardwareList'))")==='H-stake | 3.5 | 1.2\nCards A | other shop | 45\nCards B | other shop','shown back the same'); check(E("parseHwList('Cards | otter shop | 45')")===null&&E("parseHwList('Cards | | 45')")===null,'a line it can\'t read is refused');
n=await open(); E('toggleHwPicker()'); check(/cost, other shop/.test($('hwPick').options[1].textContent)&&/no cost yet/.test($('hwPick').options[2].textContent),'picker'); $('hwPick').value='1'; $('hwQty').value='2'; E('addHardwareItem()'); check(near(g().lineData.at(-1).matTotal,120),'2 × $45 → $120',g().lineData.at(-1).matTotal);
E('toggleHwPicker()'); $('hwPick').value='2'; E('addHardwareItem()'); check(g().lineData.at(-1).matTotal===0&&items().at(-1).querySelector('.li-vendor-cost').value==='','no cost saved: box left empty to fill in'); close();
E('openSettings()'); await sleep(40); E('makeAgentKey(false)'); await sleep(80); const key=$('agentKeyOut').value; E('closeSettings()');
const A=async(name,o={})=>(await S.route('/api/agent',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({action:'create-estimate',requestId:'vend-'+name+'-1',client:{name:'Agent Co',email:'a@example.com',phone:'555-0101',addr:'1 Main St',city:'Katy',state:'TX',zip:'77494'},job:{description:'Cards',designNeeded:false,installNeeded:false,rush:true,items:[{type:'saved',name,qty:2}],...o}})})).json();
{ const r=await A('Cards A'); check(r.status==='created','agent uses the saved cost',JSON.stringify(r)); await E('pullFromServerOnLoad()'); await sleep(80); const p=E(`getProjects().find(p=>p.estNo==='${r.estNo}')`), s=p&&saved(p.id); check(s&&near(s.lineData[0].matTotal,120)&&near(s.total,r.total)&&s.rushPct===30,'same price as the pricer, rush at the Settings %',r.total);
  E(`editInPricer('${p.id}')`); await sleep(40); check(near(g().total,r.total)&&$('rushPctInput').value==='30','opens at that price; rush % can be changed'); U.type($('rushPctInput'),'50'); $('pricerSaveBtn').click(); await sleep(90); close(); check(saved(p.id).rushPct===50,'changed to 50% on it'); }
{ const r=await A('Cards B'); check(r.status!=='created'&&JSON.stringify(r).includes('no cost saved yet')&&JSON.stringify(r).includes('"owner"'),'no saved cost: it asks Nick instead of guessing',JSON.stringify(r)); }
console.log(`\nGROUP N  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',D.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
