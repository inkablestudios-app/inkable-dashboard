// The Attention page (list, calendar, reminders, old wraps, sales tax, Gmail) in a real browser, with a
// stand-in server and a stand-in Google. Needs only Playwright: node attention.cjs [folder for screenshots]
const { chromium }=require('playwright'),fs=require('fs'),path=require('path'),OUT=process.argv[2];
const R=path.join(__dirname,'../../netlify-deploy/'),DAY=864e5,NOW=new Date('2027-01-04T16:00:00-06:00').getTime();
let bad=0;const ok=(c,w,d='')=>{if(!c)bad++;console.log(c?'  ok  ':'  FAIL',w,c?'':JSON.stringify(d))};
const who=['Oak & Iron Gym','Katy Pet Clinic','Cypress Lawn Care',"Rio's Tacos",'Gulf Coast Couriers'],cl=who.map((n,i)=>({id:'c'+i,name:n,phone:i===4?'(555) 010-0144':'',email:['gym@example.com','vet@example.com','lawn@example.com','','courier@example.com'][i],prefs:{}}));
const J=[['Partial van wrap',2435.63,'done',1217.82,0],['Window graphics',811.88,'prod',405.94,1],['Two truck door decals',378.88,'send',0,2],['Menu board',541.25,'approved',270.63,3],['Transit full wrap',3000,'done',3000,4],['Gift wrapping station sign',100,'done',100,1]];
const projects=J.map((j,i)=>({id:'p'+i,projectNum:''+(1020+i),estNo:'EST-'+(1020+i),name:who[j[4]],clientId:'c'+j[4],savedAt:i===4?'Nov 20, 2024':'Dec 2'+i+', 2026',docType:'estimate',state:{form:{estNo:'EST-'+(1020+i),clientId:'c'+j[4],jobDesc:j[0],notes:'',terms:'',pricerData:JSON.stringify({lines:[{desc:j[0],pricingMode:'flat',flatSubMode:'total',totalPrice:''+Math.round(j[1]/1.0825),qty:'1'}],taxRate:8.25}),estimateSummary:{total:j[1],lineItems:[{desc:j[0],price:j[1]}]}}}}));
const meta=()=>Object.fromEntries(J.map((j,i)=>['p'+i,{status:j[2],statusAt:i===4?new Date('2024-12-10').getTime():NOW-5*DAY,tags:[],payments:j[3]?[{id:'y'+i,amount:j[3],method:'Card',date:i===4?'Dec 10, 2024':'Dec 29, 2026'}]:[],installDate:{1:'2027-01-14',4:'2024-12-12'}[i]||'',deadline:{1:'2027-01-15',2:'2027-01-22'}[i]||'',payMails:i===0?[{id:'invoice',at:NOW-4*DAY}]:[]}]));
// Gmail: [thread, [[message labels, from, days ago]], subject]
const G=[['a1',[[['INBOX'],'Bayou Yoga <yoga@example.com>',3]],'Price for window letters'],
 ['a2',[[['INBOX'],'vet@example.com',4],[['SENT'],'Shop <shop@gmail.com>',2]],'Answered already'],
 ['a3',[[['INBOX','CATEGORY_PROMOTIONS'],'Big Sale <deals@example.com>',1]],'50% off ink'],
 ['a4',[[['INBOX','L1'],'Cypress <LAWN@example.com>',2],[['DRAFT','L1'],'shop@gmail.com',1]],'Truck decals'],
 ['a5',[[['INBOX','L2'],'Supplier <rep@example.com>',1]],'Your order'],
 ['a6',[[['INBOX'],'Bank <no-reply@bank.example>',1]],'Statement ready'],
 ['a7',[[['INBOX'],'Old <old@example.com>',45]],'Long ago'],
 ['a8',[[['INBOX','SENT'],'Shop <shop@gmail.com>',1]],'Practice <img src=x onerror=boom()>'],
 ['18a0000000000001',[[['INBOX'],'Lone Star <movers@example.com>',1]],'Asked by the agent already']];
