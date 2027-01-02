// Notifications: one list shared by two devices, on the bell and on each
// project; the agent asks, the owner answers, the agent reads the answer.
import * as L from './pass-lib.mjs';
const {check,sleep,startScenario,R}=L;
const S=await L.bootServer(); const D=await L.bootDashboard(S), D2=await L.bootDashboard(S); const {E,d,$}=D;
const DAY=864e5, items=()=>[...d.querySelectorAll('#lineItemsContainer .line-item')];
E("addClient({name:'O\\'Hara <i>Pools</i>',email:'pools@example.com'})"); await sleep(40); const cid=E('getClients()[0].id');
async function job(price){ const n=E('nextProjectNum()'); E(`openPricer(${n},'${cid}')`); await sleep(15); L.fillItem(D,items()[0],{desc:'Sign',mode:'flat',price}); L.fillJob(D,{setupMins:0}); E('recalc()'); $('pricerSaveBtn').click(); await sleep(90); E('closePricer()'); return E('getProjects()').find(p=>Number(p.projectNum)===Number(n)); }
const meta=(id,m)=>E(`setJobMeta('${id}',{...getJobMeta('${id}'),...${JSON.stringify(m)}})`);
const setAt=(id,status,days)=>S.pg.query('INSERT INTO job_meta (project_id,status,status_at) VALUES ($1,$2,$3) ON CONFLICT (project_id) DO UPDATE SET status=$2,status_at=$3',[id,status,Date.now()-days*DAY]);
// recentPushes: this device's own saves are re-applied for two minutes, which would undo the dates set by hand below
const sync=async X=>{ X.E('recentPushes=[]'); await X.E('pullFromServerOnLoad()'); await sleep(40); };
const N=X=>JSON.parse(X.E('JSON.stringify(notifs)'));
const need=(X,id,type)=>N(X).needs.filter(n=>n.projectId===id&&(!type||n.type===type));
const toasts=X=>[...X.d.querySelectorAll('.toast')].map(t=>t.textContent.replace(/\s+/g,' ').trim());
E("localStorage.setItem(PRICING_KEY,JSON.stringify({...getPricingData(),lastBackupAt:Date.now()}))"); await S.route('/api/pricing',{method:'POST',body:JSON.stringify({patch:{lastBackupAt:Date.now()}})});
const a=await job(200), b=await job(300); await sync(D); await sync(D2);
await S.route('/api/agent-key',{method:'POST'}).then(async r=>{ globalThis.key=(await r.json()).key; });
const ag=async(method,path,body,k=globalThis.key)=>{ const r=await S.route('/api/agent'+path,{method,headers:{Authorization:'Bearer '+k},body:body&&JSON.stringify(body)}); return {http:r.status,...(await r.json())}; };

