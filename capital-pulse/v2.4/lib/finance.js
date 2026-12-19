import {InputError,readXlsx} from './xlsx.js';
export const anchorDay='1405/09/22';
const excluded = new Set(['شتوکا','کالا','توسکا']);
const excludeDividend = new Set(['نوری','زپارس','توریل']);
const pFields='symbol quantity buy_quantity sell_quantity last_price closing_price price_change average_price breakeven_price total_breakeven_price acquisition_cost net_market_value daily_pnl total_dividend last_dividend realized_pnl unrealized_pnl unrealized_return total_pnl total_return reported_weight tse_id'.split(' ');
const pHeaders=[
  ['نماد'],['تعداد مانده'],['تعداد خرید'],['تعداد فروش'],['آخرین قیمت'],['ق پایانی','قیمت پایانی'],
  ['تغییر قیمت'],['ق میانگین','قیمت میانگین'],['ق سر به سر','قیمت سربه سر'],
  ['ق سر به سر کل','قیمت سربه سر کل'],['بهای کل خرید'],['خالص ارزش فروش'],['بازدهی روز'],
  ['سود مجمع'],['آخرین سود مجمع'],['سود زیان فروش','سود و زیان فروش'],['سود زیان مانده','سود و زیان مانده'],
  ['% سود زیان مانده','درصد سود و زیان مانده'],['سود زیان کل','سود و زیان کل'],
  ['% سود زیان کل','درصد سود و زیان کل'],['سهم از پورتفوی','سهم از پرتفوی'],['tse','شناسه tse'],
];
export const digestBytes=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
const encoder = new TextEncoder();
const digestFields=values=>digestBytes(encoder.encode('['+values.map(v=>typeof v==='bigint'?v.toString():JSON.stringify(v)).join(', ')+']'));
export const safeJson=(key,val)=>typeof val==='bigint'?(val<=9007199254740991n&&val>=-9007199254740991n?Number(val):String(val)):val;
export function clean(value){
  return String(typeof value==='object'&&value!==null?value.num??'':value??'').normalize('NFKC')
    .replace(/[۰-۹٠-٩]/g,d=>String((d.codePointAt(0)-('۰'<=d?'۰':'٠').codePointAt(0))))
    .replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/−/g,'-').replace(/\u200c/g,' ')
    .replace(/[\u200d\u200e\u200f\u202a-\u202e\ufeff\u0640]/g,'').trim().replace(/\s+/g,' ');
}
const keyOf=s=>clean(s).replaceAll(' ','');
const parseDate=/\b((?:13|14)\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/;
export function jalali(value){
  const m=clean(value).match(parseDate);
  if(m){
    const [,year,month,day]=m;
    const valid=+month>=1&&+month<=12&&+day>=1&&+day<=(+month<=6?31:30);
    if(valid&&!((year==='1404'||year==='1405')&&+month===12&&+day===30)){
      return [year,month.padStart(2,'0'),day.padStart(2,'0')].join('/');
    }
  }
  throw new InputError('تاریخ شمسی معتبر پیدا نشد.');
}
function amountText(value){
  let s=clean(value).replace(/[٬,\s%٪]/g,'').replace(/٫/g,'.');
  if(/^\(.*\)$/.test(s))s='-'+s.slice(1,-1);
  if(!/^-?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d{1,2})?$/.test(s)||!Number.isFinite(Number(s))||Math.abs(Number(s))>=1e20)
    throw new InputError('یکی از خانه‌های عددی خالی، خارج از دامنه یا نامعتبر است.');
  return s;
}
export function ir(value){
  const raw=amountText(value);
  let [mantissa,exponent='0']=raw.toLowerCase().split('e');
  const neg=mantissa.startsWith('-');
  if(neg)mantissa=mantissa.slice(1);
  const [whole,dec='']=mantissa.split('.');
  const magnitude=BigInt((whole+dec)||'0');
  const shift=+exponent-dec.length;
  if(shift>=0)return (neg?-1n:1n)*magnitude*10n**BigInt(shift);
  const base=10n**BigInt(-shift);
  if(magnitude%base)throw new InputError('عدد ریالی یا تعدادی دارای بخش اعشاری است.');
  return (neg?-1n:1n)*(magnitude/base);
}
function ledgerKind(desc){
  const suffix=clean(desc).split(' - ').at(-1);
  if(/سود نقدی|سود مجمع/.test(suffix))return 'dividend';
  return new Map([['سند افتتاحیه','opening'],['نقل از قبل','carry'],['خرید','buy'],['فروش','sell'],
    ['وجه نقد دریافتی','deposit'],['واریز وجه نقد','deposit'],['وجه نقد پرداختی','withdrawal'],['برداشت وجه نقد','withdrawal']]).get(suffix)||'other';
}

