// Starting the email agent from the app: the button, the run times, and the timer. Needs a stand-in
// @netlify/blobs in node_modules (see README) and REAL_AUTH=1 with the real _shared/auth.js.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
process.env.AUTH_JWT_SECRET='test-secret';
import * as L from './pass-lib.mjs';
const {check,startScenario,R}=L, S=await L.bootServer(), B=globalThis.__blobs, timer=(await import('./agent-timer.js')).default;
const {makeToken,passwordStamp}=await import('./_shared/auth.js'), run=await import('./_shared/agent-run.js');
await S.pg.query("INSERT INTO app_auth (id,password_hash,password_salt) VALUES (1,'h','s')");
const login=(pw='h',exp=Date.now()+1e6)=>'Bearer '+makeToken({exp,pw:passwordStamp(pw)});
const call=async(method,body,auth=login())=>{ const r=await S.route('/api/agent-run',{method,headers:{Authorization:auth},body:body===undefined?undefined:JSON.stringify(body)}); return {status:r.status,...(await r.json())}; };
// a stand-in Claude
const sent=[]; let claude=()=>new Response(JSON.stringify({type:'routine_fire',claude_code_session_url:'https://claude.ai/code/session_01X'}));
globalThis.fetch=async(url,o)=>{ sent.push({url:String(url),...o}); return claude(); };
// a clock that can be set
const RealDate=Date; let now=null; globalThis.Date=class extends RealDate{ constructor(...a){ a.length?super(...a):super(Date.now()); } static now(){ return now??RealDate.now(); } };
const at=s=>{ now=new RealDate(s).getTime(); }, store=()=>B['agent-run-production']||{}, last=()=>JSON.parse(store().last||'null');
const URL_OK='https://api.anthropic.com/v1/claude_code/routines/trig_01AB/fire';

startScenario('R1','Who may do what','run');
at('2027-01-04T15:00:00Z');
check((await call('GET',undefined,'')).status===401&&(await call('POST',undefined,'Bearer x.y')).status===401,'no login: refused');
check((await call('GET',undefined,login('h',now-1))).status===401,'an old login: refused');
check((await call('POST',undefined,login('old'))).status===401&&(await call('PUT',{on:false,times:[],days:[]},login('old'))).status===401,'a login from before a password change can\'t start it or change the times');
{ const q=S.pg.query.bind(S.pg); let asked=0; S.pg.query=(...a)=>{ asked++; return q(...a); }; await call('GET'); S.pg.query=q; check(asked===0,'looking doesn\'t touch the database',asked); }

startScenario('R2','Not connected, and the test address','run');
let r=await call('GET'); check(r.ready===false&&r.why==='setup'&&r.schedule.on===false&&r.schedule.times.join()==='08:00,14:30'&&r.next===null,'starts off, with the whiteboard\'s times',r);
check((await call('POST')).status===409&&!sent.length,'the button does nothing without the key');
const TOKEN='sk-ant-oat01-secret'+'k'.repeat(80)+'-_AA'; process.env.AGENT_RUN_TOKEN=TOKEN; process.env.AGENT_RUN_URL='https://evil.example/fire';
check((await call('GET')).why==='address'&&(await call('POST')).status===409&&!sent.length,'the key never goes to another address');
process.env.AGENT_RUN_URL=URL_OK+'\n'; L.S_CONTEXT.now='branch-deploy';
check((await call('GET')).why==='test'&&(await call('POST')).status===409&&!sent.length,'the test address can\'t start it'); L.S_CONTEXT.now='production';

