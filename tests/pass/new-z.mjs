// What the app sends to Stripe (Dec 30): cards only, no Link, and always the same Stripe version.
import * as L from './pass-lib.mjs';
const {check,sleep,startScenario,R}=L;
const S=await L.bootServer(), D=await L.bootDashboard(S); const {E,d,$}=D, U=L.ui(D);
const sent=[], stripe=globalThis.fetch; globalThis.fetch=(u,o={})=>{ if(String(u).includes('api.stripe.com'))sent.push({u:String(u),h:o.headers||{},b:new URLSearchParams(o.body||'')}); return stripe(u,o); };
E("addClient({name:'Bayou Prints',email:'b@x.example',prefs:{}})"); await sleep(40); const cid=E('getClients()[0].id');
E(`openPricer(6001,'${cid}')`); await sleep(15); L.fillItem(D,d.querySelector('#lineItemsContainer .line-item'),{desc:'Flyers',mode:'flat',price:400}); L.fillJob(D,{setupMins:0}); E('recalc()'); $('pricerSaveBtn').click(); await sleep(90); E('closePricer()');
const id=E('getProjects()[0].id'), post=(p,b)=>S.route(p,{method:'POST',body:JSON.stringify(b)}), token=(await (await post('/api/proof-share',{projectId:id})).json()).token;
const pay=()=>post('/api/create-checkout-session',{token,amountType:'deposit',total:E(`getProjectAmount(getProjects()[0])`)});

startScenario('Z1','Checkout'); const r=await pay(); check(r.ok,'opens',await r.text());
const c=sent.find(x=>x.u.endsWith('/checkout/sessions')); check(c?.b.get('payment_method_types[0]')==='card'&&!c.b.has('payment_method_types[1]'),'cards only'); check(c?.b.get('wallet_options[link][display]')==='never','no Link');
await pay(); check(sent.some(x=>/\/expire$/.test(x.u))&&sent.some(x=>!x.b.size&&/sessions\/cs_/.test(x.u)),'a second press closes the first checkout');
startScenario('Z2','Payment and refund'); check(await S.stripe.pay(S.stripe.created.at(-1))===200,'paid'); await sleep(60); check(sent.some(x=>/payment_intents/.test(x.u)),'looks up the fee');
const pm=(await S.pg.query('select payments from job_meta')).rows[0].payments[0]; const f=await post('/api/refund-payment',{projectId:id,paymentId:pm.id,amount:10,requestId:'refund-0001'}); check(f.ok,'refund goes out',await f.text());
const rf=sent.find(x=>x.u.includes('/refunds')&&x.b.size); check(!!rf?.h['Idempotency-Key']&&/urlencoded/.test(rf.h['Content-Type']),'with its own headers kept');
startScenario('Z3','Every call'); const v=new Set(sent.map(x=>x.h['Stripe-Version'])); check(sent.length>=5&&v.size===1&&/^\d{4}-\d\d-\d\d\.\w+$/.test([...v][0]),'same fixed Stripe version',[...v].join()); check(sent.every(x=>x.h.Authorization==='Basic '+Buffer.from('sk_test_x:').toString('base64')),'with the key');

console.log(`\nGROUP Z  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',D.errs,S.serverLog.slice(0,4)); process.exit(R.fails.length||D.errs.length?1:0);
