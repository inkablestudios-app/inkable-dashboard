// Sales and Reports against numbers worked out by hand (8.25% tax), with payments on both sides of a month end.
import * as L from './pass-lib.mjs'; const {check,near,sleep,startScenario,R}=L;
const S=await L.bootServer(), D=await L.bootDashboard(S), {E,d,w,$}=D, U=L.ui(D);
E("addClient({name:'A Co',leadSource:'google'})"); await sleep(40); const cid=E('getClients()[0].id'), now=new Date(); let n=100;
const dt=(off,day)=>new Date(now.getFullYear(),now.getMonth()+off,day).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}); // dt(0,0) = last day of last month
const J={}, no={}, money=t=>Number(String(t).replace(/[$,]/g,''));
const job=async(k,price,cost,status,pays,o={})=>{ E(`openPricer(${++n},'${cid}')`); await sleep(15); const el=d.querySelector('#lineItemsContainer .line-item');
  if(o.vendor){ U.type(el.querySelector('.line-desc'),k); el.querySelector('.li-pm-btn[data-pm="flat"]').click(); el.querySelector('.li-fm-btn[data-fm="vendor"]').click(); U.type(el.querySelector('.li-vendor-cost'),cost); } else L.fillItem(D,el,{desc:k,mode:'flat',price,cost});
  L.fillJob(D,{setupMins:0,fee:false,taxExempt:o.exempt}); if(o.rush){ $('rushChk').click(); U.type($('rushPctInput'),'25'); } E('recalc()'); $('pricerSaveBtn').click(); await sleep(100); E('closePricer()');
  J[k]=E(`getProjects().find(p=>p.estNo.endsWith('${n}')).id`); no[k]='EST-'+n; if(o.revision)E(`addRevisionByHand('${J[k]}')`); for(const [a,when] of pays)E(`addPayment('${J[k]}',${a},'Cash','${when}')`); E(`setJobMeta('${J[k]}',{...getJobMeta('${J[k]}'),status:'${status}'})`); };
await job('halves',400,100,'done',[[216.5,dt(-1,20)],[216.5,dt(0,10)]]);
await job('deposit',1000,300,'prod',[[541.25,dt(0,5)]]);
await job('refunded',200,40,'cancelled',[[216.5,dt(0,3)],[-216.5,dt(0,9)]]);
await job('kept',500,200,'cancelled',[[270.63,dt(-1,2)]]);
await job('revision',400,0,'done',[[216.5,dt(0,1)],[236.5,dt(0,20)]],{revision:true});
await job('rush',400,100,'done',[[541.25,dt(0,22)]],{rush:true});
await job('othershop',0,200,'done',[[281.45,dt(0,23)]],{vendor:true});
await job('monthend',100,0,'done',[[54.13,dt(0,0)],[54.12,dt(0,1)]]);
await job('exempt',300,0,'done',[[300,dt(0,4)]],{exempt:true});
await job('open',1000,500,'send',[]);
await job('neverpaid',50,10,'cancelled',[]);
await sleep(60);

startScenario('R1','The Sales tab');
E("switchTab('sales')"); const rows=Object.fromEntries([...d.querySelectorAll('#sales-list .sales-row')].map(r=>{ const c=[...r.children]; return [c[0].textContent.match(/EST-\d+/)[0],{total:money(c[1].textContent),paid:money(c[2].firstChild.textContent),bal:c[3].firstChild.textContent,cost:money(c[4].textContent),profit:money(c[5].firstChild.textContent),st:c[6].textContent.trim()}]; }));
const want={halves:[433,433,0,100,300,'Paid'],deposit:[1082.5,541.25,541.25,300,700,'Partial'],revision:[453,453,0,0,418.48,'Paid'],rush:[541.25,541.25,0,100,400,'Paid'],othershop:[281.45,281.45,0,200,60,'Paid'],monthend:[108.25,108.25,0,0,100,'Paid'],exempt:[300,300,0,0,300,'Paid'],open:[1082.5,0,1082.5,500,500,'Estimate'],
  refunded:[216.5,0,'—',0,0,'Cancelled'],kept:[541.25,270.63,'—',100,150,'Cancelled'],neverpaid:[54.13,0,'—',0,0,'Cancelled']};
