// On a computer the emails open in Gmail, already written; phones use their email app.
import * as L from './pass-lib.mjs'; const {check,sleep,startScenario,R}=L;
const S=await L.bootServer(), D=await L.bootDashboard(S), {E,d,w,$}=D;
E("addClient({name:'Mail & Co',email:'pat+x@example.com'})"); await sleep(40); const cid=E('getClients()[0].id');
E(`openPricer(600,'${cid}')`); await sleep(15); L.fillItem(D,d.querySelector('.line-item'),{desc:'Sign',mode:'flat',price:400,cost:0}); E('recalc()'); $('pricerSaveBtn').click(); await sleep(120); E('closePricer()');
const id=E("getProjects().find(p=>p.estNo.endsWith('600')).id"); const ua=v=>Object.defineProperty(w.navigator,'userAgent',{value:v,configurable:true});
E(`setJobMeta('${id}',{...getJobMeta('${id}'),status:'prod'})`); E(`openJobPage('${id}')`); await sleep(40); await E(`getOrCreateClientLink('${id}')`); await sleep(60);
const link=()=>[...$('clientLinkSection-'+id).querySelectorAll('a')].find(a=>/Final invoice/.test(a.textContent));
startScenario('W1','Computer');
ua('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140'); E('renderJobPage()'); await sleep(30);
const u=new URL(link().href), q=k=>u.searchParams.get(k), m=E(`buildJobEmail('${id}','invoice',clientLinkUrl(clientLinkCache['${id}']))`);
check(u.origin==='https://mail.google.com'&&q('view')==='cm'&&link().target==='_blank','a new Gmail message in a new tab',u.href.slice(0,80)); check(q('to')==='pat+x@example.com'&&q('su')===m.subject&&q('body')===m.body&&/proof\.html\?token=/.test(q('body')),'to, subject and the whole text',q('to')); check(q('authuser')==='inkablestudios@gmail.com',"from the shop's account",q('authuser')); check(u.href.length<4000,'short enough',u.href.length);
const plain=[...$('job-page').querySelectorAll('a')].find(a=>/pat\+x@/.test(a.textContent)); check(new URL(plain.href).searchParams.get('to')==='pat+x@example.com',"the client's address too",plain.href);
let opened=''; w.open=x=>{ opened=x; return null; }; link().dispatchEvent(new w.Event('click',{cancelable:true})); await sleep(40); check(/ready in Gmail/.test(d.body.textContent)&&E(`payMailState(getJobMeta('${id}')).invoiceAt`)>0,'says so, and the date is filled in');
check(/For your project,/.test(E(`buildClientLinkEmail('${id}','x').body`)),'no job description: "your project", not the client\'s name');
startScenario('W2','Phone and the switch');
ua('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)'); E('renderJobPage()'); await sleep(30); check(link()===undefined||/^mailto:/.test(link().href),'iPhone: its email app'); check([...$('clientLinkSection-'+id).querySelectorAll('a[href^="mailto:"]')].length>0,'as before');
ua('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140'); E('openSettings()'); $('xs-mailWith').value='app'; E('saveSettings()'); await sleep(30); E('closeSettings()'); E('renderJobPage()'); await sleep(30); check([...$('clientLinkSection-'+id).querySelectorAll('a[href^="mailto:"]')].length>0,"Settings: the computer's email app");
console.log(`\nGROUP W  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',D.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
