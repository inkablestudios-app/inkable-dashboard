// The "Run agent" button (Attention) and the run times (Settings → Data) in a real browser, computer and
// phone, with a stand-in server. Needs only Playwright: node agent-run.cjs [folder for screenshots]
const { chromium }=require('playwright'),fs=require('fs'),path=require('path'),OUT=process.argv[2];
const R=path.join(__dirname,'../../netlify-deploy/'),NOW=new Date('2027-01-04T10:00:00-06:00').getTime(),MIN=6e4;
let bad=0;const ok=(c,w,d='')=>{if(!c)bad++;console.log(c?'  ok  ':'  FAIL',w,c?'':JSON.stringify(d))};
(async()=>{const b=await chromium.launch(),tok=Buffer.from(JSON.stringify({exp:NOW+9e9})).toString('base64url')+'.s';
for(const phone of [0,1]){const tag=phone?'phone: ':'computer: ';
 const c=await b.newContext({viewport:phone?{width:390,height:844}:{width:1280,height:860},deviceScaleFactor:OUT?2:1,isMobile:!!phone,hasTouch:!!phone,timezoneId:'America/Chicago'});await c.clock.setFixedTime(NOW);
 const st={ready:false,why:'setup',schedule:{on:false,times:['08:00','14:30'],days:[0,1,2,3,4,5,6]},last:null,next:null},calls=[];let refuse='',down=false;
 await c.route('**/*',r=>{const q=r.request(),u=new URL(q.url());if(u.host!=='shop.test')return r.abort();
  if(u.pathname==='/themes.js'||/^\/(fonts\/|logo)/.test(u.pathname))return r.fulfill({path:R+u.pathname.slice(1)});if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:fs.readFileSync(R+'index.html','utf8')});
  if(u.pathname==='/api/agent-run'){calls.push([q.method(),q.postDataJSON()]);if(down)return r.fulfill({status:500,json:{error:'Something went wrong.'}});
   if(q.method()==='PUT'){st.schedule=q.postDataJSON();st.next=st.schedule.on&&st.ready?NOW+4.5*60*MIN:null}
   if(q.method()==='POST'){if(refuse){st.last={startedAt:NOW,by:'button',error:refuse};return r.fulfill({status:502,json:{error:refuse,...st}})}st.last={startedAt:NOW,by:'button',url:'https://claude.ai/code/session_1'}}
   return r.fulfill({json:st})}
  return r.fulfill({json:u.pathname==='/api/sync-all'?{clients:[],projects:[],jobMeta:{},pricing:{},notifStates:{},agentNotifications:[]}:u.pathname==='/api/auth'?{configured:true,token:tok}:u.pathname==='/api/agent-key'?{on:true}:{ok:true}})});
 await c.addInitScript(t=>localStorage.setItem('inkable_auth_token',t),tok);
 const p=await c.newPage();p.on('pageerror',e=>ok(0,tag+e.message));await p.goto('http://shop.test/');await p.waitForTimeout(500);
 const sec=()=>p.evaluate(()=>document.querySelector('#attention-body .at-row').innerText.replace(/\s+/g,' ')),shot=async n=>{if(OUT)await p.screenshot({path:path.join(OUT,(phone?'phone-':'computer-')+n+'.png')})},wide=()=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),again=async()=>{await p.evaluate('loadAgentRun()');await p.waitForTimeout(60)},note=()=>p.innerText('#agentTimesNote');
 ok(calls.length===0,tag+'nothing asked until the page is opened',calls);
 await p.evaluate("switchTab('attention')");await p.waitForTimeout(100);ok(calls.length===1&&/Not connected yet.*Netlify/.test(await sec())&&!await p.$('text=Run agent'),tag+'not connected: says why, no button',await sec());
 st.why='test';await again();ok(/live site/.test(await sec()),tag+'on the test address');
 st.ready=true;st.why='';await again();ok(/Ready It only runs when you press/.test(await sec()),tag+'ready',await sec());
 await p.click('text=Run agent');await p.waitForTimeout(100);ok(/Working on your emails Started Today 10:00 AM/.test(await sec())&&await p.isDisabled('.at-acts .btn')&&calls.filter(x=>x[0]==='POST').length===1,tag+'started; can\'t be pressed twice',await sec());await shot('running');
 ok(await p.getAttribute('text=Open in Claude','href')==='https://claude.ai/code/session_1',tag+'link to the run');
 st.last.finishedAt=NOW+6*MIN;st.last.summary='3 drafts, <b>2 questions</b>';await again();ok(/Last run: Today 10:06 AM 3 drafts, <b>2 questions<\/b>/.test(await sec())&&!await p.isDisabled('.at-acts .btn'),tag+'finished, with the agent\'s summary as plain text',await sec());await shot('finished');
 st.last={startedAt:NOW-90*MIN,by:'schedule',url:''};await again();ok(/didn't say it finished/.test(await sec()),tag+'an hour without a word');
 refuse="Claude's limit is reached for now. Try again later.";await p.click('text=Run agent');await p.waitForTimeout(100);let t=await sec();ok(/didn't start/.test(t)&&t.split('limit is reached').length===2,tag+'refused: why, once',t);refuse='';
 down=true;await again();ok(/Can't be checked right now/.test(await sec()),tag+'no connection');await p.click('text=Run agent');await p.waitForTimeout(100);ok(/Something went wrong/.test(await sec()),tag+'the button with no connection');down=false;st.last=null;
 ok(await wide()<=0,tag+'fits the screen');
 // run times
 await p.click('text=Run times');await p.waitForSelector('#agentTimesOn');ok(!await p.isChecked('#agentTimesOn')&&await p.evaluate(()=>[...document.querySelectorAll('#agentTimesBox select')].map(x=>x.selectedOptions[0].text).join())==='8:00 AM,2:30 PM',tag+'the times, off to start');
 await p.check('#agentTimesOn');await p.click('#agentTimesBox >> text=+ Add a time');ok(/Not saved yet/.test(await note()),tag+'says it isn\'t saved');
 await p.selectOption('[aria-label="Run time 1"]','07:30');await p.click('#agentTimesBox >> text=Sun');await p.click('#agentTimesBox >> text=Sat');await p.click('[aria-label="Remove 3:00 PM"]');await p.click('text=Save times');await p.waitForTimeout(100);
 const put=calls.filter(x=>x[0]==='PUT').pop()[1];ok(put.on===true&&put.times.join()==='07:30,14:30'&&put.days.join()==='1,2,3,4,5',tag+'saves what was picked',put);ok(/Next run: Today 2:30 PM/.test(await note()),tag+'and says when it runs next',await note());
 await p.evaluate(()=>document.getElementById('agentTimesBox').scrollIntoView({block:'center'}));await shot('times');ok(await p.evaluate(()=>{const b=document.getElementById('agentTimesBox');return b.scrollWidth<=b.clientWidth}),tag+'the box fits');
 await p.evaluate('closeSettings()');await again();ok(/Next run: Today 2:30 PM/.test(await sec()),tag+'Attention shows the next run',await sec());await c.close()}
await b.close();console.log(bad?bad+' failed':'all passed');process.exit(bad?1:0)})();