startScenario('N1','Agent asks, owner answers, agent reads it');
check((await ag('POST','',{action:'notify',requestId:'m1-area',kind:'question',text:'x'},'nope')).http===401,'no key: refused');
const q={action:'notify',requestId:'m1-area',kind:'question',client:'Jordan <b>X</b>',text:'San Antonio. Take it <img src=x onerror=alert(1)> or pass?',options:["Take 'it'",'Pass'],link:'https://mail.google.com/mail/#all/1'};
const r1=await ag('POST','',q), r2=await ag('POST','',q); check(r1.http===201&&r2.http===200&&r1.id===r2.id&&r2.alreadyExisted,'asking twice makes one question',JSON.stringify(r2));
check((await ag('POST','',{...q,requestId:'m1-link',link:'https://evil.example/'})).http===400&&(await ag('POST','',{...q,requestId:'m1-link',link:'javascript:alert(1)'})).http===400,'only Gmail links');
check((await ag('POST','',{...q,requestId:'m1-kind',kind:'zz'})).http===400&&(await ag('POST','',{...q,requestId:'m1-none',estNo:'EST-9'})).http===404,'bad kind or unknown job refused');
const r3=await ag('POST','',{action:'notify',requestId:'m2-disc',kind:'question',estNo:a.estNo,text:'Discount?',options:['No']}); check(r3.estNo===a.estNo,'tied to its job');
await sync(D); await sync(D2);
check(N(D).needs.length===2&&N(D2).needs.length===2,'both devices show both',N(D).needs.length);
check(toasts(D).length===0&&$('notifBadge').style.display==='none','two questions came in: no pop-up, no number on the bell',JSON.stringify(toasts(D)));
E('toggleNotifDropdown()'); let dd=$('notifDropdown'); check(dd.style.display==='block'&&!dd.querySelector('.nt-row')&&/Nothing new/.test(dd.textContent),'the bell lists no questions');
check(!/San Antonio|Pass|Discount/.test(dd.textContent)&&!dd.querySelector('.nt-input,[data-i]')&&!toasts(D).some(t=>/San Antonio|Discount/.test(t)),'no question or answer in the bell or the pop-up',dd.textContent);
E("closeNotifDropdown();showNeedsYou()"); const PL=$('projects-list'); check(PL.querySelectorAll('.job-row').length===1&&!/Jordan|San Antonio|Pass|Discount/.test(PL.textContent)&&!PL.querySelector('.nt-input,[data-i],.nt-card'),'"Needs you": only the project, no question',PL.textContent.replace(/\s+/g,' ')); E("switchTab('attention')"); const AT=$('attention-body'); check(AT.textContent.includes('Jordan <b>X</b>')&&!/San Antonio|Pass|Discount/.test(AT.textContent),'the client with no estimate is on the Attention page, no question');
check(!AT.querySelector('img,.at-who b'),'client text shown as plain text'); [...AT.querySelectorAll('.at-row')].find(x=>x.textContent.includes('Jordan')).click(); let jp=$('job-page'); const opts=[...jp.querySelectorAll('[data-i]')]; check(E('jobPageVisible()')&&!jp.querySelector('img')&&jp.textContent.includes('San Antonio')&&opts.length===2&&opts[0].textContent==="Take 'it'",'no project yet: opens the client\'s own page with the answers'); opts[0].click(); await sleep(60);
check(E('jobPageVisible()')&&/You answered: "Take 'it'"/.test(jp.textContent),'answered: still there, in its history'); E("closeJobPage()"); E("setStatusFilter('all',document.querySelector('.filter-pill[data-status=all]'))");
check(N(D).needs.length===1,'answered: gone from "Needs you"'); check((await ag('GET','?notifications=open')).notifications.length===1,'one still open for the agent');
let ans=(await ag('GET','?notifications=answered')).notifications; check(ans.length===1&&ans[0].answer==="Take 'it'",'agent gets the answer',JSON.stringify(ans));
await sync(D2); check(N(D2).needs.length===1&&N(D2).history.some(n=>n.answer==="Take 'it'"),'other device: answered, in the history');
D2.E("toggleNotifDropdown();notifView='history';renderNotificationBell()"); { const h=D2.$('notifDropdown'); check(h.querySelectorAll('.nt-row').length===1&&!/San Antonio|Take 'it'/.test(h.textContent),'bell history: who, not what',h.textContent); h.querySelector('.nt-row').click(); }
check(D2.d.querySelector('#job-page details').open,'History opens the page with the old ones unfolded'); const ch=[...D2.d.querySelectorAll('#job-page .nt-card button')].find(x=>x.textContent==='Change'); ch.click();
const box=D2.d.querySelector('#job-page .nt-input'); check(box&&box.value==="Take 'it'",'Change opens it with the old answer'); box.value='Pass'; box.dispatchEvent(new D2.w.Event('input',{bubbles:true})); box.closest('.nt-type').querySelector('button').click(); await sleep(60);
ans=(await ag('GET','?notifications=answered')).notifications; check(ans[0].answer==='Pass','answer changed before the agent read it');
await ag('POST','',{action:'answers-read',ids:[ans[0].id]}); check((await ag('GET','?notifications=answered')).notifications.length===0,'read: not given again');
await S.route('/api/notifications',{method:'POST',body:JSON.stringify({states:{['ag|'+ans[0].id]:{answer:'Late'}}})}); await sync(D2);
check(N(D2).history.find(n=>n.key==='ag|'+ans[0].id).answer==='Pass'&&N(D2).history.find(n=>n.key==='ag|'+ans[0].id).agentSeen,'too late to change once the agent read it');