async function parseLedger(rows,day){
  let starts=[], before=[], byDay=new Map();
  const items=await Promise.all(rows.slice(2).filter(row=>row.some(v=>v!==null&&v!=='')).map(async row=>{
    if(row.length<5||!row[1])throw new InputError('یک سطر گزارش حسابداری ناقص است.');
    const asof=jalali(row[0]), text=clean(row[1]), lower=text.toLowerCase();
    if(asof<'1405/01/01'||asof>day)throw new InputError('تاریخ سند خارج از دوره یا پس از تاریخ گزارش است.');
    const [debit,credit,cash]=row.slice(2,5).map(ir);
    if(debit<0||credit<0)throw new InputError('مبلغ بدهکار یا بستانکار منفی است.');
    const ref=/(?:شماره|فیش واریزی)\s+(\d+)/.exec(lower)?.[1]||'';
    const key=await digestFields([asof,lower,debit,credit,ref]);
    return {day:asof,text,debit,credit,cash,key,kind:ledgerKind(text)};
  }));
  for (const row of items){
    if(row.kind==='opening')starts.push(row);
    else if(row.kind==='carry')before.push(row);
    else{
      if(!byDay.has(row.day))byDay.set(row.day,[]);
      byDay.get(row.day).push(row);
    }
  }
  if(starts.length!==1||starts[0].credit-starts[0].debit!==starts[0].cash)
    throw new InputError('سند افتتاحیه یکتا و سازگار در گزارش تجمعی حسابداری پیدا نشد.');
  let balance=starts[0].cash;
  const journal=[], counts=new Map();
  for(const date of [...byDay.keys()].sort()){
    const entries=byDay.get(date), edges=new Map();
    for(const row of entries.sort((a,b)=>a.key.localeCompare(b.key)||Number(a.cash-b.cash))){
      const start=row.cash+row.debit-row.credit;
      if(!edges.has(start))edges.set(start,[]);
      edges.get(start).push(row);
    }
    const stack=[[balance,null]], trail=[];
    while(stack.length){
      const choices=edges.get(stack.at(-1)[0]);
      if(choices?.length){const edge=choices.pop();stack.push([edge.cash,edge]);}
      else{const node=stack.pop()[1];if(node)trail.push(node);}
    }
    if(trail.length!==entries.length)throw new InputError('زنجیره مانده حساب در '+date+' با گردش اسناد تطبیق ندارد.');
    for(const row of trail.reverse()){
      balance+=row.credit-row.debit;
      if(balance!==row.cash)throw new InputError('ترتیب مانده اسناد در '+date+' قابل بازسازی نیست.');
      const count=(counts.get(row.key)||0)+1;
      counts.set(row.key,count);
      journal.push({...row,event:row.key+':'+count});
    }
  }
  return {opening:starts[0].cash,cash:balance,rows:[starts[0],...journal,...before]};
}

function rowHolding(row){
  if(row.length<21||!row[0])throw new InputError('در پرتفوی پیشرفته یک ردیف دارایی ناقص است.');
  const symbol=clean(row[0]), tse=clean(row[21]);
  if(tse&&(typeof row[21]!=='string'||!/^\d+$/.test(tse)))
    throw new InputError('شناسه TSE باید به شکل متن عددی در خروجی اصلی کارگزاری حفظ شود.');
  const result={symbol,tse_id:tse,key:keyOf(symbol)};
  pFields.forEach((field,i)=>{
    if(i===0||i===21)return;
    const empty=row[i]==null||row[i]==='';
    if([6,17,19,20].includes(i))result[field]=empty?null:amountText(row[i]);
    else result[field]=empty&&![1,11,14].includes(i)?null:ir(row[i]);
  });
  if(result.quantity<0||result.net_market_value<0||result.last_dividend<0)
    throw new InputError('تعداد، ارزش فروش یا آخرین سود مجمع در یک ردیف منفی است.');
  return result;
}

