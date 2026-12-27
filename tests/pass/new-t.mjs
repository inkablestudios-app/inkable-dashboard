// Sales tax on the card fee: in the estimate, added at checkout, tax-exempt, jobs quoted before, refunds, Reports.
import * as L from './pass-lib.mjs'; const {check,near,sleep,startScenario,R}=L;
const S=await L.bootServer(), D=await L.bootDashboard(S), {E,d,w,$}=D, U=L.ui(D);
E("addClient({name:'Fee Co'})"); await sleep(40); const cid=E('getClients()[0].id'), today=new Date().toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}); let n=300;
const P=id=>`getProjects().find(p=>p.id==='${id}')`, sum=id=>E(`${P(id)}.state.form.estimateSummary`), row=async id=>(await S.pg.query('SELECT * FROM job_meta WHERE project_id=$1',[id])).rows[0];
const job=async(price,o={})=>{ E(`openPricer(${++n},'${cid}')`); await sleep(15); L.fillItem(D,d.querySelector('#lineItemsContainer .line-item'),{desc:'Sign',mode:'flat',price,cost:0}); L.fillJob(D,{setupMins:0,taxExempt:o.exempt}); E('recalc()'); w.__lp=$('lpCard')?.textContent||d.querySelector('.lp-breakdown').textContent; $('pricerSaveBtn').click(); await sleep(100); E('closePricer()'); return E(`getProjects().find(p=>p.estNo.endsWith('${n}')).id`); };
const setX=async vals=>{ E('openSettings()'); await sleep(15); for(const [k,v] of Object.entries(vals)){ const el=$('xs-'+k); if(el.type==='checkbox')el.checked=v; else U.pick(el,v); } E('saveSettings()'); await sleep(30); E('closeSettings()'); };
const post=(p,o)=>S.route(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o)}).then(async q=>({status:q.status,...await q.json()}));
const link=async id=>{ const tok='tk-'+id; await S.pg.query('INSERT INTO proof_shares (token,project_id) VALUES ($1,$2)',[tok,id]); await post('/api/proof-public?token='+tok,{action:'accept-estimate',name:'Pat',total:+sum(id).total}); return tok; };
const page=tok=>S.route('/api/proof-public?token='+tok,{method:'GET'}).then(q=>q.json()), rep=()=>E("computeReportsData('month',0)");

startScenario('T1','In the estimate total');
// $400: 33.00 tax on the price, fee 2.9% of 433 = 12.56, tax on 412.56 = 34.04
const a=await job(400), s=sum(a); check(near(s.processingFee,12.56)&&near(s.tax,34.04)&&near(s.total,446.6)&&s.taxable===400&&s.cardFeeTaxed===true,'$400: fee 12.56, tax 34.04, total 446.60',JSON.stringify([s.processingFee,s.tax,s.total]));
check(w.__lp.indexOf('Card Processing Fee')<w.__lp.indexOf('Tax (8.25%)')&&w.__lp.includes('Card Processing Fee'),'the fee is listed above the tax');
E(`addPayment('${a}',446.6,'Cash','${today}')`); let r=rep(); check(near(r.revenueCollected,446.6)&&near(r.taxCollected,34.04)&&near(r.taxableCollected,412.56),'Reports: taxable sales include the fee',JSON.stringify([r.taxCollected,r.taxableCollected]));
E(`addRevisionByHand('${a}')`); let f=E(`getJobFinancials(${P(a)})`); check(near(f.tax,34.04+1.52)&&near(f.taxable,412.56+18.48),'an extra revision keeps the 8.25%',JSON.stringify([f.tax,f.taxable])); E(`removeCharge('${a}',getCharges('${a}')[0].id)`);
const b=await job(400,{exempt:true}), sb=sum(b); check(near(sb.processingFee,11.6)&&+sb.tax===0&&near(sb.total,411.6)&&!sb.cardFeeTaxed,'tax-exempt: fee, no tax',JSON.stringify([sb.processingFee,sb.tax,sb.total]));