startScenario('N2','On the project itself');
E("switchTab('projects')"); const pills=()=>[...d.querySelectorAll('#projects-list .nt-dot')]; check(pills().length===1&&pills()[0].closest('.job-row').textContent.includes(a.estNo)&&pills()[0].classList.contains('nt-need'),'only the project that has something shows an orange dot');
check(!$('projects-list').textContent.includes('Discount?'),'no details on the list'); pills()[0].click(); check(E('jobPageVisible()')&&$('job-page').textContent.includes('Discount?'),'the details are inside the project');
const inp=d.querySelector('#job-page .nt-input'); inp.value='5% off'; inp.dispatchEvent(new D.w.Event('input',{bubbles:true})); await sync(D); check(d.querySelector('#job-page .nt-input').value==='5% off','a sync keeps what is being typed'); E('closeJobPage()');
E('showNeedsYou()'); check(d.querySelectorAll('#projects-list .job-row').length===1,'"Needs you" shows only that project');
E(`openJobPage('${a.id}')`); d.querySelector('#job-page .nt-type button').click(); await sleep(60); E("switchTab('projects')"); check(pills().length===0,'answered: the dot is gone'); check((await ag('GET','?notifications=answered')).notifications[0].answer==='5% off','typed answer reaches the agent');
E("setStatusFilter('all',document.querySelector('.filter-pill[data-status=all]'))");