const thread=([id,ms,subject])=>({id,messages:ms.map(([labelIds,from,d],i)=>({id:id+'m'+i,labelIds,internalDate:''+(NOW-d*DAY),payload:{headers:[{name:'From',value:from},{name:'Subject',value:subject}]}}))});
(async()=>{const b=await chromium.launch();const tok=Buffer.from(JSON.stringify({exp:NOW+9e9})).toString('base64url')+'.s';
for(const phone of [0,1]){const tag=phone?'phone: ':'computer: ';
 const c=await b.newContext({viewport:phone?{width:390,height:844}:{width:1280,height:860},deviceScaleFactor:OUT?2:1,isMobile:!!phone,hasTouch:!!phone,timezoneId:'America/Chicago'});await c.clock.setFixedTime(NOW);
 const srv={pricing:{bizEmail:'shop@gmail.com'},states:{},meta:meta(),posts:[],gmail:'ok',calls:0};
 await c.route('**/*',r=>{const q=r.request(),u=new URL(q.url());
  if(u.host==='accounts.google.com')return r.fulfill({contentType:'text/javascript',body:`window.google={accounts:{oauth2:{initTokenClient:o=>({requestAccessToken:a=>{window.asked={scope:o.scope,...a};setTimeout(()=>o.callback({access_token:'t',expires_in:3600,scope:o.scope}),0)}})}}}`});
  if(u.host==='gmail.googleapis.com'){srv.calls++;const p=u.pathname.split('/me/')[1];if(srv.gmail==='off')return r.fulfill({status:403,json:{error:{message:'Gmail API has not been used in project 1 before or it is disabled.'}}});if(srv.gmail==='gone')return r.fulfill({status:401,json:{}});
   if(p==='profile')return r.fulfill({json:{emailAddress:'shop@gmail.com'}});if(p==='labels')return r.fulfill({json:{labels:[{id:'L1',name:'Estimate'},{id:'L2',name:'Non-estimate'}]}});
   if(p==='threads')return r.fulfill({json:{threads:(u.searchParams.get('labelIds')==='DRAFT'?G.filter(g=>g[0]==='a4'):G).map(g=>({id:g[0]}))}});return r.fulfill({json:thread(G.find(g=>p==='threads/'+g[0]))});}
  if(u.host!=='shop.test')return r.abort();if(u.pathname==='/themes.js'||/^\/(fonts\/|logo)/.test(u.pathname))return r.fulfill({path:R+u.pathname.slice(1)});if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:fs.readFileSync(R+'index.html','utf8')});
  if(q.method()==='POST'&&u.pathname!=='/api/auth'){const x=q.postDataJSON();srv.posts.push([u.pathname,x]);if(x.patch&&u.pathname==='/api/pricing')Object.assign(srv.pricing,x.patch);if(x.states)for(const k in x.states)srv.states[k]={...srv.states[k],...x.states[k]};if(u.pathname==='/api/job-meta')Object.assign(srv.meta[x.projectId],x);return r.fulfill({json:{ok:true}})}
  return r.fulfill({json:u.pathname==='/api/sync-all'?{clients:cl,projects,jobMeta:srv.meta,pricing:srv.pricing,notifStates:srv.states,agentNotifications:[{id:'n1',projectId:'',kind:'question',client:"Lone Star O'Movers",body:'Two trucks?',options:['Yes'],link:'https://mail.google.com/mail/?authuser=shop@gmail.com#all/18a0000000000001',at:NOW-DAY}]}:u.pathname==='/api/auth'?{configured:true,token:tok}:u.pathname==='/api/proof-share'?{exists:true,token:'tk'}:{ok:true}})});
 await c.addInitScript(t=>{localStorage.setItem('inkable_auth_token',t);window.open=u=>{window.opened=u;return {}}},tok);
 const p=await c.newPage();p.on('pageerror',e=>ok(0,tag+e.message));await p.goto('http://shop.test/');await p.waitForTimeout(600);
 const text=()=>p.evaluate(()=>(document.getElementById('cal-head').innerText+' '+document.getElementById('attention-body').innerText).replace(/\s+/g,' ')),badge=()=>p.evaluate(()=>document.getElementById('badge-attention').textContent),shot=async n=>{if(OUT)await p.screenshot({path:path.join(OUT,(phone?'phone-':'computer-')+n+'.png')})};
 const wide=()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 ok(await badge()==='5',tag+'the menu counts what to do (agent, 2 to collect, tax, 1 wrap), not events',await badge());
 ok(!(await p.textContent('#needsFilterPill')).includes('Lone')&&await p.evaluate(()=>projectNeeds().every(n=>n.projectId&&n.type!=='overdue')),tag+'"Needs you" is only project work');
 await p.evaluate("switchTab('attention')");let t=await text();
 ok(/Lone Star O'Movers 1 question from the agent/.test(t)&&/Connect Gmail/.test(t)&&srv.calls===0,tag+'before connecting: the agent\'s question, and nothing asked of Google',t.slice(0,300));
 ok(/\$1,623\.\d\d on 2 jobs/.test(t)&&/Oak & Iron Gym.*invoice sent/i.test(t),tag+'money to collect now',t);
 ok(/October to December 2026 · due Jan 20, in 16 days/.test(t),tag+'quarterly sales tax',t);
 ok(/Gulf Coast Couriers Transit full wrap · Dec 12, 2024 · 2 years old/.test(t)&&!/Gift wrapping/.test(t.split('Wraps to follow up')[1]),tag+'a wrap turned 2, counted from its install; "gift wrapping" isn\'t a wrap',t);
 ok(/Martin Luther King Jr\. Day Monday, January 18, in 14 days/.test(t)&&/Valentine's Day/.test(t)&&!/Easter/.test(t),tag+'events in the next 45 days');
 // Gmail
 await p.click('text=Connect Gmail');await p.waitForTimeout(400);t=await text();const em=t.split('Money to collect')[0];
 ok(await p.evaluate(()=>asked.scope==='https://www.googleapis.com/auth/gmail.metadata'&&asked.login_hint==='shop@gmail.com'),tag+'asks Google only for who, when and the subject');
 ok(/Bayou Yoga Price for window letters · wrote 3 days ago/.test(em)&&/Cypress Lawn Care Draft ready to send/.test(em)&&/Practice <img/.test(em),tag+'unanswered, draft ready, and a practice email',em);
 ok(!/Answered|50% off|Your order|Statement|Long ago|Asked by/.test(em),tag+'leaves out answered, ads, Non-estimate, no-reply, old, and what the agent already asked',em);
 ok(await badge()==='8',tag+'the menu counts them',await badge());await shot('list');ok(await wide()<=0,tag+'list fits the screen',await wide());
 await p.click('.at-row:has-text("Bayou Yoga") >> text=Open email');ok(await p.evaluate(()=>opened==='https://mail.google.com/mail/?authuser=shop%40gmail.com#all/a1'),tag+'opens that email');
 await p.click('.at-row:has-text("Bayou Yoga") >> text=No answer needed');ok(!/Bayou/.test(await text())&&srv.states['mail|a1|a1m0']?.doneAt,tag+'"No answer needed" takes it off on every device');
 srv.gmail='gone';await p.evaluate('checkGmail(true)');await p.waitForTimeout(200);t=await text();ok(/Reconnect Gmail/.test(t)&&/Cypress Lawn Care/.test(t),tag+'after the hour: Reconnect, and the last list stays',t.slice(0,300));
 srv.gmail='off';await p.click('text=Reconnect Gmail');await p.waitForTimeout(300);ok(/Turn on the Gmail API/.test(await text()),tag+'Gmail not turned on at Google: says so, with the link');srv.gmail='ok';
 // money, tax, wrap
 await p.click('.at-row:has-text("Oak & Iron") >> text=Send reminder');await p.waitForTimeout(200);ok(await p.evaluate(()=>!!window.opened)||phone,tag+'payment reminder opens already written');
 await p.evaluate("switchTab('attention')");await p.click('.at-row:has-text("Oak & Iron") >> text=+ Payment');ok(await p.isVisible('#paymentModal'),tag+'+ Payment');await p.keyboard.press('Escape');
 await p.click('text=Open tax report');ok(/Oct.*Dec|Q4/.test(await p.evaluate(()=>getReportsPeriodLabel(currentReportsPeriod,reportsPeriodOffset))),tag+'the tax report opens on the right quarter',await p.evaluate(()=>getReportsPeriodLabel(currentReportsPeriod,reportsPeriodOffset)));
 await p.evaluate("switchTab('attention')");await p.selectOption('.at-select','monthly');ok(/December 2026 · due Jan 20/.test(await text())&&srv.pricing.taxFiling==='monthly',tag+'switch to monthly, right there, saved');await p.selectOption('.at-select','yearly');ok(/ 2026 · due Jan 20/.test(await text()),tag+'yearly');await p.selectOption('.at-select','quarterly');
 await p.click('text=✓ Filed');ok(/Next one is due Apr 20/.test(await text()),tag+'filed: the next one is April 20',await text());
 await p.click('.at-row:has-text("Gulf Coast") >> text=✓ Contacted');ok(!/Gulf Coast/.test(await text())&&srv.states['wrap|p4|2']?.doneAt,tag+'contacted: quiet until it turns 3');
 // reminders
 await p.click('text=+ Add reminder');await p.click('#attActions >> text=Save');ok(await p.isVisible('#attError'),tag+'an empty reminder isn\'t saved');await p.fill('#att-text','Renew <b>insurance</b>');await p.fill('#att-date','2027-01-08');await p.selectOption('#att-repeat','month');await p.click('#attActions >> text=Save');
 ok(/Renew <b>insurance<\/b> Due Jan 8, in 4 days · every month/.test(await text()),tag+'own reminder',await text());await p.click('.at-row:has-text("insurance") >> text=✓ Done');ok(/Later \(1\)/.test(await text()),tag+'done: waits for next month');
 ok(await p.evaluate(()=>{const r=attSaved(ATT_REMINDER)[0];return r.date==='2027-02-08'}),tag+'on Feb 8');
 ok(await p.evaluate(()=>reminderDates({start:'2027-01-31',date:'2027-01-31',repeat:'month'},new Date(2027,0,1),new Date(2027,3,30)).map(dayValue).join()==='2027-01-31,2027-02-28,2027-03-31,2027-04-30'),tag+'the 31st, in shorter months');
 // past wrap
 await p.click('text=+ Add a past wrap');await p.fill('#att-who','Gulf Coast Couriers');await p.press('#att-who','Tab');ok(await p.inputValue('#att-phone')==='(555) 010-0144',tag+'a known client fills in the phone');await p.fill('#att-job','2021 Transit');await p.fill('#att-date','2023-06-01');await shot('wrap-form');await p.click('#attActions >> text=Save');
 ok(/Gulf Coast Couriers 2021 Transit · Jun 1, 2023 · 3 years old/.test(await text())&&/Call/.test(await text()),tag+'past wrap added by hand, with Call',await text());
 // events
 await p.click('text=Choose events');await p.uncheck('input[value=valentine]');await p.click('#attActions >> text=Save');ok(!/Valentine/.test(await text()),tag+'an event switched off');
 // calendar
 await p.click('[data-view=calendar]');await p.waitForTimeout(100);t=await text();ok(/January 2027/.test(t)&&await p.evaluate(()=>calendarItems(new Date(2027,0,1),new Date(2027,0,31)).map(x=>x.kind+dayValue(x.date).slice(8)).sort().join())==='deadline15,deadline22,email02,email03,email03,event01,event18,install14,money04,tax20'.split(',').sort().join(),tag+'January: deadlines, installs, money, emails, tax, events',await p.evaluate(()=>calendarItems(new Date(2027,0,1),new Date(2027,0,31)).map(x=>x.kind+dayValue(x.date).slice(8)).sort().join()));
 await p.click('.cal-cell:has(.cal-num:text-is("15"))');ok(/Friday, January 15.*Katy Pet Clinic: deadline/.test(await text()),tag+'tapping a day lists it',(await text()).slice(-200));await shot('calendar');ok(await wide()<=0,tag+'calendar fits the screen');
 await p.reload();await p.waitForTimeout(700);ok(/January 2027/.test(await text()),tag+'refresh stays on the calendar');
 // days are squares; a full one ends in three dots and its list shows everything
 await p.evaluate(()=>{const ch={},add=(d,n)=>{for(let i=0;i<n;i++)ch['att_r_z'+d+i]={text:'Call client '+(i+1),date:'2027-01-'+d,start:'2027-01-'+d,repeat:''}};add('06',6);add('07',4);add('12',3);saveAttSettings(ch)});
 for(const [w,H] of phone?[[390,844],[320,568]]:[[1280,1180],[820,1180],[1000,700],[1280,620],[1366,650],[1536,730],[1920,950]]){await p.setViewportSize({width:w,height:H});
  const r=await p.evaluate(()=>[...document.querySelectorAll('.cal-cell')].map(c=>{const b=c.getBoundingClientRect(),v=[...c.querySelectorAll('.cal-chip,.cal-more')].filter(x=>x.offsetParent);return {d:c.innerText.trim().split(/\s/)[0],w:b.width,h:b.height,chips:v.filter(x=>x.matches('.cal-chip')).length,dots:v.some(x=>x.matches('.cal-more')),cut:v.some(x=>{const k=x.getBoundingClientRect();return k.bottom>b.bottom+.5||k.right>b.right+.5}),all:c.querySelectorAll('.cal-chip').length,rows:new Set(v.map(x=>Math.round(x.getBoundingClientRect().top/6))).size}}));
  ok(r.every(x=>Math.abs(x.w-x.h)<1.1&&Math.abs(x.w-r[0].w)<1.1&&!x.cut&&x.dots===(x.chips<x.all)),tag+w+' wide: every day is the same square, nothing cut off, dots only when something is hidden',r.filter(x=>x.all));
  ok(r.some(x=>x.all===4&&x.dots),tag+w+' wide: the full day has dots');
  const fit=await p.evaluate(()=>{const b=document.getElementById('attention-body'),g=document.querySelector('.cal-grid').getBoundingClientRect(),n=document.querySelector('.mobile-nav,.bottom-nav');return {over:b.scrollHeight-b.clientHeight,main:document.querySelector('.main').scrollTop,bottom:g.bottom,h:innerHeight,cell:document.querySelector('.cal-cell').offsetWidth}});if(OUT)console.log(w,H,JSON.stringify(fit));
  ok(fit.bottom<=H-(phone?58:0)&&(w<1100||fit.over<=0),tag+w+'x'+H+': the whole month fits without scrolling',fit);}
 await p.setViewportSize(phone?{width:390,height:844}:{width:1536,height:730});
 await p.click('.cal-cell:has(.cal-num:text-is("6")):not(.cal-out)');ok(/Call client 1.*Call client 6/.test(await text()),tag+'tapping the full day lists all 6');await p.evaluate(()=>document.querySelectorAll('#tab-attention,#tab-attention *,main,html').forEach(x=>x.scrollTop=0));await p.mouse.move(5,5);await shot('calendar-full');
 await p.click('[aria-label="Month after"]');ok(/February 2027/.test(await text())&&await p.evaluate(()=>/Renew <b>/.test([...document.querySelectorAll('.cal-chip')].map(x=>x.textContent).join())),tag+'next month, with the repeated reminder');
 // deadline on the job
 await p.evaluate("openJobPage('p3')");await p.fill('#jp-deadline','2027-02-10');await p.dispatchEvent('#jp-deadline','change');ok(srv.posts.some(([u,x])=>u==='/api/job-meta'&&x.deadline==='2027-02-10'&&!('notes' in x)),tag+'a job\'s deadline saves on its own');
 await p.click('#job-page button[onclick="closeJobPage()"]');ok(await p.evaluate(()=>document.getElementById('tab-attention').classList.contains('active')),tag+'Back returns to Attention');
 await p.evaluate("setAttView('list')");await p.evaluate("closeNotifDropdown();toggleNotifDropdown()");ok(/ATTENTION[\s\S]*Oak & Iron/i.test(await p.innerText('#notifDropdown')),tag+'the bell keeps late payments, under Attention');await c.close()}
await b.close();console.log(bad?bad+' failed':'all passed');process.exit(bad?1:0)})();