for(const [k,[t,p,b,c,pr,st]] of Object.entries(want)){ const r=rows[no[k]]; check(near(r.total,t)&&near(r.paid,p)&&(b==='—'?r.bal==='—':near(money(r.bal),b))&&near(r.cost,c)&&near(r.profit,pr)&&r.st===st,k,JSON.stringify(r)); }
check($('badge-sales').textContent==='1','one job still owes');

startScenario('R2','Reports, last month and this month');
E("switchTab('reports')"); const rep=(p,o)=>{ E(`setReportsPeriod('${p}',null)`); if(o)E(`navigateReportsPeriod(${o})`); return Object.fromEntries(['revenue','tax','exp-total','profit','outstanding'].map(k=>[k,money($('r-'+k).textContent)])); };
const a=rep('month',1), b=rep('month',0), all=rep('all',0), is=(r,v)=>Object.entries(v).every(([k,x])=>near(r[k],x));
check(is(a,{revenue:541.26,tax:41.25,'exp-total':150,profit:350.01}),'last month: half of one job, a kept deposit, the first half on the last day',JSON.stringify(a));
check(is(b,{revenue:2387.57,tax:159.09,'exp-total':500,profit:1728.48}),'this month: the refund in the same month cancels out',JSON.stringify(b));
// 41.2508 + 159.0946 = 200.3454: a cent more than the two rounded months
check(is(all,{revenue:2928.83,tax:200.35,'exp-total':650,profit:2078.48}),'all time is the two together',JSON.stringify(all)); check(all.outstanding===541.25,'owed: only the job with a balance');
check(near(E("computeReportsData('month',0).taxableCollected"),200+500+418.48+500+260+50),'taxable sales: nothing from the exempt job',E("computeReportsData('month',0).taxableCollected"));
check($('r-profit').textContent==='$2,078.48','profit is written like the other amounts',$('r-profit').textContent);

startScenario('R3','Printed list and the job page');
w.__printed=''; E('printSalesList()'); const doc=new w.DOMParser().parseFromString(w.__printed,'text/html'), pr=Object.fromEntries([...doc.querySelectorAll('tbody tr')].map(r=>[r.children[1].textContent,[...r.children].map(x=>x.textContent)])), sum=Object.fromEntries([...doc.querySelectorAll('.summary-row')].map(r=>[r.children[0].textContent,money(r.children[1].textContent)]));
check(['refunded','kept','neverpaid'].every(k=>pr[no[k]][7]==='Cancelled'&&pr[no[k]][4]==='—'),'cancelled jobs say so and owe nothing',JSON.stringify(pr[no.kept])); check(near(sum['Total collected'],all.revenue)&&near(sum['Balance outstanding'],541.25),'its totals match Reports',JSON.stringify(sum));
E(`openJobPage('${J.kept}')`); await sleep(40); let t=$('job-page').textContent; check(/Money kept \(before tax\)\$250\.00/.test(t)&&/Profit\$150\.00 \(60%\)/.test(t),'cancelled job page: what it really made',t.match(/Money kept.{0,80}/)?.[0]); E(`openJobPage('${J.halves}')`); await sleep(40); t=$('job-page').textContent; check(/Price \(before tax\)\$400\.00/.test(t)&&/Profit\$300\.00 \(75%\)/.test(t),'a normal one is unchanged');

startScenario('R4','Card fee added at checkout');
E(`setJobMeta('${J.exempt}',{...getJobMeta('${J.exempt}'),payments:[{id:'c1',amount:300,cardFee:8.7,method:'Card (Stripe)',date:'${dt(0,4)}'}]})`); const r2=rep('all',0); check(near(E("computeTopClientsByRevenue(getPeriodRange('all'),5)[0].revenue"),r2.revenue)&&near(E("computeRevenueByLeadSource(getPeriodRange('all'))[0][1]"),r2.revenue),'top clients and lead sources add up to the revenue shown',r2.revenue);
console.log(`\nGROUP R  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',D.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