// Missing identifiers are permitted; duplicate symbols are safe when the
// broker supplies distinct TSE identifiers. Never guess or round an ID.
export function parsePortfolioRows(rows){
  const holdings=rows.slice(2).filter(r=>r.some(v=>v!==null&&v!=='')).map(rowHolding);
  const ids=new Set(), bySymbol=new Map();
  for(const row of holdings){
    if(row.tse_id&&ids.has(row.tse_id))throw new InputError('شناسه TSE تکراری در گزارش پرتفوی: '+row.symbol);
    if(row.tse_id)ids.add(row.tse_id);
    const previous=bySymbol.get(row.key)||[];
    if(previous.length&&(!row.tse_id||previous.some(h=>!h.tse_id)))throw new InputError('نماد تکراری بدون شناسه متمایز در گزارش پرتفوی: '+row.symbol);
    previous.push(row);bySymbol.set(row.key,previous);
  }
  return holdings;
}

function detectRole(rows){
  const h=(rows[1]||[]).map(clean), macro=(rows[3]||[]).map(clean);
  if(h.length===22&&pHeaders.every((labels,i)=>labels.includes(h[i].toLowerCase())))return 'portfolio';
  if(h.length===5&&h[0]==='تاریخ'&&h[1].startsWith('شرح')&&h[2].includes('بدهکار')&&h[3].includes('بستانکار')&&h[4].startsWith('مانده'))return 'ledger';
  if(h.length===8&&h.join('|')==='تاریخ|نماد|سمت سفارش|قیمت|حجم|ناخالص|خالص|کارمزد')return 'trades';
  if(macro.join('|')==='تاریخ میلادی|تاریخ شمسی|مقدار')return 'index';
  return null;
}
export async function inspectFile(file){
  try{
    if(!/\.xlsx$/i.test(file.name))throw new InputError('فقط فایل‌های XLSX پشتیبانی می‌شوند.');
    const matches=(await readXlsx(file.bytes)).map(rows=>({rows,role:detectRole(rows)})).filter(r=>r.role);
    if(matches.length!==1)throw new InputError(matches.length?'چند گزارش ورودی در یک اکسل وجود دارد.':'ستون‌های این فایل با ساختار چهار گزارش سازگار نیستند. خروجی استاندارد XLSX را بگیرید.');
    const {role,rows}=matches[0];
    const title=rows[0]?.[0], found=clean(title).match(parseDate);
    const date=role!=='index'&&found?jalali(title):null;
    return {file,role,rows,date,name:file.name};
  }catch(error){
    if(error instanceof InputError)error.info={...error.info,file:file.name};
    throw error;
  }
}
function selectAsOf(sources,manual){
  const port=sources.portfolio.date, acc=sources.ledger.date;
  const detail={dates:{portfolio:port,ledger:acc}};
  if(port&&acc&&port!==acc)
    throw new InputError('تاریخ پرتفوی و حسابداری متفاوت است. دو گزارش هم‌تاریخ را انتخاب کنید.',422,detail);
  const known=port||acc;
  const manualDay=manual?jalali(manual):null;
  if((!port||!acc)&&!manualDay)
    throw new InputError('تاریخ در عنوان یکی از گزارش‌ها پیدا نشد. تاریخ گزارش را با تقویم شمسی وارد کنید.',422,{...detail,manual_required:true});
  if(known&&manualDay&&known!==manualDay)
    throw new InputError('تاریخ انتخابی با تاریخ درج‌شده در فایل تطبیق ندارد.',422,detail);
  const day=known||manualDay;
  if(!day?.startsWith('1405/'))throw new InputError('تاریخ گزارش باید در سال مالی ۱۴۰۵ باشد.',422,detail);
  return day;
}
export async function parseDaily(inputs,manualDay){
  const sources={};
  if(![3,4].includes(inputs.length))throw new InputError('چهار فایل روزانه را انتخاب کنید.');
  for(const file of inputs){
    const read=await inspectFile(file);
    if(sources[read.role])throw new InputError('از هر نوع فقط یک گزارش انتخاب کنید.',422,{file:file.name,role:read.role});
    sources[read.role]=read;
  }
  if(!sources.portfolio||!sources.ledger||!sources.index)throw new InputError('پرتفوی، حسابداری و شاخص را با هم انتخاب کنید.');
  const day=selectAsOf(sources,manualDay);
  let trades=null;
  if(sources.trades){
    if(sources.trades.date!==day)throw new InputError('تاریخ گزارش معاملات با تاریخ گزارش مطابقت ندارد.');
    trades=sources.trades.rows.slice(2).filter(r=>r.some(v=>v!=null&&v!=='')).map(r=>{
      const date=jalali(r[0]),symbol=clean(r[1]),side=clean(r[2]);
      const [price,quantity,gross,net,fee]=r.slice(3,8).map(ir);
      if(date>day||!symbol||!['خرید','فروش'].includes(side)||[price,quantity,gross,net,fee].some(n=>n<0n))throw new InputError('ردیف نامعتبر در گزارش معاملات.');
      return {day:date,symbol,key:keyOf(symbol),side,price,quantity,gross,net,fee};
    });
  }
  let holdings;
  try { holdings=parsePortfolioRows(sources.portfolio.rows); }
  catch(e){if(e instanceof InputError)e.info={...e.info,file:sources.portfolio.name,role:'portfolio'};throw e;}
  const index={};
  for(const row of sources.index.rows.slice(4)){
    if(!row.some(v=>v!==null&&v!==''))continue;
    const d=jalali(row[1]), value=amountText(row[2]), n=Number(value);
    if(n<=0||(index[d]&&Number(index[d].value)!==n))throw new InputError('مقدار شاخص نامعتبر یا برای یک تاریخ متفاوت است.');
    index[d]={value,gregorian:clean(row[0])};
  }
  const last=Object.keys(index).filter(d=>d<=day).sort().at(-1);
  if(!last)throw new InputError('تا تاریخ گزارش، مشاهده معتبری از شاخص موجود نیست.',422,{file:sources.index.name,role:'index'});
  const files={};
  for(const [role,input] of Object.entries(sources)){
    const {name,bytes}=input.file;
    files[role]={name,bytes:bytes.byteLength,sha256:await digestBytes(bytes)};
  }
  let ledger;
  try { ledger=await parseLedger(sources.ledger.rows,day); }
  catch(e){if(e instanceof InputError)e.info={...e.info,file:sources.ledger.name,role:'ledger'};throw e;}
  return {day,files,raw:{holdings, ledger, trades, index:{[last]:index[last],...(index[anchorDay]&&anchorDay!==last?{[anchorDay]:index[anchorDay]}:{})}},
          index, original:Object.fromEntries(Object.entries(sources).map(([role,entry])=>[role,entry.file.bytes]))};
}