startScenario('N2b','"I\'ll reply myself"');
const r7=await ag('POST','',{action:'notify',requestId:'m7-own',kind:'question',estNo:a.estNo,text:'Unhappy client. What do I say?',link:'https://mail.google.com/mail/#all/7'}); await sync(D);
let opened=''; const openWas=D.w.open; D.w.open=u=>{ opened=u; }; E(`openJobPage('${a.id}')`); const mine=[...$('job-page').querySelectorAll('.nt-acts button')].find(x=>/I'll reply myself/.test(x.textContent)); mine.click(); await sleep(60); D.w.open=openWas;
check(opened==='https://mail.google.com/mail/#all/7','opens the email'); check(need(D,a.id).length===0&&/replying to this one yourself/.test($('job-page').textContent),'question closed, kept in the history');
const own=(await ag('GET','?notifications=answered')).notifications; check(own.find(x=>x.id===r7.id).ownerReplies===true&&own.filter(x=>x.ownerReplies).length===1,'agent is told not to draft, for that one only',JSON.stringify(own)); E('closeJobPage()');

{ const w1=await ag('POST','',{action:'notify',requestId:'m8-word',kind:'question',text:'Asks for a price break on the second van. What should I tell them?'}), w2=await ag('POST','',{action:'notify',requestId:'m9-word',kind:'question',text:'Asks how should we install it. Take it or pass?'});
check(w1.text==='Asks for a price break on the second van.'&&w2.text==='Asks how should we install it. Take it or pass?','no "What should I tell them?" at the end',w1.text+' / '+w2.text); await ag('POST','',{action:'close-notification',ids:[w1.id,w2.id]}); }

startScenario('N2c','Email links: the Gmail app on an iPhone, the website everywhere else');
{ const L1='https://mail.google.com/mail/?authuser=shop@example.com#all/thread-f:1680824554956144130', g=l=>E('gmailAppLink('+JSON.stringify(l)+')');
check(g(L1)==='','computer: website'); const ua=v=>Object.defineProperty(D.w.navigator,'userAgent',{value:v,configurable:true}), was=D.w.navigator.userAgent;
ua('Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile'); check(g(L1)==='','Android: website link (the phone hands it over itself)');
ua('Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) Safari');
const want='googlegmail://conversation/?conversationID=thread-f:1680824554956144130&account=shop@example.com'; check(g(L1)===want,'iPhone: the app, that conversation',g(L1));
check(g('https://mail.google.com/mail/?authuser=shop%40example.com#inbox/17537d06ffea3e02')===want,'16-character id is converted',g('https://mail.google.com/mail/?authuser=shop%40example.com#inbox/17537d06ffea3e02'));
check(g(L1+'|msg-f:1680824554956144131')===want,'link to one message: its conversation');
check(g('https://mail.google.com/mail/u/0/#all/17537d06ffea3e02')===''&&g('https://mail.google.com/mail/?authuser=shop@example.com#inbox')===''&&g('nonsense')===''&&g('https://mail.google.com/mail/?authuser=shop@example.com#inbox/FMfcgzQXabcdefgh')==='','no account or no conversation: website');
const r8=await ag('POST','',{action:'notify',requestId:'m10-ip',kind:'question',estNo:a.estNo,text:'Wants a banner.',link:L1}); await sync(D); E(`openJobPage('${a.id}')`);
const as=[...$('job-page').querySelectorAll('.nt-card a')]; check(as.length>=2&&as[0].getAttribute('href')===want&&as[1].getAttribute('href')===L1,'app link first, website next to it',as.map(x=>x.outerHTML).join());
const touch=n=>Object.defineProperty(D.w.navigator,'maxTouchPoints',{value:n,configurable:true}), MAC='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/27.2 Safari/605.1.15';
ua(MAC); touch(5); check(g(L1)===want,'iPad calling itself a Mac: the app'); touch(0); check(g(L1)==='','real Mac: website');
ua('Mozilla/5.0 (iPad; CPU OS 27_2 like Mac OS X) CriOS/140'); touch(5); check(g(L1)===want,'iPad (Chrome or mobile site): the app');
ua('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140'); touch(10); check(g(L1)==='','Windows touch-screen computer: website'); touch(0);
ua(was); E('renderJobPage()'); const pc=[...$('job-page').querySelectorAll('.nt-card a')]; check(pc.some(x=>x.getAttribute('href')===L1&&/Open email/.test(x.textContent))&&!pc.some(x=>/^googlegmail/.test(x.getAttribute('href'))),'computer: one website link'); E('closeJobPage()'); await ag('POST','',{action:'close-notification',id:r8.id}); await sync(D); }

startScenario('N2d','One email, one notification');
{ const L=id=>'https://mail.google.com/mail/?authuser=shop@example.com#all/thread-f:'+id, Q=(k,x)=>ag('POST','',{action:'notify',requestId:'onemail-'+k,kind:'question',text:'Q-'+k,options:['Yes'],...x}); await sync(D); d.querySelectorAll('.toast').forEach(t=>t.remove());
const count=()=>N(D).groups.length, was=count(), bell0=Number($('notifBadge').textContent||0), badge=()=>Number($('notifBadge').textContent||0);
const e1={estNo:a.estNo,link:L('1880000000000000001')}, m1=await Q('a',e1); await Q('b',e1); await Q('c',e1); await ag('POST','',{action:'notify',requestId:'one-n',kind:'news',text:'Price check done',...e1}); await sync(D);
check(count()===was+1&&badge()===bell0,'3 questions and an update from one email (older ones, by link): 1, and none on the bell',count()+' '+badge()); check(toasts(D).length===0,'no pop-up',JSON.stringify(toasts(D)));
await Q('d',{...e1,emailId:'msg2'}); await Q('e',{...e1,emailId:'msg2'}); await sync(D); check(count()===was+2,'a second email in the same conversation: 2');
await Q('f',{...e1,emailId:'msg2'}); await sync(D); check(count()===was+2&&toasts(D).length===0,'one more question from it: same notification');
E('closeNotifDropdown();toggleNotifDropdown()'); const rows=[...$('notifDropdown').querySelectorAll('.nt-row')].filter(x=>x.textContent.includes(a.estNo)); check(!rows.length,'bell: none of it',rows.map(x=>x.textContent).join('|')); E('closeNotifDropdown()');
{ const td=await ag('POST','',{action:'notify',requestId:'todo-alone',kind:'todo',estNo:a.estNo,text:'Needs a layout'}); await sync(D); check(badge()===bell0+1&&toasts(D).length===1&&/1 to-do/.test(toasts(D)[0]),'a to-do still shows on the bell and pops up',JSON.stringify(toasts(D))); await ag('POST','',{action:'close-notification',id:td.id}); await sync(D); }
E(`openJobPage('${a.id}',{show:'notifs'})`); const jp=$('job-page'), gs=()=>[...jp.querySelectorAll('.nt-group')]; check(gs().length===2&&gs().every(g=>g.querySelectorAll('.nt-input').length===3&&g.querySelectorAll('a').length===1),'inside: each question has its own answer, the email link once');
const yes=()=>[...jp.querySelectorAll('.nt-card')].filter(x=>/Q-[abc]/.test(x.textContent)&&x.querySelector('[data-i]')); yes()[0].querySelector('[data-i]').click(); await sleep(60); check(yes().length===2&&count()===was+2,'one answered: the notification stays'); yes()[0].querySelector('[data-i]').click(); await sleep(60); yes()[0].querySelector('[data-i]').click(); await sleep(60); check(yes().length===0&&count()===was+1,'all three answered: gone');
check((await ag('GET','?notifications=answered')).notifications.filter(x=>/^Q-[abc]$/.test(x.text)&&x.answer==='Yes').length===3,'the agent gets all three answers'); E('closeJobPage()');
const c1={client:'Casey New',emailId:'msg3'}; const x1=await Q('g',c1); await Q('h',c1); await Q('i',{client:'casey new',emailId:'msg4'}); await sync(D); check(count()===was+3,'no estimate yet: two emails, 2 more'); E("switchTab('attention')"); check([...$('attention-body').querySelectorAll('.at-row')].filter(x=>/casey new/i.test(x.textContent)).length===1,'one row for that client');
const mv=await Q('g',{...c1,estNo:b.estNo}); await sync(D); check(mv.id===x1.id&&mv.estNo===b.estNo&&need(D,b.id).some(n=>n.text==='Q-g'),'sent again with the new estimate: moves into the project');
E("setStatusFilter('all',document.querySelector('.filter-pill[data-status=all]'))"); await S.pg.query("UPDATE notifications SET closed_at=NOW() WHERE body LIKE 'Q-%' OR body='Price check done'"); await sync(D); }

startScenario('N3','Reminders: 3 days, snooze, hold, late payment');
await setAt(b.id,'awaiting',2); await sync(D); check(need(D,b.id).length===0,'proof waiting 2 days: nothing');
await setAt(b.id,'awaiting',4); await sync(D); check(need(D,b.id,'proof').length===1,'4 days: reminder');
E(`openJobPage('${b.id}')`); [...$('job-page').querySelectorAll('.nt-acts button')].find(x=>/Remind me/.test(x.textContent)).click(); await sleep(60); check(need(D,b.id).length===0,'snoozed'); E('closeJobPage()');
await sync(D2); check(need(D2,b.id).length===0,'snoozed on the other device too');
await S.pg.query("UPDATE notif_state SET snooze_until=1"); await sync(D2); check(need(D2,b.id).length===1,'comes back when the snooze ends');
await S.pg.query("UPDATE job_meta SET tags='[\"hold\"]'::jsonb WHERE project_id=$1",[b.id]); await sync(D2); check(need(D2,b.id).length===0,'On Hold: left alone');
await S.pg.query("UPDATE job_meta SET tags='[]'::jsonb WHERE project_id=$1",[b.id]);
await S.pg.query("UPDATE projects SET saved_at=$1",[new Date(Date.now()-30*DAY).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})]);
await setAt(b.id,'art',2); await sync(D); check(need(D,b.id).length===0,'artwork: counted from the status change, not from the estimate'); await setAt(b.id,'art',3); await sync(D); check(need(D,b.id,'art').length===1,'artwork missing 3 days');
await setAt(b.id,'approved',9); await sync(D); check(need(D,b.id).length===0,'approved, not made yet: balance is not late');
await setAt(b.id,'done',2); await S.pg.query("UPDATE projects SET saved_at=$1 WHERE id=$2",[new Date(Date.now()-5*DAY).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}),b.id]); await sync(D); check(need(D,b.id).length===0,'done 2 days ago, unpaid: not yet');
await setAt(b.id,'done',3); await sync(D); check(need(D,b.id,'overdue').length===1,'done 3 days ago, unpaid: late'); E('showNeedsYou()'); check(!$('projects-list').textContent.includes(b.estNo),'a late payment isn\'t in "Needs you"'); E("switchTab('attention')"); check($('attention-body').textContent.includes(b.estNo),'it\'s on the Attention page'); E("switchTab('projects')"); E("setStatusFilter('all',document.querySelector('.filter-pill[data-status=all]'))");

