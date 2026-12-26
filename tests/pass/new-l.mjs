// The proof file for the client page (/api/proof-file), with a stand-in for Google Drive.
import * as L from './pass-lib.mjs'; const {check,startScenario,R}=L;
const S=await L.bootServer(), P=4*1024*1024, asked=[], drive={};
globalThis.fetch=async(url,o={})=>{ const id=new URL(url).searchParams.get('id'), f=drive[id]; asked.push([url,o.headers?.Range]); if(!f)return new Response('<html>not found',{status:404}); if(f.status)return new Response(f.body,{status:f.status,headers:f.headers}); const [a,b]=/(\d+)-(\d+)/.exec(o.headers.Range).slice(1).map(Number), x=f.subarray(a,b+1); return x.length?new Response(x,{status:206,headers:{'content-range':`bytes ${a}-${a+x.length-1}/${f.length}`}}):new Response('',{status:416}); };
const get=(id,part,token='T',method='GET')=>S.H['proof-file'](new Request(`https://x/api/proof-file?token=${token}&id=${id}${part==null?'':'&part='+part}`,{method}));
await S.pg.query("insert into projects(id,name,state) values('p1','A','{}'),('p2','B','{}')"); await S.pg.query("insert into proof_shares(token,project_id) values('T','p1'),('U','p2')");
await S.pg.query("insert into job_meta(project_id,proof_link,estimate_visual_link) values('p1','https://drive.google.com/file/d/AAA-1_x/view?usp=drivesdk','https://drive.google.com/file/d/VIS/view'),('p2','https://drive.google.com/file/d/OTHER/view','')");
const pdf=n=>{ const b=Buffer.alloc(n,7); b.write('%PDF-1.7'); return b; };
drive['AAA-1_x']=pdf(1000); drive.VIS=Buffer.from('\x89PNG and more','latin1'); drive.OTHER=pdf(10);
startScenario('L1','Which files a link opens');
let r=await get('AAA-1_x'); check(r.status===200&&(await r.arrayBuffer()).byteLength===1000&&r.headers.get('x-file-size')==='1000','the proof'); check(r.headers.get('content-type')==='application/octet-stream'&&r.headers.get('x-content-type-options')==='nosniff','never opened as a web page');
check((await get('VIS')).status===200,'the estimate visual'); const n=asked.length; check((await get('OTHER')).status===409&&(await get('AAA-1_x',0,'U')).status===409&&(await get('')).status===409,"not another job's file"); check((await get('AAA-1_x',0,'nope')).status===404&&(await get('AAA-1_x',0,'')).status===400&&(await get('AAA-1_x',-1)).status===400&&(await get('AAA-1_x',1.5)).status===400&&(await get('AAA-1_x',999)).status===400&&(await get('AAA-1_x',0,'T','POST')).status===405,'odd requests refused'); check(asked.length===n,'and Google is not asked');
startScenario('L2','Big files');
const big=pdf(P*2+500); big[P]=9; big[big.length-1]=8; drive['AAA-1_x']=big; const parts=[]; for(let i=0;i<3;i++){ r=await get('AAA-1_x',i); check(r.status===200&&r.headers.get('x-file-size')===String(big.length),'piece '+i,r.status); parts.push(Buffer.from(await r.arrayBuffer())); } check(Buffer.concat(parts).equals(big)&&parts.every(p=>p.length<=P),'the pieces make the same file');
drive['AAA-1_x']={status:206,body:'%PDF-',headers:{'content-range':'bytes 0-4/99999999999'}}; check((await get('AAA-1_x')).status===413,'far too big: refused');
startScenario('L3','When it can not be shown');
drive['AAA-1_x']=Buffer.from('PK a zip'); check((await get('AAA-1_x')).status===415,'not a PDF or picture'); drive['AAA-1_x']=Buffer.from('<svg onload=1>'); check((await get('AAA-1_x')).status===415,'an SVG'); drive['AAA-1_x']={status:200,body:'<html>Quota exceeded',headers:{'content-length':'20'}}; check((await get('AAA-1_x')).status===415,"one of Google's own pages"); delete drive['AAA-1_x']; check((await get('AAA-1_x')).status===502,'deleted from Drive');
await S.pg.query("update job_meta set proof_link='https://drive.google.com/file/d/NEW/view'"); check((await get('AAA-1_x')).status===409,'replaced by a newer proof');
console.log(`\nGROUP L  CHECKS ${R.checks}  PASSED ${R.passed}  FAILED ${R.fails.length}`); process.exit();