const sumOf=(rows,field)=>rows.reduce((s,row)=>s+BigInt(row[field]),0n);

export function decisionOn(decisions,event,day){
  const raw=decisions[event];
  const options=Array.isArray(raw)?raw:raw?[raw]:[];
  return options.filter(v=>v.day<=day).at(-1)||null;
}
export async function referenceEvents(events){
  return new Map(await Promise.all((events||[]).map(async entry=>[
    await digestFields(['dividend',entry.key,BigInt(entry.reported)]),entry,
  ])));
}

export function beforeOpening(base,day){
  return base.openingDay?day<base.date:day<=base.date;
}
export function checkOpeningCash(base,day,ledger){
  if(beforeOpening(base,day))throw new InputError(base.openingDay?'تاریخ گزارش نباید پیش از تاریخ ابتدای دوره باشد.':'تاریخ گزارش باید پس از تاریخ مبنای ثبت‌شده باشد.');
  const atBase=ledger.rows.filter(r=>beforeOpening(base,r.day)&&r.kind!=='carry'&&r.kind!=='opening').at(-1);
  if(BigInt(atBase?.cash??ledger.opening)!==BigInt(base.cash))throw new InputError('مانده نقد در تاریخ مبنا با دفتر تجمعی حسابداری تطبیق ندارد.');
}
function ordinal(day){const [y,m,d]=day.split('/').map(Number);return (y-1405)*365+(m<=7?(m-1)*31:186+(m-7)*30)+d;}
export async function valueReport(day,input,base,priorEvents,decisions,ids){
  if(base.template){
    checkOpeningCash(base,day,input.ledger);
    if(!(Number(base.index)>0))throw new InputError('شاخص مبنا از فایل شاخص روزانه تأمین نشده است.');
  }else if(BigInt(input.ledger.opening)!==BigInt(base.cash))throw new InputError('مانده افتتاحیه با مبنای سال ۱۴۰۵ یکسان نیست.');
  const auto=Array.isArray(input.trades);
  const events=new Map(priorEvents), pending=[], audits=[], ledgerCounts={};
  const flows={deposit:[0n,0n],withdrawal:[0n,0n]};
  for(const row of input.ledger.rows){
    const {kind,event,day:d,text}=row;
    if(base.template&&beforeOpening(base,d))continue;
    ledgerCounts[kind]=(ledgerCounts[kind]||0)+1;
    if(!['deposit','withdrawal','dividend'].includes(kind))continue;
    const amount=BigInt(kind==='deposit'?row.credit:kind==='withdrawal'?row.debit:0);
    const chosen=decisionOn(decisions,event,day)||base.allocations[event]||(auto?{amount:kind==='dividend'?0n:d>='1405/09/08'?amount:0n,note:'تخصیص پیش‌فرض بر اساس تاریخ تغییر رویه؛ قابل اصلاح',source:'خودکار'}:null)||(base.autoIndex&&kind==='dividend'?{amount:0n,note:'سند سود نقدی در مانده حساب لحاظ شده است؛ مبلغ جداگانه اضافه نمی‌شود.',source:'دفتر حسابداری'}:null);
    if(flows[kind])flows[kind][0]+=amount;
    if(!chosen){
      pending.push({key:event,kind,amount,day:d,label:text});
      continue;
    }
    if(flows[kind])flows[kind][1]+=BigInt(chosen.amount);
    audits.push({...chosen,kind,day:d,label:text,document:event,total:flows[kind]?amount:BigInt(row.credit)-BigInt(row.debit)});
  }
  if(auto)for(const [i,t] of input.trades.entries()){
    if(!['توسکا','شتوکا','کالا'].includes(t.key)||t.day<'1405/09/08'||beforeOpening(base,t.day))continue;
    const event=await digestFields(['transfer',t.day,t.key,t.side,BigInt(t.net),BigInt(t.quantity)]), kind=t.side==='فروش'?'deposit':'withdrawal';
    const chosen=decisionOn(decisions,event,day)||{amount:BigInt(t.net),source:'خودکار',note:'انتقال داخلی بین سبدها؛ قابل اصلاح'};
    flows[kind][1]+=BigInt(chosen.amount);
    audits.push({...chosen,kind,day:t.day,label:t.symbol+' · '+t.side,document:event,total:0n,limit:BigInt(t.net)});
  }
  for(const row of input.holdings){
    const amount=BigInt(row.last_dividend||0);
    if(!amount)continue;
    const key=ids.get(row.tse_id)||row.key;
    // Keep Python's reference fingerprint format identical across deployments.
    const event=await digestFields(['dividend',key,amount]);
    if(events.has(event))continue;
    let chosen=decisionOn(decisions,event,day);
    if(!base.template&&day===anchorDay&&!base.historicalDividend)chosen={amount:excludeDividend.has(key)?0n:amount,
      note:'تعدیل J57/J58 و ثبت سابقه مرجع'};
    const earlier=[...events.entries()].filter(([,v])=>v.key===key&&!v.superseded);
    if(auto&&!chosen)chosen={amount,note:'آخرین سود مجمع کارگزاری؛ تاریخ مشاهده',source:'خودکار'};
    if(!chosen){
      pending.push({key:event,kind:'reported_dividend',amount,day,label:row.symbol,
        prior:earlier.map(([eventId,old])=>({event:eventId,amount:old.reported,day:old.day}))});
      continue;
    }
    if(chosen.treatment==='replace'){
      const old=events.get(chosen.replaces);
      if(!old||old.key!==key)
        throw new InputError('رویداد سود نقدی قابل اصلاح در این تاریخ یافت نشد.');
      events.set(chosen.replaces,{...old,amount:0,superseded:true});
    }
    events.set(event,{...chosen,event,key,symbol:row.symbol,reported:amount,day});
  }
  if(pending.length)return {pending};
  const idx=Object.keys(input.index).filter(key=>key<=day).sort().at(-1);
  const index=input.index[idx].value;
  const market=Number(index)/Number(base.index)-1;
  const groups=[false,true].map((selected,i)=>{
    const choose=r=>!selected||!excluded.has(r.key);
    const nav0=sumOf(base.holdings.filter(choose),'net_market_value')+BigInt(base.cash);
    const value=sumOf(input.holdings.filter(choose),'net_market_value');
    const cash=BigInt(input.ledger.cash);
    const nav=value+cash;
    const deposits=flows.deposit[i], withdrawals=flows.withdrawal[i];
    const dividends=sumOf([...events.values()].filter(choose),'amount');
    const profit=nav-nav0-deposits+withdrawals+dividends;
    const duration=auto?ordinal(day)-ordinal(base.date)+(base.openingDay?1:0):1;
    const weighted=audits.filter(x=>['deposit','withdrawal'].includes(x.kind)).reduce((n,x)=>n+(x.kind==='deposit'?1:-1)*Number(i?x.amount:x.total)*Math.max(0,ordinal(day)-ordinal(x.day))/Math.max(1,duration),0);
    const denominator=Number(nav0)+(auto?(i?weighted:0.5*Number(deposits-withdrawals)):0);
    if(denominator<=0)throw new InputError('مخرج بازده معتبر نیست؛ تخصیص منابع را بررسی کنید.');
    const rate=Number(profit)/denominator;
    return {nav0,nav,value,cash,deposits,withdrawals,dividends,profit,rate,denominator,excess:rate-market};
  });
  return {pending:[],report:{groups,index,index_day:idx,market,weighted:auto,policy:auto?'مرجع ۲۵ آذر · بازده وزنی':base.template?'مبنای مستقل اکسل':'مرجع اکسل · ۱٫۰',cash_audit:audits,
    dividend_audit:[...events.values()],ledger_counts:ledgerCounts,holding_keys:input.holdings.map(h=>h.key)},events};
}