startScenario('R3','The button','run');
r=await call('POST'); check(r.status===200&&sent.length===1&&sent[0].url===URL_OK&&sent[0].headers.Authorization==='Bearer '+TOKEN&&sent[0].body==='{}','starts it once, sends nothing about the shop',sent[0]);
check(r.last.by==='button'&&r.last.url==='https://claude.ai/code/session_01X'&&!JSON.stringify(r).includes('secret'),'the link to the run comes back, the key doesn\'t',r);
check((await call('POST')).status===409&&sent.length===1,'a second press: still working');
at('2027-01-04T15:11:00Z'); check((await call('POST')).status===200&&sent.length===2,'after 10 minutes without a word it can be started again');
for(const [status,re] of [[401,/new one in Claude/],[400,/paused/],[404,/isn't in Claude/],[429,/limit/],[503,/few minutes/]]){ now+=11*60e3; claude=()=>new Response('{"error":{"type":"x","message":"secret detail"}}',{status}); r=await call('POST'); check(r.status===502&&re.test(r.error)&&r.last.error===r.error,'Claude says '+status+': in plain words',r); }
claude=()=>{ throw new Error('timeout'); }; r=await call('POST'); check(r.status===502&&/may or may not/.test(r.error),'after a failure it can be pressed again; no answer: says to look first',r);
claude=()=>new Response('{"claude_code_session_url":"javascript:alert(1)"}'); r=await call('POST'); check(r.status===200&&r.last.url==='','only a claude.ai link is kept',r);
for(const [v,why] of [['sk-ant-oat01-g0abc3ja...AwAA','the shortened key'],['\u2022'.repeat(20),'dots'],[URL_OK,'the address']]){ now+=11*60e3; process.env.AGENT_RUN_TOKEN=v; const n=sent.length; r=await call('POST'); check(r.status===502&&sent.length===n&&/whole Claude key/.test(r.error),'not a key, nothing is sent: '+why,r); }
for(const v of [` "${TOKEN}"\n`,'Bearer '+TOKEN,TOKEN.slice(0,50)+'\n'+TOKEN.slice(50)]){ now+=11*60e3; process.env.AGENT_RUN_TOKEN=v; await call('POST'); check(sent.at(-1).headers.Authorization==='Bearer '+TOKEN,'what a paste adds is taken off'); } process.env.AGENT_RUN_TOKEN=TOKEN;

startScenario('R4','The agent says it finished','run');
const key='ink_agent_'+'k'.repeat(43); await S.pg.query('INSERT INTO agent_key (id,key_hash) VALUES (1,$1)',[crypto.createHash('sha256').update(key).digest('hex')]);
const fin=async(summary,k=key)=>(await S.route('/api/agent',{method:'POST',headers:{Authorization:'Bearer '+k},body:JSON.stringify({action:'run-finished',summary})})).status;
check(await fin('x','ink_agent_'+'z'.repeat(43))===401&&!last().finishedAt,'needs the agent\'s key');
now+=60e3; check(await fin('2 drafts, 1 question')===200&&last().finishedAt===now&&last().summary==='2 drafts, 1 question'&&last().by==='button','kept with the run',last());
check((await call('POST')).status===200,'once finished, it can start again right away');
await fin('a'); now+=5e3; await fin('b'); check(last().by==='chat'&&!last().startedAt,'a run started from the chat shows too',last());

startScenario('R5','The run times','run');
for(const bad of [null,{},{on:true,times:[],days:[1]},{on:true,times:['08:00'],days:[]},{on:true,times:['08:15'],days:[1]},{on:true,times:['24:00'],days:[1]},{on:true,times:['08:00'],days:[7]},{on:'yes',times:['08:00'],days:[1]},{on:true,times:['01:00','02:00','03:00','04:00','05:00','06:00','07:00'],days:[1]}])
  check((await call('PUT',bad)).status===400,'refused: '+JSON.stringify(bad));
at('2027-01-04T15:00:00Z'); // Monday 9:00 AM in Houston
r=await call('PUT',{on:true,times:['14:30','08:00','08:00'],days:[5,1,2,3,4]}); check(r.status===200&&r.schedule.times.join()==='08:00,14:30'&&new RealDate(r.next).toISOString()==='2027-01-04T20:30:00.000Z','saved, in order; next is 2:30 PM',r);
at('2027-01-08T21:00:00Z'); check(new RealDate((await call('GET')).next).toISOString()==='2027-01-11T14:00:00.000Z','Friday afternoon: next is Monday 8:00 AM');

startScenario('R6','The timer','run');
claude=()=>new Response('{"claude_code_session_url":"https://claude.ai/code/session_02"}');
const ctx={deploy:{context:'production'}}, tick=async(t,c=ctx)=>{ at(t); const n=sent.length; await timer(new Request('https://x/'),c); return sent.length-n; };
const q=S.pg.query.bind(S.pg); let asked=0; S.pg.query=(...a)=>{ asked++; return q(...a); };
check(await tick('2027-01-11T13:30:10Z')===0,'7:30: no'); check(await tick('2027-01-11T14:00:20Z')===1&&last().by==='schedule','8:00: starts');
check(await tick('2027-01-11T14:00:40Z')===0,'called twice: once'); check(await tick('2027-01-11T14:25:00Z')===0,'same half hour: no');
check(await tick('2027-01-11T20:30:05Z')===1,'2:30 PM: starts'); check(Object.keys(store()).filter(k=>k.startsWith('slot/')).length===1,'old marks are cleared',Object.keys(store()));
check(await tick('2027-01-16T14:00:05Z')===0,'Saturday: no'); check(await tick('2027-07-12T13:00:05Z')===1&&await tick('2027-07-12T14:00:05Z')===0,'summer time: still 8:00 in Houston');
check(await tick('2027-07-13T13:00:05Z',{deploy:{context:'branch-deploy'}})===0,'not from the test address');
B['agent-run-production'].schedule=JSON.stringify({on:false,times:['08:00'],days:[1,2,3,4,5]}); check(await tick('2027-07-14T13:00:05Z')===0,'switched off: no');
check(asked===0,'the timer never touches the database',asked); S.pg.query=q;
{ // and can't by accident: nothing it loads leads to the database
  const F=L.ROOT+'netlify/functions/', seen=new Set(), walk=f=>{ if(seen.has(f))return; seen.add(f); for(const m of fs.readFileSync(f,'utf8').matchAll(/from "(\.[^"]+)"/g))walk(path.join(path.dirname(f),m[1])); }; walk(F+'agent-timer.js');
  check([...seen].map(f=>path.basename(f)).join()==='agent-timer.js,agent-run.js','it loads only its own two files',[...seen]); }
console.log(`${R.passed}/${R.checks} checks passed`); process.exit(R.fails.length?1:0);
