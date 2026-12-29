// Made by scripts/build-pricing-core.mjs from index.html — don't edit by hand.
// The Dashboard's own pricing routines, run on the server for the AI agent.
let pricingData = {};
const getPricingData = () => pricingData;
const getClients = () => []; // client details aren't needed for prices

const DEFAULT_VINYL={
  'Orajet 3165 (4 Mil Intermediate Calendered)':0.41,
  'General Formulations 230 Removable Calendered':0.83,
  '3M IJ175C Cast Vinyl':0.86,
  '3M IJ35C Cast Vinyl':0.50,
  '3M 2080 Series Cast Wrap Film':2.50,
  'Arlon DPF 4500 Cast Vinyl':0.43,
  'Oracal 651 Intermediate Cal':0.48,
  'Fellers Black Label Banner':0.22,
};
const DEFAULT_LAMINATE={
  'No Laminate':0,
  'Oraguard 210 Over-Laminate':0.42,
  '3M 8508 Over-Laminate':0.57,
  'GF 231 Over-Laminate':0.55,
};
const DEFAULT_SUBSTRATE={
  'None':0,'Aluminum':2.00,'Acrylic':3.50,'ACM':2.75,
  'Coroplast':0.65,'PVC Board':1.20,'Dibond':3.20,
  'Foam Board':0.45,'Polycarbonate':2.80,'Steel':2.50,'Wood/MDO':1.80,
};
const PROOF_MAILS={
  proof:{setting:'mailProof',button:'Send proof',log:'Proof email',subject:'Your proof is ready',text:`Hi {name},

Your proof for {job} is ready. You can review it here:

{link}

Please check the spelling, sizes and colors before you approve it. We make your job from this proof, and once it's produced it can't be changed.

If you'd like something different, tap "Request Changes" on that page and tell us what to fix. The first proof and {revisions} are included. After that, each revision is {fee}.

Thanks,
Inkable Studios HTX`},
  followup:{setting:'mailFollowup',button:'Follow up',log:'Proof follow-up email',subject:'Checking in on your proof',text:`Hi {name},

Just checking in on the proof for {job}. We need your OK before we start making it. You can approve it or request changes here:

{link}

If you have any questions, just reply to this email.

Thanks,
Inkable Studios HTX`},
  revision:{setting:'mailRevision',button:'Extra revision',log:'Extra revision cost email',subject:'Another revision for your project',text:`Hi {name},

Thanks for your notes on {job}. Your project includes the first proof and {revisions}, and those have been used. Each extra revision is {fee}, added to your last payment.

Which would you like?
1. Go ahead with another revision for {fee}
2. Keep the current proof as it is

Just reply with 1 or 2. The current proof is here:

{link}

Thanks,
Inkable Studios HTX`},
};
const PAY_MAILS={
  invoice:{setting:'mailInvoice',button:'Final invoice',log:'Final invoice email',subject:'Your project is finished',text:`Hi {name},

Good news: {job} is finished! Your final balance is {balance}. {extras}

You can see your project and pay here:

{link}

{due}

Thanks,
Inkable Studios HTX`},
  reminder:{setting:'mailPayReminder',button:'Payment reminder',log:'Payment reminder email',subject:'Reminder: balance due on your project',text:`Hi {name},

Just a friendly reminder that {job} is finished and has a balance of {balance}. {due}

You can pay here:

{link}

If you've already paid, thank you, and please ignore this email. If you have any questions, just reply.

Thanks,
Inkable Studios HTX`},
};
const EXTRA_SETTINGS=[
  // Shop tab
  {key:'printLaborRate',def:0,kind:'num',tab:'shop',group:'Production labor (added to each item)',label:'Print & trim labor',help:'$/sqft added to printed items: handling, trimming, masking. 0 = off.',pre:'$'},
  {key:'cutLaborRate',def:0,kind:'num',tab:'shop',group:'Production labor (added to each item)',label:'Cut & weed labor',help:'$/sqft added to cut (not printed) items: weeding, masking, transfer tape. 0 = off.',pre:'$'},
  {key:'lamLaborRate',def:0.15,kind:'num',tab:'shop',group:'Production labor (added to each item)',label:'Laminating labor',help:'$/sqft added to laminated items, on top of the laminate itself. 0 = off.',pre:'$'},
  {key:'custPrintRate',def:2.5,kind:'num',tab:'shop',group:"Customer's own material",label:'Print only',help:'$/sqft for an item marked "Customer\'s material" that you print. Replaces the material price, but never charges more than the item would cost with your own material.',pre:'$'},
  {key:'custCutRate',def:1.5,kind:'num',tab:'shop',group:"Customer's own material",label:'Cut only',help:'$/sqft for an item marked "Customer\'s material" that you only cut.',pre:'$'},
  {key:'rushPct',def:0,kind:'num',tab:'shop',group:'Rush, trips & quantity breaks',label:'Rush fee',help:'Added when "Rush" is ticked in the pricer (on items, design, install and setup). You can change it on each job. 0 = off.',post:'%'},
  {key:'rushOnMin',def:true,kind:'bool',tab:'shop',group:'Rush, trips & quantity breaks',label:'Add rush on top of the minimum charge',help:'A small rush job is the minimum plus the rush %, e.g. $100 + 25% = $125. Off: the minimum already covers the rush. Jobs already saved keep the price they were quoted.'},
  {key:'tripBase',def:0,kind:'num',tab:'shop',group:'Rush, trips & quantity breaks',label:'Trip charge — base',help:'Charged when "Trip charge" is ticked in the pricer.',pre:'$'},
  {key:'tripPerMile',def:0,kind:'num',tab:'shop',group:'Rush, trips & quantity breaks',label:'Trip charge — per mile',pre:'$'},
  {key:'tripFreeMiles',def:0,kind:'num',tab:'shop',group:'Rush, trips & quantity breaks',label:'Free miles',help:'Miles included before the per-mile charge starts.',post:'mi'},
  {key:'qtyBreaks',def:[],kind:'breaks',tab:'shop',group:'Rush, trips & quantity breaks',label:'Quantity breaks',help:'Discount on an item by its quantity: "10=5, 50=10" means 10+ pieces 5% off, 50+ pieces 10% off. Blank = off.'},
  {key:'installMinMins',def:15,kind:'int',tab:'shop',group:'Install time suggestion',label:'Minimum per item',help:'The pricer never suggests less than this for an item with installation.',post:'min'},
  {key:'installPerPieceMins',def:0,kind:'int',tab:'shop',group:'Install time suggestion',label:'Extra time per piece',help:'Added for each piece (qty), e.g. 5 min per decal for handling and lining up. 0 = off.',post:'min'},
  {key:'vendorPct',def:30,kind:'num',tab:'shop',group:'Items made by other shops',label:'You add',help:'Added to what the other shop charges you, shipping included. Used on items priced with "Other shop\'s cost" in the pricer. The client only sees the final price.',post:'%'},
  {key:'vendorMin',def:30,kind:'num',tab:'shop',group:'Items made by other shops',label:'But at least',help:'The least you add per item line. Design time is charged separately.',pre:'$'},
  {key:'hardwareList',def:[],kind:'hwlist',tab:'shop',group:'Saved hardware & extras',label:'Your list',help:'One per line: name | price | your cost. E.g. "H-stake | 3.50 | 1.20". For something another shop makes, write "other shop" instead of a price, then what they charge you for one, shipping included: "Item name | other shop | cost". The app works out the price. Leave the cost off until you know it. The client sees the item name, so keep the shop\'s name out of it. Add them to a job with "＋ Add saved item" in the pricer.'},
  {key:'feeFixed',def:0,kind:'num',tab:'shop',group:'Card fee',label:'Card fee — fixed part',help:'Added to the % above (Stripe charges 2.9% + $0.30). 0 = off.',pre:'$'},
  {key:'taxCardFee',def:true,kind:'bool',tab:'shop',group:'Card fee',label:'Charge sales tax on the card fee',help:'On taxable jobs only. Texas counts a card fee as part of a taxable sale (Comptroller memo 202406004M, 2024). Jobs already saved keep the price they were quoted.'},
  {key:'feeMode',def:'always',kind:'select',tab:'shop',group:'Card fee',label:'When the card fee is charged',options:[['always','In the estimate total, when the job\'s box is ticked'],['cardOnly','Only when the client pays by card (added at checkout)']]},
  // Business tab
  {key:'bizAddress',def:'',kind:'text',tab:'business',group:'More contact details',label:'Address',help:'On estimates, invoices, receipts and the client page. Blank = left off.'},
  {key:'bizWebsite',def:'',kind:'text',tab:'business',group:'More contact details',label:'Website'},
  {key:'invoiceTerms',def:'receipt',kind:'select',tab:'business',group:'Invoices & payments',label:'Invoices due',options:[['receipt','Due on receipt'],['net7','Net 7'],['net15','Net 15'],['net30','Net 30'],['net45','Net 45'],['net60','Net 60']]},
  {key:'lateFeeNote',def:'',kind:'text',tab:'business',group:'Invoices & payments',label:'Late payment note',help:'Printed on invoices under the balance due (while one is left), e.g. "1.5% per month on past-due balances."'},
  {key:'paymentMethods',def:'Cash, Check, Card, Zelle, Other',kind:'text',tab:'business',group:'Invoices & payments',label:'Payment methods',help:'Choices when recording a payment, separated by commas.'},
  {key:'paySchedule',def:'',kind:'schedule',tab:'business',group:'Invoices & payments',label:'Payment schedule (big jobs)',help:'Default for new estimates, e.g. "50/40/10" = 3 payments. Blank = deposit, then the balance. Can be changed per job.'},
  {key:'defaultSetupMins',def:15,kind:'select',tab:'business',group:'New estimate defaults (more)',label:'Setup time',options:[[0,'0 min'],[15,'15 min'],[30,'30 min'],[45,'45 min'],[60,'1 hr'],[90,'1 hr 30 min'],[120,'2 hr']]},
  {key:'minChargeDefault',def:25,kind:'num',tab:'business',group:'New estimate defaults (more)',label:'Minimum job charge',help:'Pickup jobs (no installation).',pre:'$'},
  {key:'minChargeInstall',def:0,kind:'num',tab:'business',group:'New estimate defaults (more)',label:'Minimum job charge — with installation',help:'Used instead when the job includes installation. 0 = same as above.',pre:'$'},
  {key:'minChargeOn',def:false,kind:'bool',tab:'business',group:'New estimate defaults (more)',label:'Minimum charge on for new estimates'},
  {key:'feeBoxDefault',def:true,kind:'bool',tab:'business',group:'New estimate defaults (more)',label:'Card fee box ticked on new estimates'},
  {key:'estPrefix',def:'EST-',kind:'text',tab:'business',group:'Numbering',label:'Estimate prefix'},
  {key:'invPrefix',def:'INV-',kind:'text',tab:'business',group:'Numbering',label:'Invoice prefix'},
  {key:'startNumber',def:0,kind:'int',tab:'business',group:'Numbering',label:'Next number at least',help:'E.g. 2500 to continue your CoreBridge numbers. 0 = keep counting.'},
  {key:'accentColor',def:'',kind:'color',tab:'business',group:'Branding',label:'Client page color',help:'Buttons and links on the client page, e.g. #00a8e8. Blank = built-in blue.'},
  {key:'bizLogo',def:'',kind:'logo',tab:'business',group:'Branding',label:'Logo',help:'PNG or JPG, on the estimate PDF and the client page. Blank = built-in logo.'},
  // Emails tab
  {key:'mailWith',def:'gmail',kind:'select',tab:'emails',group:'On a computer',label:'Write emails in',help:'Phones always use their own email app.',options:[['gmail','Gmail, in a small window'],['app','The computer\'s email app']]},
  {key:'revisionsIncluded',def:2,kind:'int',tab:'emails',group:'Proof revisions',label:'Revisions included',help:'On top of the first proof. Written as {revisions} in the emails.'},
  {key:'revisionFee',def:20,kind:'num',tab:'emails',group:'Proof revisions',label:'Each extra revision',help:'Written as {fee} in the emails. Added to the job\'s last payment when you upload a new proof after the included ones are used up. The client pays exactly this: sales tax is inside it.',pre:'$'},
  {key:'mailProof',def:PROOF_MAILS.proof.text,kind:'mail',tab:'emails',group:'Proof emails',label:'Proof ready',needs:'{link}'},
  {key:'mailFollowup',def:PROOF_MAILS.followup.text,kind:'mail',tab:'emails',group:'Proof emails',label:'Follow-up, no answer',needs:'{link}'},
  {key:'mailRevision',def:PROOF_MAILS.revision.text,kind:'mail',tab:'emails',group:'Proof emails',label:'Extra revision cost',needs:'{fee}'},
  {key:'mailInvoice',def:PAY_MAILS.invoice.text,kind:'mail',tab:'emails',group:'Payment emails',label:'Final invoice',needs:'{link}'},
  {key:'mailPayReminder',def:PAY_MAILS.reminder.text,kind:'mail',tab:'emails',group:'Payment emails',label:'Payment reminder',needs:'{link}'},
  // Reminders tab
  {key:'installReminderDays',def:1,kind:'int',tab:'reminders',group:'More reminders',label:'Upcoming install',help:'Remind me this many days before an install. 0 = off.',post:'days'},
  {key:'quoteWaitDays',def:3,kind:'int',tab:'reminders',group:'More reminders',label:'Quote or artwork waiting on the client',help:'Remind me when a quote has no answer, or the artwork hasn\'t arrived, after this many days. 0 = off.',post:'days'},
  {key:'balanceWaitDays',def:3,kind:'int',tab:'reminders',group:'More reminders',label:'Final invoice not paid',help:'Remind me this many days after the final invoice, and again after each payment reminder. With no invoice date, it counts from the day the job was Done. 0 = off.',post:'days'},
  {key:'proofWaitDays',def:3,kind:'int',tab:'reminders',group:'More reminders',label:'Proof waiting on the client',help:'Remind me when a proof has waited this many days for an answer. 0 = off.',post:'days'},
  {key:'holdMonths',def:8,kind:'int',tab:'reminders',group:'More reminders',label:'Job on hold too long',help:'Remind me to cancel a job after this many months On Hold. 0 = off.',post:'months'},
  {key:'taxFiling',def:'quarterly',kind:'select',tab:'reminders',group:'More reminders',label:'Sales tax filing',options:[['monthly','Monthly'],['quarterly','Quarterly'],['yearly','Yearly']]},
];
const RATES_ADDED_OFF={printLaborRate:0,cutLaborRate:0,lamLaborRate:0,rushPct:0,tripBase:0,tripPerMile:0,tripFreeMiles:0,qtyBreaks:[],feeFixed:0,taxCardFee:false,rushOnMin:false};
const DEFAULT_BUSINESS={bizEmail:'inkablestudios@gmail.com',bizPhone:'',bizInstagram:'@inkablehtx',defaultNotes:'',defaultTerms:''};
const PRICER_COST_CATS=[['materials','Materials'],['design','Design Labor'],['install','Install Labor'],['setup','Setup'],['hardware','Hardware']];
function getRates(src){
  const pd=src||getPricingData();
  return{
    designLevels:{
      basic:{rate:pd.designBasic??40},
      standard:{rate:pd.designStandard??65},
      advanced:{rate:pd.designAdvanced??85},
    },
    installLevels:{
      basic:{rate:pd.installBasic??40, sqftPerHr:pd.installSqftBasic??50},
      standard:{rate:pd.installStandard??65, sqftPerHr:pd.installSqftStandard??100},
      advanced:{rate:pd.installAdvanced??85, sqftPerHr:pd.installSqftAdvanced??20},
    },
    markup:pd.markup??2.5,
    printCost:pd.printCost??0.15,
    myCostDesign:pd.myCostDesign??20,
    myCostInstall:pd.myCostInstall??25,
    setupRate:pd.setupRate??40,
    myCostSetup:pd.myCostSetup??20,
    processingFeeRate:pd.processingFeeRate??2.9,
    taxRate:pd.taxRate??8.25,
    depositPct:pd.depositPct??50,
    estimateValidDays:pd.estimateValidDays??30,
    printLaborRate:pd.printLaborRate??0, cutLaborRate:pd.cutLaborRate??0, lamLaborRate:pd.lamLaborRate??0.15,
    custPrintRate:pd.custPrintRate??2.5, custCutRate:pd.custCutRate??1.5,
    rushPct:pd.rushPct??0, tripBase:pd.tripBase??0, tripPerMile:pd.tripPerMile??0, tripFreeMiles:pd.tripFreeMiles??0,
    qtyBreaks:Array.isArray(pd.qtyBreaks)?pd.qtyBreaks:[], feeFixed:pd.feeFixed??0, taxCardFee:pd.taxCardFee??true, rushOnMin:pd.rushOnMin??true,
    vendorPct:pd.vendorPct??30, vendorMin:pd.vendorMin??30,
  };
}
function setting(key){ const pd=getPricingData(), e=EXTRA_SETTINGS.find(x=>x.key===key); return pd[key]!=null?pd[key]:(e?e.def:undefined); }
function parseSchedule(text){
  const t=String(text||'').trim(); if(!t)return [];
  const parts=t.split(/[\/,+\s]+/).filter(Boolean).map(Number);
  if(parts.some(n=>!(n>0))||parts.length<2)return null;
  return Math.abs(parts.reduce((a,b)=>a+b,0)-100)<0.001?parts:null;
}
function getBusinessInfo(){
  const pd=getPricingData();
  const out={};
  Object.keys(DEFAULT_BUSINESS).forEach(k=>{ out[k]=pd[k]!=null?pd[k]:DEFAULT_BUSINESS[k]; });
  return out;
}
function rateSnapshot(r){
  r=r||getRates();
  return {markup:r.markup,printCost:r.printCost,setupRate:r.setupRate,
    designBasic:r.designLevels.basic.rate,designStandard:r.designLevels.standard.rate,designAdvanced:r.designLevels.advanced.rate,
    installBasic:r.installLevels.basic.rate,installStandard:r.installLevels.standard.rate,installAdvanced:r.installLevels.advanced.rate,
    installSqftBasic:r.installLevels.basic.sqftPerHr,installSqftStandard:r.installLevels.standard.sqftPerHr,installSqftAdvanced:r.installLevels.advanced.sqftPerHr,
    processingFeeRate:r.processingFeeRate,myCostDesign:r.myCostDesign,myCostInstall:r.myCostInstall,myCostSetup:r.myCostSetup,
    printLaborRate:r.printLaborRate,cutLaborRate:r.cutLaborRate,lamLaborRate:r.lamLaborRate,custPrintRate:r.custPrintRate,custCutRate:r.custCutRate,
    rushPct:r.rushPct,tripBase:r.tripBase,tripPerMile:r.tripPerMile,tripFreeMiles:r.tripFreeMiles,qtyBreaks:r.qtyBreaks,feeFixed:r.feeFixed,taxCardFee:r.taxCardFee,rushOnMin:r.rushOnMin,
    vendorPct:r.vendorPct,vendorMin:r.vendorMin};
}
function jobRates(pd){ return pd&&pd.rates?getRates({...getPricingData(),...RATES_ADDED_OFF,...pd.rates}):getRates(); }
function matMarkupOf(cat,name){ const v=getPricingData().matMarkup?.[cat]?.[name]; return v!=null&&v!==''?Number(v):undefined; }
function matWasteOf(cat,name){ const v=getPricingData().matWaste?.[cat]?.[name]; return v!=null&&v!==''?Number(v):undefined; }
function vendorPrice(cost,rates){ return cost>0?cost+Math.max(cost*nonNeg(rates.vendorPct)/100,nonNeg(rates.vendorMin)):0; }
function qtyBreakPct(qty,breaks){ let pct=0; (breaks||[]).forEach(b=>{ if(qty>=b.min)pct=b.pct; }); return pct; }
function itemMaterialPrice(o,rates){
  const sides=o.sides===2?2:1; // double-sided: everything on the face twice, the board once
  const media=o.sqft*sides*(1+(o.vWaste||0)/100), board=o.subSqft*(1+(o.sWaste||0)/100);
  const ink=o.printed?rates.printCost:0;
  const raw=(o.cust?0:o.vCost)*media+o.lCost*media+ink*media+o.sCost*board;
  const lamLabor=o.lam?(rates.lamLaborRate||0)*o.sqft*sides:0;
  const own=lamLabor+o.vCost*media*o.vMk+ink*media*rates.markup+o.lCost*media*o.lMk+o.sCost*board*o.sMk+(o.printed?rates.printLaborRate:rates.cutLaborRate)*o.sqft*sides;
  // Customer's material: the print-only / cut-only rate, but never more than
  // the same item made with your own material.
  const price=o.cust
    ?Math.min(own,(o.printed?rates.custPrintRate:rates.custCutRate)*o.sqft*sides+lamLabor+o.lCost*media*o.lMk+o.sCost*board*o.sMk)
    :own;
  const breakPct=qtyBreakPct(o.qty,rates.qtyBreaks);
  return {price:price*(1-breakPct/100),raw,breakPct};
}
function cents(n){
  n=Number(n); if(!isFinite(n)||Math.abs(n)<0.000001)return 0;
  const v=Number(Math.round(Math.abs(n)+'e2')+'e-2');
  return n<0?-v:v;
}
function nonNeg(v){ return Math.max(0,parseFloat(v)||0); }
function lineQty(v){ const q=parseFloat(v); return q>=1?q:1; }
function discountAmount(dtype,dval,sub){
  const v=nonNeg(dval), base=Math.max(0,sub);
  if(dtype==='pct')return base*Math.min(100,v)/100;
  if(dtype==='flat')return Math.min(v,base);
  return 0;
}
function shownDiscountVal(dtype,dval){ const v=nonNeg(dval); return dtype==='pct'?Math.min(100,v):v; }
function priceJob(lineData,o){
  lineData.forEach(l=>{ l.matTotal=cents(l.matTotal); });
  const add=a=>cents(a.reduce((s,v)=>s+(Number(v)||0),0));
  const totalMat=add(lineData.map(l=>l.matTotal));
  const designTotal=cents(lineData.reduce((s,l)=>s+(l.designCost||0),0));
  const totalInstall=cents(lineData.reduce((s,l)=>s+(l.installCost||0),0));
  const setupTotal=cents(o.setupTotal);
  const hardwareOnly=cents(o.hardware), subsTotal=cents(o.subs);
  const hardwareTotal=add([hardwareOnly,subsTotal]);
  // Rush: a % on the work (items, design, install, setup). Trip: base + per mile past the free miles.
  const rushPct=o.rush?nonNeg(o.rushPct):0;
  const work=add([totalMat,designTotal,totalInstall,setupTotal]);
  let rushTotal=rushPct>0?cents(work*rushPct/100):0;
  const tripTotal=o.trip?cents(nonNeg(o.tripBase)+Math.max(0,nonNeg(o.tripMiles)-nonNeg(o.tripFreeMiles))*nonNeg(o.tripPerMile)):0;
  // A job under the minimum without its rush (rushOnMin): the rush is a % of the minimum, less any
  // hardware, subcontractors and trip in it (never rushed), and goes on top of it.
  let minVal=o.minCharge?nonNeg(o.minChargeVal):0;
  if(o.rushOnMin&&rushTotal>0&&minVal>0){
    const plain=add([work,hardwareTotal,tripTotal]), net=v=>cents(v-discountAmount(o.dtype,o.dval,v));
    if(net(plain)<minVal){
      const onMin=cents((minVal-hardwareTotal-tripTotal)*rushPct/100);
      minVal=add([minVal,Math.max(onMin,cents(net(add([plain,rushTotal]))-net(plain)))]);
      rushTotal=Math.max(rushTotal,onMin);
    }
  }
  const sub=add([work,hardwareTotal,rushTotal,tripTotal]);
  const disc=cents(discountAmount(o.dtype,o.dval,sub));
  let taxable=cents(sub-disc), minChargeAdj=0;
  if(taxable<minVal){ minChargeAdj=cents(minVal-taxable); taxable=add([taxable,minChargeAdj]); }
  // The fee is worked out on the price with its tax. On a taxable job the fee is taxed too
  // (feeTaxed), so the tax is then on the price and the fee together.
  const priceTax=o.taxExempt?0:cents(taxable*o.taxRate/100), cardFeeTaxed=!!o.feeTaxed&&!o.taxExempt;
  const processingFee=o.feeOn&&taxable+priceTax>0.005?cents((taxable+priceTax)*o.feeRate/100+nonNeg(o.feeFixed)):0;
  const tax=cardFeeTaxed&&processingFee>0?cents(add([taxable,processingFee])*o.taxRate/100):priceTax;
  const total=add([taxable,tax,processingFee]);
  return {lineData,totalMat,designTotal,totalInstall,setupTotal,hardwareOnly,subsTotal,hardwareTotal,rushPct,rushTotal,tripTotal,sub,disc,taxable,minChargeAdj,tax,processingFee,cardFeeTaxed,total};
}
function calcSavedLine(line, fallbackJobType, rates, vinyl, laminate, substrate){
  // Same guards as the live pricer (calcLine): qty at least 1, nothing negative.
  const qty=lineQty(line.qty);

  let sqft=0,rawMatCost=0,matTotal=0,breakPct=0;

  if(line.pricingMode==='flat'){
    if(line.flatSubMode==='unit'){
      const unitPrice=nonNeg(line.unitPrice);
      const unitCost=nonNeg(line.unitCost);
      breakPct=qtyBreakPct(qty,rates.qtyBreaks);
      matTotal=unitPrice*qty*(1-breakPct/100);
      rawMatCost=unitCost*qty;
    }else if(line.flatSubMode==='vendor'){
      rawMatCost=nonNeg(line.vendorCost)*(line.vendorEach?qty:1);
      matTotal=vendorPrice(rawMatCost,rates);
    }else{
      matTotal=nonNeg(line.totalPrice);
      rawMatCost=nonNeg(line.totalCost);
    }
  }else{
    const wIn=nonNeg(line.w), hIn=nonNeg(line.h);
    const wFinal=line.wFt?wIn*12:wIn, hFinal=line.hFt?hIn*12:hIn;
    sqft=(wFinal*hFinal/144)*qty;

    let subSqft=sqft;
    if(line.subSameSize===false){
      const swIn=nonNeg(line.subW), shIn=nonNeg(line.subH);
      const swFinal=line.subWFt?swIn*12:swIn, shFinal=line.subHFt?shIn*12:shIn;
      subSqft=(swFinal*shFinal/144)*qty;
    }

    // The price saved with the item (what it was quoted at), else today's.
    const own=(c,list,name)=>(c!=null&&c!==''&&!isNaN(Number(c)))?Number(c):(Number(list[name])||0);
    const vCost=own(line.vinylCost,vinyl,line.vinyl);
    const lCost=own(line.lamCost,laminate,line.lam);
    const sCost=(line.sub&&line.sub!=='None')?own(line.subCost,substrate,line.sub):0;
    // Printed is an explicit saved flag now, not a material-name guess.
    // Older saved projects (pre-this-change) won't have it — fall back to
    // the old material-name heuristic just for those.
    const isPrinted=line.printed!==undefined?line.printed:
      (line.vinyl!=='Oracal 651 Intermediate Cal'&&line.vinyl!=='Fellers Black Label Banner');
    // Markup and waste as saved with the item. Items saved before these
    // existed: the job's markup and no waste (jobs from before rates were
    // kept per job: today's Settings).
    const kept=line.vinylCost!=null;
    const mkOf=(own,cat,name)=>own!=null&&own!==''?Number(own):(kept?rates.markup:(matMarkupOf(cat,name)??rates.markup));
    const wasteOf=(own,cat,name)=>own!=null&&own!==''?Number(own):(kept?0:(matWasteOf(cat,name)??0));
    const ip=itemMaterialPrice({sqft,subSqft,vCost,lCost,sCost,lam:!!line.lam&&line.lam!=='No Laminate',printed:isPrinted,cust:!!line.custMat,sides:line.doubleSided?2:1,
      vMk:mkOf(line.vinylMk,'vinyl',line.vinyl),lMk:mkOf(line.lamMk,'laminate',line.lam),sMk:mkOf(line.subMk,'substrate',line.sub),
      vWaste:wasteOf(line.vinylWaste,'vinyl',line.vinyl),sWaste:wasteOf(line.subWaste,'substrate',line.sub),qty},rates);
    rawMatCost=ip.raw; matTotal=ip.price; breakPct=ip.breakPct;
  }

  let designCost=0, designHrsTotal=0;
  if(line.designChk){
    const dHrs=nonNeg(line.designHrs), dMins=nonNeg(line.designMins);
    designHrsTotal=dHrs+dMins/60;
    const designLevel=line.designLevel||'standard';
    const dr=rates.designLevels[designLevel]||rates.designLevels.standard;
    designCost=designHrsTotal*dr.rate;
  }

  let installCost=0, installHrsTotal=0, installCostBasis=0;
  if(line.installChk){
    if(line.installMode==='flat'){
      installCost=nonNeg(line.installFlatPrice);
      installCostBasis=nonNeg(line.installFlatCost);
    }else{
      const iHrs=nonNeg(line.installHrs), iMins=nonNeg(line.installMins);
      installHrsTotal=iHrs+iMins/60;
      const installLevel=line.installLevel||'standard';
      const ir=rates.installLevels[installLevel]||rates.installLevels.standard;
      installCost=installHrsTotal*ir.rate;
      installCostBasis=installHrsTotal*rates.myCostInstall;
    }
  }
  const desc=(line.desc||'').trim()||'Item';
  const subLabel=(line.pricingMode!=='flat'&&line.sub&&line.sub!=='None')?(line.sub+(line.subThickness?' — '+line.subThickness:'')):'';
  return {sqft,matTotal,rawMatCost,designCost,designHrsTotal,installCost,installHrsTotal,installCostBasis,desc,subLabel,breakPct,cust:line.pricingMode!=='flat'&&!!line.custMat,sides:line.pricingMode!=='flat'&&line.doubleSided?2:1};
}
function getVinyl(){const pd=getPricingData();return pd.vinyl||DEFAULT_VINYL;}
function getLaminate(){const pd=getPricingData();const l=pd.laminate||DEFAULT_LAMINATE;return 'No Laminate' in l?l:{'No Laminate':0,...l};}
function getSubstrate(){const pd=getPricingData();const s=pd.substrate||DEFAULT_SUBSTRATE;return 'None' in s?s:{'None':0,...s};}
function estimateValidUntil(quotedAt,days){
  const d=new Date(quotedAt); if(isNaN(d))return '';
  // The shop's calendar day (Houston), same as the client page and the server.
  const [m,dd,y]=d.toLocaleDateString('en-US',{timeZone:'America/Chicago',year:'numeric',month:'numeric',day:'numeric'}).split('/').map(Number);
  return new Date(y,m-1,dd+Number(days)).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'});
}
function gatherPricerPDFDataFromSaved(p){
  const f=p.state?.form||{};
  let pd={}; if(f.pricerData){ try{ pd=JSON.parse(f.pricerData); }catch(e){ pd={}; } }
  const rates=jobRates(pd), vinyl=getVinyl(), laminate=getLaminate(), substrate=getSubstrate();
  let taxRate=pd.taxRate!=null?pd.taxRate:8.25; // jobs saved before the setting existed were priced at 8.25%
  let validUntil='', validDays=0;
  if(pd.quotedAt&&pd.validDays){ validDays=pd.validDays; validUntil=estimateValidUntil(pd.quotedAt,pd.validDays); }
  const dtype=pd.discType||'none';
  const dval=shownDiscountVal(dtype,pd.discVal);
  const lineData=(pd.lines||[]).map(l=>{
    const calc=calcSavedLine(l,pd.jobType,rates,vinyl,laminate,substrate);
    let desc=calc.subLabel?calc.desc+' + '+calc.subLabel:calc.desc;
    if(l.vehicleInfo)desc+=' — '+l.vehicleInfo;
    if(calc.sides===2)desc+=' (double-sided)';
    if(calc.cust)desc+=' (customer-supplied material)';
    if(calc.breakPct>0)desc+=` (${calc.breakPct}% quantity discount)`;
    return {...calc,desc};
  });
  const setupHrsTotal=nonNeg(pd.setupHrs)+nonNeg(pd.setupMins)/60;
  // Defaults to false for jobs saved before this feature existed —
  // never silently add a fee to a job that was priced without it.
  const processingFeeOn=!!pd.processingFeeOn, taxExempt=!!pd.taxExempt, minCharge=!!pd.minCharge;
  const m=priceJob(lineData,{setupTotal:setupHrsTotal*rates.setupRate,hardware:nonNeg(pd.hardware),subs:nonNeg(pd.subs),
    dtype,dval,minCharge,minChargeVal:nonNeg(pd.minChargeVal),taxExempt,taxRate,feeOn:processingFeeOn&&pd.feeMode!=='cardOnly',feeRate:rates.processingFeeRate,feeFixed:rates.feeFixed,feeTaxed:rates.taxCardFee,rushOnMin:rates.rushOnMin,
    rush:!!pd.rush,rushPct:pd.rushPct!=null?nonNeg(pd.rushPct):rates.rushPct,trip:!!pd.trip,tripMiles:nonNeg(pd.tripMiles),tripBase:rates.tripBase,tripPerMile:rates.tripPerMile,tripFreeMiles:rates.tripFreeMiles});

  const clients=getClients();
  const client=f.clientId?clients.find(c=>c.id===f.clientId):null;
  const clientEmail=client?client.email||'':'';
  const clientName=client?client.name:(f.billingName||'');
  const clientAddr=client?client.addr||'':'';
  const clientCityLine=client?[[client.city,client.state].filter(Boolean).join(', '),client.zip].filter(Boolean).join(' '):'';
  const clientPhone=client?client.phone||'':'';

  return{...m,dtype,dval,taxExempt,minChargeApplied:minCharge,processingFeeOn:processingFeeOn&&pd.feeMode!=='cardOnly',taxRate,
    cardFeeOnCard:processingFeeOn&&pd.feeMode==='cardOnly',cardFeePct:rates.processingFeeRate,cardFeeFixed:rates.feeFixed,
    taxCert:taxExempt?(pd.taxCert||''):'',payTerms:pd.payTerms||'',paySchedule:pd.paySchedule||[],
    validUntil,validDays,
    jobName:f.jobName||'Untitled Job',
    jobDesc:f.jobDesc||'',
    notes:f.notes||'',
    terms:f.terms||'',
    date:p.savedAt||new Date().toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}),
    estNo:f.estNo||('EST-'+p.projectNum),
    invNo:f.invNo||('INV-'+p.projectNum),
    clientName,clientAddr,clientCityLine,clientPhone,clientEmail};
}
function pricerCosts(pd){
  const rates=jobRates(pd), vinyl=getVinyl(), laminate=getLaminate(), substrate=getSubstrate();
  let raw=0,designHrs=0,installBasis=0;
  (pd.lines||[]).forEach(l=>{ const c=calcSavedLine(l,pd.jobType,rates,vinyl,laminate,substrate); raw+=c.rawMatCost; designHrs+=c.designHrsTotal; installBasis+=c.installCostBasis; });
  const setupHrs=nonNeg(pd.setupHrs)+nonNeg(pd.setupMins)/60;
  return {materials:cents(raw),design:cents(designHrs*rates.myCostDesign),install:cents(installBasis),
    setup:cents(setupHrs*rates.myCostSetup),hardware:cents(nonNeg(pd.hardwareCost)+nonNeg(pd.subsCost))};
}
function estDigits(s){ const m=/(\d+)\s*$/.exec(String(s||'')); return m?parseInt(m[1],10):0; }
function estNoFor(n){ return (setting('estPrefix')||'EST-')+n; }
function invNoFor(n){ return (setting('invPrefix')||'INV-')+n; }
function invNoForEst(estNo,projNum){ const m=/(\d+)\s*$/.exec(String(estNo||'')); return invNoFor(m?m[1]:projNum); }

// Runs fn with these shop settings. fn must not be async: the settings are
// only in place while it runs.
export function withSettings(data, fn) {
  pricingData = data || {};
  try { return fn(); } finally { pricingData = {}; }
}
export { getRates, setting, parseSchedule, getBusinessInfo, rateSnapshot, jobRates, matMarkupOf, matWasteOf, vendorPrice, qtyBreakPct, itemMaterialPrice, cents, nonNeg, lineQty, discountAmount, shownDiscountVal, priceJob, calcSavedLine, getVinyl, getLaminate, getSubstrate, estimateValidUntil, gatherPricerPDFDataFromSaved, pricerCosts, estDigits, estNoFor, invNoFor, invNoForEst };