export async function parseOpeningTemplate(book){
  const settings=book.get('مبنا'), assets=book.get('دارایی ها'), history=book.get('سودهای پیشین');
  if(!settings||!assets||clean(settings[4]?.[1])!=='CP-OPENING-1')throw new InputError('قالب مبنای نبض سرمایه معتبر نیست. قالب جدید را دریافت کنید.');
  const date=jalali(settings[5]?.[2]), cash=ir(settings[6]?.[2]), index=amountText(settings[7]?.[2]), index_date=jalali(settings[8]?.[2]);
  if(date!=='1404/12/29'&&!date.startsWith('1405/'))throw new InputError('تاریخ مبنا باید پایان سال ۱۴۰۴ یا یک روز از سال ۱۴۰۵ باشد.');
  if(Number(index)<=0||index_date>date)throw new InputError('شاخص مبنا باید مثبت و تاریخ آن حداکثر برابر تاریخ مبنا باشد.');
  const holdings=[], seen=new Set(), histSeen=new Set(), historicalDividend=[];
  for(const [i,row] of assets.slice(6).entries()){
    const data=row.slice(1,5);
    if(!data.some(v=>clean(v)!==''))continue;
    const symbol=clean(row[1]), key=keyOf(symbol), quantity=ir(row[2]), net_market_value=ir(row[3]);
    if(!symbol||seen.has(key)||quantity<=0n||net_market_value<0n)throw new InputError('نماد تکراری یا اطلاعات دارایی نامعتبر در ردیف '+(i+7)+' شیت دارایی ها.');
    seen.add(key);holdings.push({symbol,key,quantity,net_market_value,company:clean(row[4])});
  }
  for(const [i,row] of (history||[]).slice(6).entries()){
    if(!row.slice(1,4).some(v=>clean(v)!==''))continue;
    const symbol=clean(row[1]), key=keyOf(symbol), reported=ir(row[2]);
    if(!symbol||reported<=0n||histSeen.has(key+'|'+reported))throw new InputError('سابقه سود نقدی نامعتبر یا تکراری در ردیف '+(i+7)+' شیت سودهای پیشین.');
    histSeen.add(key+'|'+reported);
    historicalDividend.push({symbol,key,reported,amount:0n,day:date,note:clean(row[3])||'سود پیش از مبنا؛ خارج از بازده دوره',source:'قالب مبنا'});
  }
  if([false,true].some(selected=>sumOf(holdings.filter(h=>!selected||!excluded.has(h.key)),'net_market_value')+cash<=0n))
    throw new InputError('ارزش خالص مبنای کل و منتخب باید مثبت باشد.');
  return {template:true,day:date,initial:{template:true,date,cash,holdings,index,index_date,allocations:{},historicalDividend}};
}
export function parseUserOpening(rows){
  const header=rows.findIndex(row=>['ردیف','نام شرکت','نماد','تعداد','قیمت','دارایی مالی'].every((name,i)=>clean(row[i])===name));
  if(header<0||header>30)throw new InputError('ستون‌های شیت ابتدای دوره باید شامل ردیف، نام شرکت، نماد، تعداد، قیمت و دارایی مالی باشند.');
  const findLabel=label=>rows.slice(0,header).find(r=>clean(r[0])===label)?.[1];
  const date=jalali(findLabel('تاریخ')),cash=ir(findLabel('مانده حساب'));
  if(!date.startsWith('1405/')&&date!=='1404/12/29')throw new InputError('تاریخ ابتدای دوره باید در سال ۱۴۰۵ یا پایان سال قبل باشد.');
  const holdings=[],seen=new Set();let controlTotal=null,controlSelected=null;
  for(const [i,row] of rows.slice(header+1).entries()){
    const n=header+i+2,label=clean(row[1]),symbol=clean(row[2]),key=keyOf(symbol);
    if(label==='جمع کل'){if(clean(row[5])!=='')controlTotal=ir(row[5]);continue;}
    if(label.startsWith('جمع')&&['شتوکا','کالا','توسکا'].every(k=>label.includes(k))){if(clean(row[5])!=='')controlSelected=ir(row[5]);continue;}
    if(!row.slice(0,6).some(v=>clean(v)!==''))continue;
    if(!symbol||seen.has(key))throw new InputError('نماد خالی یا تکراری در ردیف '+n+' شیت ابتدای دوره.');
    const quantity=ir(row[3]),price=ir(row[4]),net_market_value=quantity*price;
    if(quantity<0n||price<0n)throw new InputError('تعداد یا قیمت نامعتبر در ردیف '+n+' شیت ابتدای دوره.');
    if(clean(row[5])!==''&&ir(row[5])!==net_market_value)throw new InputError('دارایی مالی با حاصل تعداد ضربدر قیمت برابر نیست؛ ردیف '+n+' شیت ابتدای دوره.');
    seen.add(key);holdings.push({symbol,key,quantity,price,net_market_value,company:label});
  }
  const total=sumOf(holdings,'net_market_value'),selected=sumOf(holdings.filter(h=>!excluded.has(h.key)),'net_market_value');
  if(controlTotal!==null&&total!==controlTotal||controlSelected!==null&&selected!==controlSelected)throw new InputError('جمع کنترل شیت ابتدای دوره با حاصل تعداد ضربدر قیمت مطابقت ندارد.');
  if(total+cash<=0n||selected+cash<=0n)throw new InputError('ارزش خالص مبنای کل و منتخب باید مثبت باشد.');
  return {template:true,day:date,initial:{template:true,autoIndex:true,openingDay:date.startsWith('1405/'),date,cash,holdings,index:null,index_date:null,allocations:{},historicalDividend:[]}};
}
export async function parseReference(file){
  if(!/\.xlsx$/i.test(file.name))throw new InputError('برای ثبت مبنا، فایل مرجع XLSX را انتخاب کنید.');
  const book=new Map((await readXlsx(file.bytes)).map(rows=>[clean(rows.sheetName),rows]));
  if(book.has('مبنا'))return parseOpeningTemplate(book);
  if(book.has('ابتدای دوره')&&!book.has('انتهای دوره'))return parseUserOpening(book.get('ابتدای دوره'));
  const names=['ابتدای دوره','انتهای دوره','گردش حساب','واریز و برداشت','محاسبات'];
  const [start,end,accounts,flows,calc]=names.map(n=>book.get(n));
  if(!start||!end||!accounts||!flows||!calc)
    throw new InputError('این فایل، اکسل مرجع نیست. فایل «وضعیت پرتفوی بورسی ۱۴۰۵٫۰۹٫۲۲» با پنج شیت اصلی را انتخاب کنید.');
  const day=jalali(end[0]?.[0]), basisDate=jalali(start[0]?.[0]);
  if(day!==anchorDay||basisDate!=='1404/12/29')throw new InputError('فایل مرجع باید وضعیت ۲۲ آذر ۱۴۰۵ و مبنای ۲۹ اسفند ۱۴۰۴ را داشته باشد.');
  const ledger=await parseLedger(accounts,day);
  const cash=ledger.opening;
  if(start[2]?.[1]!=null&&ir(start[2][1])!==cash)
    throw new InputError('مانده افتتاحیه شیت مبنا با سند افتتاحیه همخوان نیست.');
  const holdings=start.slice(5,17).map(r=>{
    const [quantity,price,cached]=r.slice(3,6).map(ir);
    if(price*quantity!==cached)throw new InputError('ارزش ذخیره‌شده دارایی ابتدای دوره با تعداد و قیمت نمی‌خواند.');
    const symbol=clean(r[2]);
    return {company:clean(r[1]),symbol,key:keyOf(symbol),quantity,price,net_market_value:cached};
  });
  const historical=end.slice(2,56).map(r=>{
    const symbol=clean(r[0]);
    if(!symbol)throw new InputError('یکی از ردیف‌های شیت انتهای دوره فاقد نماد است.');
    return {symbol,key:keyOf(symbol),tse_id:'',quantity:ir(r[2]),closing_price:ir(r[3]),
      average_price:ir(r[4]),total_breakeven_price:ir(r[5]),acquisition_cost:ir(r[6]),
      net_market_value:ir(r[7]),total_dividend:ir(r[8]),last_dividend:ir(r[9]),
      realized_pnl:ir(r[10]),unrealized_pnl:ir(r[11]),unrealized_return:amountText(r[12]),
      total_pnl:ir(r[13]),total_return:amountText(r[14]),reported_weight:amountText(r[1]),
      corrected_dividend:r[15]==null?null:ir(r[15])};
  });
  const allocations={};
  const totals={deposit:[0n,0n],withdrawal:[0n,0n]};
  const flowRows=new Map();
  for(const record of ledger.rows){
    if(!['deposit','withdrawal'].includes(record.kind))continue;
    const desc=clean(record.text).toLowerCase();
    const idx=JSON.stringify([record.day,desc,String(record.kind==='deposit'?record.credit:record.debit),record.kind]);
    if(!flowRows.has(idx))flowRows.set(idx,[]);
    flowRows.get(idx).push(record);
  }
  for(let i=2;i<15;i++){
    const row=flows[i]||[];
    for(const [offset,kind] of [[0,'deposit'],[5,'withdrawal']]){
      if(!parseDate.test(clean(row[offset])))continue;
      const date=jalali(row[offset]), desc=clean(row[offset+1]).toLowerCase(), amount=ir(row[offset+2]);
      const idx=JSON.stringify([date,desc,String(amount),kind]);
      const found=flowRows.get(idx)?.shift();
      if(!found)throw new InputError('یکی از ردیف‌های تخصیص تاریخی با گردش حساب تطبیق ندارد.');
      const selected=i===2&&kind==='deposit'?amount:0n;
      allocations[found.event]={amount:selected,note:clean(row[offset+3]),
        source:'واریز و برداشت!'+(kind==='deposit'?'C':'H')+(i+1)};
      totals[kind][0]+=amount;
      totals[kind][1]+=selected;
    }
  }
  if(totals.deposit[0]!==ir(flows[15]?.[2])||totals.withdrawal[0]!==ir(flows[14]?.[7])||
      totals.deposit[1]!==ir(flows[16]?.[2])||totals.withdrawal[1]!==ir(flows[15]?.[7]))
    throw new InputError('جریان‌های نقدی تطبیق‌یافته با جمع‌های اکسل مرجع همخوان نیستند.');
  const idx=ir(calc[5]?.[1]), marketRef=ir(calc[5]?.[3]);
  if(idx<=0||marketRef<=0)throw new InputError('شاخص مبنا یا شاخص ۲۲ آذر معتبر نیست.');
  const initial={date:basisDate,cash,holdings,allocations,index:idx,index_date:'1404/12/06',index_ref:marketRef,
    alternate:[ir(flows[16]?.[3]),ir(flows[15]?.[8])]};
  const data={holdings:historical,ledger,index:{[day]:{value:marketRef,gregorian:null}}};
  const evaluated=await valueReport(day,data,initial,new Map(),{},new Map());
  if(evaluated.pending.length)throw new InputError('بعضی از اسناد یا سودهای نقدی مبنا نیاز به بررسی دارند.');
  for(let i=0;i<2;i++){
    const group=evaluated.report.groups[i];
    const expected=[ir(start[i?18:17]?.[5])+cash,ir(end[i?57:56]?.[7]),ir(end[i?57:56]?.[9])];
    if(group.nav0!==expected[0]||group.value!==expected[1]||group.dividends!==expected[2])
      throw new InputError('خروجی محاسبه با جمع‌های کنترلی اکسل مرجع تطبیق ندارد.');
  }
  return {day,initial,data,result:evaluated.report};
}