startScenario('N4','News: read once, kept in the history');
d.querySelectorAll('.toast').forEach(t=>t.remove());
const pay=(sid,ago)=>JSON.stringify([{id:'pmt_'+(Date.now()-ago*DAY)+'_1',amount:100,method:'Card (Stripe)',date:'Dec 1, 2026',stripeSessionId:sid}]);
await setAt(a.id,'prep',0); await S.pg.query('UPDATE job_meta SET payments=$2::jsonb WHERE project_id=$1',[a.id,pay('cs_n',0)]); await sync(D); await sync(D2);
check(pills().some(x=>!x.classList.contains('nt-need')&&x.closest('.job-row').textContent.includes(a.estNo)),'news only: blue dot'); check(N(D).news.length===1&&/Paid \$100\.00 by card/.test(N(D).news[0].text),'payment is news',JSON.stringify(N(D).news)); check(toasts(D).length===1&&/O'Hara <i>Pools<\/i>/.test(toasts(D)[0]),'one pop-up, name as text',JSON.stringify(toasts(D)));
await sync(D); check(toasts(D).length===1,'announced once');
E('toggleNotifDropdown();toggleNotifDropdown()'); E('closeNotifDropdown();toggleNotifDropdown()'); [...$('notifDropdown').querySelectorAll('.nt-row')].at(-1).click(); await sleep(60); check(E('jobPageVisible()')&&N(D).news.length===0&&N(D).history.some(n=>n.type==='pay'),'opening it: job opens, read, kept in the history'); check(/Paid \$100/.test([...$('job-page').querySelectorAll('.nt-panel>.nt-card')].map(x=>x.textContent).join()),'still on top while that job is open'); E('closeJobPage()');
await sync(D2); check(N(D2).news.length===0,'read on the other device too');
await S.pg.query('UPDATE job_meta SET payments=$2::jsonb WHERE project_id=$1',[a.id,pay('cs_old',20)]); await sync(D); check(N(D).news.length===0&&N(D).history.some(n=>n.key==='pay|cs_old'),'20-day-old payment never counts as new');
await S.pg.query("INSERT INTO proof_shares (token,project_id,response,response_note,response_at) VALUES ('tkn',$1,'changes','Bigger <u>logo</u>',NOW()) ON CONFLICT (project_id) DO UPDATE SET response='changes',response_note='Bigger <u>logo</u>',response_at=NOW()",[a.id]); await setAt(a.id,'revision',0); await sync(D);
check(need(D,a.id,'changes').length===1&&!d.querySelector('#projects-list u'),'changes requested needs you'); meta(a.id,{status:'proof'}); E('refreshReminders()'); check(need(D,a.id,'changes').length===0,'clears when the status moves on');

startScenario('N5','Offline, and the agent takes one back');
const r5=await ag('POST','',{action:'notify',requestId:'m5-todo',kind:'todo',estNo:a.estNo,text:'Needs a layout'}); await sync(D); await sync(D2);
D.w.fetch=async()=>{ throw new Error('offline'); }; E(`saveNotifStates({'ag|${r5.id}':{doneAt:Date.now()}})`); E("saveNotifStates({'x|1':{readAt:5}})"); await sleep(40); check(need(D,a.id,'todo').length===0,'done while offline: gone here');
D.w.fetch=S.route; await sync(D); check(need(D,a.id,'todo').length===0&&(await S.pg.query('SELECT COUNT(*) n FROM notif_state WHERE key IN ($1,$2)',['ag|'+r5.id,'x|1'])).rows[0].n==2,'both changes delivered when back online'); await sync(D2); check(need(D2,a.id,'todo').length===0,'and gone on the other device');
const r6=await ag('POST','',{action:'notify',requestId:'m6-q',kind:'question',text:'Old?'}); await ag('POST','',{action:'close-notification',id:r6.id}); await sync(D); check(!N(D).needs.some(n=>n.key==='ag|'+r6.id),'withdrawn question is gone');
await S.route('/api/projects?id='+a.id,{method:'DELETE'}); await sync(D); check(!N(D).needs.concat(N(D).news,N(D).history).some(n=>n.projectId===a.id||n.text==='Discount?'),'deleting a job removes its notifications');
for(let i=0;i<130;i++)await ag('POST','',{action:'notify',requestId:'flood-'+i,kind:'todo',text:'t'+i}); check((await S.pg.query("SELECT COUNT(*) n FROM notifications WHERE id<>'x' AND body LIKE 't%'")).rows[0].n<=100,'at most 100 open at once'); await sync(D);
E('toggleNotifDropdown()'); if($('notifDropdown').style.display!=='block')E('toggleNotifDropdown()'); check($('notifDropdown').querySelectorAll('.nt-row').length<=7,'the bell stays short',$('notifDropdown').querySelectorAll('.nt-row').length);

startScenario('N6','Backup reminder: in the bell only, as often as Settings → Data says');
{ await S.pg.query("UPDATE notifications SET closed_at=NOW() WHERE closed_at IS NULL"); await sync(D); await sync(D2);
const back=async n=>{ await S.route('/api/pricing',{method:'POST',body:JSON.stringify({patch:{lastBackupAt:n===null?0:Date.now()-n*DAY}})}); await sync(D); await sync(D2); }, due=X=>N(X).general.length, badge=()=>Number($('notifBadge').textContent||0), set=async v=>{ E('openSettings()'); $('xs-backupEveryDays').value=String(v); E('saveSettings();closeSettings()'); await sleep(60); };
await S.route('/api/pricing',{method:'POST',body:JSON.stringify({patch:{backupReminderDays:30}})}); // the old setting no longer counts
await back(6); const bell=badge(), pill=$('needsFilterPill').textContent; check(due(D)===0,'6 days: nothing'); await back(7); check(due(D)===1&&due(D2)===1,'7 days: due (weekly to start with), on both devices');
check(badge()===bell+1,'counted on the bell'); check($('needsFilterPill').textContent===pill&&!N(D).needs.some(n=>n.type==='backup'),'not counted in "Needs you"',$('needsFilterPill').textContent);
E('showNeedsYou()'); check(!/backup/i.test($('projects-list').textContent),'not in the Projects list'); E("setStatusFilter('all',document.querySelector('.filter-pill[data-status=all]'))");
E('closeNotifDropdown();toggleNotifDropdown()'); const row=[...$('notifDropdown').querySelectorAll('.nt-row')].find(x=>/Last backup was 7 days ago/.test(x.textContent)); check(!!row,'in the bell'); row.click(); check($('settingsOverlay').classList.contains('open')&&$('stab-data').classList.contains('active')&&$('stab-data').contains($('xs-backupEveryDays')),'tapping it opens Settings → Data, with the choice there'); E('closeSettings()');
check([...$('xs-backupEveryDays').options].map(o=>o.value).join()==='7,14,30,90,0'&&$('xs-backupEveryDays').value==='7','choices, starting at every week');
await set(14); check(due(D)===0&&badge()===bell,'every 2 weeks: gone at once'); await sync(D2); check(due(D2)===0,'and on the other device'); await back(14); check(due(D)===1,'14 days: due');
await set(0); await back(null); check(due(D)===0,'never: nothing, even with no backup'); await set(30); check(due(D)===1&&/haven't downloaded/.test(N(D).general[0].text),'no backup yet: due');
D.w.downloadBlob=()=>{}; E('openSettings();exportAllData()'); await sleep(60); check(due(D)===0&&/Last backup: \w{3} \d/.test($('backupSummary').textContent),'downloading one clears it',$('backupSummary').textContent); E('closeSettings()'); await sync(D2); check(due(D2)===0,'on the other device too'); }
console.log(`\nNOTIFICATIONS  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); console.log('errors',D.errs.slice(0,3),D2.errs.slice(0,3),S.serverLog.slice(0,3)); process.exit();