startScenario('T2','Jobs quoted before keep their price');
const c=await job(400); w.__c=c; E(`(()=>{const l=getProjects(),p=l.find(x=>x.id===__c),pd=JSON.parse(p.state.form.pricerData);delete pd.rates.taxCardFee;p.state.form.pricerData=JSON.stringify(pd);Object.assign(p.state.form.estimateSummary,{tax:33,total:445.56});delete p.state.form.estimateSummary.cardFeeTaxed;localStorage.setItem(SAVED_KEY,JSON.stringify(l));})()`);
E(`editInPricer('${c}')`); await sleep(30); check(near(E('gatherPricerPDFData().total'),445.56),'opened: the price they were quoted',E('gatherPricerPDFData().total')); check(/With today's Settings it would be \$446\.60/.test(d.body.textContent),'and the button to use today\'s'); 
E('useTodaysRates()'); check(near(E('gatherPricerPDFData().total'),446.6),"today's rates: taxed"); E('pricerCleanState=pricerSnapshot();closePricer()');
f=E(`getJobFinancials(${P(c)})`); check(near(f.taxable,400)&&near(f.tax,33),'Reports still count it as it was charged');

startScenario('T3','Added at checkout');
await setX({feeMode:'cardOnly'}); const g=await job(400), sg=sum(g), tok=await link(g); check(near(sg.total,433)&&sg.cardFeeOnCard&&sg.cardFeeTaxed,'estimate without the fee',sg.total);
let v=await page(tok); check(v.cardFee.taxRate===8.25,'client page knows the rate'); await post('/api/create-checkout-session',{token:tok,amountType:'full'}); const ses=S.stripe.created.at(-1); check(ses.amount===43300+1360&&/tax included/.test([...ses.p.values()].join('|')),'Stripe: 433.00 + 12.56 fee + 1.04 tax',ses.amount);
const before=rep(); await S.stripe.pay(ses); let pm=(await row(g)).payments.at(-1); check(near(pm.amount,433)&&near(pm.cardFee,13.6)&&near(pm.cardFeeTax,1.04),'recorded apart from the price',JSON.stringify(pm));
await L.sleep(20); w.__pm=[pm]; E(`setJobMeta('${g}',{...getJobMeta('${g}'),payments:__pm})`); r=rep(); check(near(r.revenueCollected-before.revenueCollected,446.6)&&near(r.taxCollected-before.taxCollected,34.04)&&near(r.taxableCollected-before.taxableCollected,412.56),'Reports: same as when it is in the estimate',JSON.stringify([r.taxCollected-before.taxCollected,r.taxableCollected-before.taxableCollected]));
const l=E("paymentListRows(getPeriodRange('month',0))").find(x=>x.fee>0); check(near(l.beforeTax,400)&&near(l.tax,34.04)&&near(l.fee,12.56)&&near(l.total,446.6)&&near(l.taxable,412.56),'payment list: 400 + 34.04 + 12.56',JSON.stringify(l));
await post('/api/refund-payment',{projectId:g,paymentId:pm.id,amount:438,requestId:'fee-refund-1'}); await post('/api/refund-payment',{projectId:g,paymentId:pm.id,amount:8.6,requestId:'fee-refund-2'});
const pays=(await row(g)).payments, tot=k=>pays.reduce((t,x)=>t+(x[k]||0),0); check(pays.length===3&&['amount','cardFee','cardFeeTax'].every(k=>near(tot(k),0,0.001)),'refunded in two parts: price, fee and tax all back to 0',JSON.stringify(pays));
const h=await job(400,{exempt:true}), th=await link(h); v=await page(th); await post('/api/create-checkout-session',{token:th,amountType:'full'}); check(v.cardFee.taxRate===0&&S.stripe.created.at(-1).amount===40000+1160,'tax-exempt: fee without tax',S.stripe.created.at(-1).amount);

startScenario('T4','The switch in Settings');
E('openSettings()'); check($('xs-taxCardFee')?.checked,'it is in Settings, on'); E('closeSettings()'); await setX({feeMode:'always',taxCardFee:false}); const k=await job(400); check(near(sum(k).total,445.56)&&!sum(k).cardFeeTaxed,'off: as before',sum(k).total);
console.log(`\nGROUP T  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',D.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
