import {InputError} from './xlsx.js';
import {anchorDay,digestBytes,ir,clean,jalali,safeJson,parseDaily,valueReport,parseReference,decisionOn,referenceEvents,beforeOpening,checkOpeningCash} from './finance.js?v=2.5.0';
const stateKey='archive/catalog-v1.json.gz';
const srcPath=hash=>'archive/original/'+hash+'.xlsx';
const serialized=x=>JSON.stringify(x,safeJson);
const sortedDays=state=>Object.keys(state.days).sort();
const activeOf=record=>record.active_id?record.versions.find(v=>v.id===record.active_id):record.versions.at(-1);
const sameSignature=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>a[k].sha256===b[k]?.sha256);
const wireToB64=bytes=>{
  let out='';
  for(let i=0;i<bytes.length;i+=0x6000)out+=btoa(String.fromCharCode(...bytes.subarray(i,i+0x6000)));
  return out;
};
const fromB64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const gzip=raw=>new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();

export async function readCatalog(bucket){
  const found=await bucket.get(stateKey);
  if(!found)return {etag:null,state:null};
  const json=await new Response(found.body.pipeThrough(new DecompressionStream('gzip'))).json();
  return {etag:found.etag,state:json};
}
export async function saveCatalog(bucket,state,etag){
  const condition=etag?new Headers({'If-Match':'"'+etag+'"'}):new Headers({'If-None-Match':'*'});
  const put=await bucket.put(stateKey,await gzip(serialized(state)),{onlyIf:condition,httpMetadata:{contentType:'application/gzip'}});
  if(put===null)throw new InputError('گزارش دیگری هم‌زمان ثبت شد. صفحه را تازه‌سازی و دوباره تلاش کنید.',409);
}

function pairLedger(rows){
  return new Map(rows.filter(r=>r.event).map(r=>[r.event,r]));
}
function ledgerDifference(input,earlier,yearDay){
  if(!earlier)return [];
  const current=new Set([...pairLedger(input.ledger.rows)].filter(([,r])=>r.day<=yearDay).map(([k])=>k));
  return [...earlier.keys()].filter(k=>!current.has(k)).concat([...current].filter(k=>!earlier.has(k))).sort();
}
async function reconciliationKey(day,diff){
  return digestBytes(new TextEncoder().encode(JSON.stringify([day,diff])));
}
function recordCalculation(state,version,result){
  const signature=serialized(result);
  const old=version.calculations.find(c=>serialized(c.result)===signature);
  if(old)return old.id;
  const id=state.nextCalculation++;
  version.calculations.push({id,computed:new Date().toISOString(),result:JSON.parse(signature)});
  return id;
}
function findCalculation(day,id){
  for(const version of day.versions){
    const c=version.calculations.find(c=>c.id===id);
    if(c)return {version,c};
  }
  return null;
}
function canonicalInput(data,ids){
  return {...data,holdings:data.holdings.map(h=>({...h,key:ids.get(h.tse_id)||h.key}))};
}
async function recalculate(state){
  let events=state.baseline.template?await referenceEvents(state.baseline.historicalDividend):new Map(), latestLedger=null, lastDay='', blocker=null;
  const decisions=state.decisions;
  if(!state.baseline.historicalDividend){
    const original=state.days[anchorDay]?.versions[0]?.calculations[0]?.result;
    if(original?.dividend_audit)state.baseline.historicalDividend=original.dividend_audit;
  }
  const ids=new Map();
  for(const day of sortedDays(state)){
    const row=state.days[day], version=activeOf(row);
    for(const h of version.input.holdings)if(h.tse_id&&!ids.has(h.tse_id))ids.set(h.tse_id,h.key);
    const input=canonicalInput(version.input,ids);
    if(!state.baseline.template&&day===anchorDay){
      events=state.baseline.historicalDividend?await referenceEvents(state.baseline.historicalDividend):new Map();
      blocker=null;latestLedger=null;
    }
    const diff=ledgerDifference(input,latestLedger,lastDay);
    const reconciliation=diff.length?await reconciliationKey(day,diff):null;
    const confirmed=reconciliation?decisionOn(decisions,reconciliation,day):null;
    if(state.baseline.autoIndex){
      for(const [id,event] of await referenceEvents((state.supplementalDividends||[]).filter(e=>e.day<=day)))
        if(!events.has(id))events.set(id,event);
    }
    const valuation=await valueReport(day,input,state.baseline,events,decisions,ids);
    const pending=valuation.pending;
    if(state.baseline.autoIndex&&!Array.isArray(input.trades)&&!state.historyReviewed&&day===sortedDays(state)[0]){
      pending.push({key:'initial-dividend-history',kind:'history_review',amount:0,day,label:'تأیید سوابق سود نقدی پیش از نخستین گزارش: سود نقدی نمادهای خارج‌شده یا حذف‌شده از ستون آخرین سود مجمع را فقط در صورت داشتن سند وارد کنید.'});
    }
    if(diff.length&&!confirmed)pending.push({key:reconciliation,kind:'ledger_reconciliation',amount:0,day,
      label:diff.length+' رکورد بخش مشترک گردش حساب با '+lastDay+' تفاوت دارد. فایل هماهنگ یا توضیح مستند ثبت کنید.'});
    if(blocker)pending.push({key:'',kind:'dependency',amount:0,day,label:'ابتدا گزارش بازِ '+blocker+' را بررسی کنید.'});
    if(pending.length){
      const found=findCalculation(row,row.result_id);
      let fallback=null;
      if(found&&found.version!==version&&!blocker){
        const priorInput=canonicalInput(found.version.input,ids);
        const oldDiff=ledgerDifference(priorInput,latestLedger,lastDay);
        const oldConfirmed=oldDiff.length?decisionOn(decisions,await reconciliationKey(day,oldDiff),day):null;
        if(!oldDiff.length||oldConfirmed){
          const prior=await valueReport(day,priorInput,state.baseline,events,decisions,ids);
          if(!prior.pending.length){
            if(oldConfirmed)prior.report.ledger_reconciliation=oldConfirmed.note;
            fallback=recordCalculation(state,found.version,prior.report);
          }
        }
      }
      row.pending=pending;
      row.result_id=fallback;
      row.fallback=Boolean(fallback);
      blocker ||= day;
      continue;
    }
    if(confirmed)valuation.report.ledger_reconciliation=confirmed.note;
    row.result_id=recordCalculation(state,version,valuation.report);
    row.pending=[];
    row.fallback=false;
    events=valuation.events;
    latestLedger=pairLedger(input.ledger.rows);
    lastDay=day;
  }
}
function apiReport(day, calc, details){
  if(!calc)return null;
  const {version,c}=calc;
  // Do not transmit calculation-only fingerprint state in list views.
  const base={...c.result,day,version:version.version,computed:c.computed,id:c.id};
  if(!details)return {day,groups:base.groups,market:base.market};
  return {...base,import_id:version.id,holdings:version.input.holdings.map((row,i)=>({
    ...row,key:base.holding_keys[i]||row.key,
  })),ledger:version.input.ledger.rows,trades:version.input.trades??null};
}

export function stateView(state,requested,rev){
  if(!state)return {archive:[],log:[],selected:null,latest:null,initialized:false};
  const keys=sortedDays(state).reverse();
  const ready=keys.filter(k=>state.days[k].result_id&&(!state.days[k].pending.length||state.days[k].fallback));
  const archive=keys.map(day=>{
    const d=state.days[day], active=activeOf(d), published=findCalculation(d,d.result_id)?.version.id??null;
    const versions=d.versions.slice().reverse().map(v=>({id:v.id,day,version:v.version,uploaded:v.uploaded,
      active:v.id===active.id,files:v.files,calculations:v.calculations.slice().reverse().map(({id,computed})=>({id,computed}))}));
    return {day,versions,pending:d.pending,import_id:active.id,result_id:d.result_id,
      fallback:d.fallback,published_import:published};
  });
  const latestUpload=archive.flatMap(d=>d.versions).reduce((last,v)=>!last||v.uploaded>last.uploaded?v:last,null);
  const {allocations,historicalDividend,...opening}=state.baseline;
  const result={opening,archive,extraBases:(state.extraBases||[]).map(b=>({id:b.id,date:b.date,openingDay:b.openingDay,source:b.source,index:b.index,index_date:b.index_date})),log:state.logs.slice(-10).reverse(),selected:null,latest:ready[0]||null,initialized:true,
                latest_upload:latestUpload?{day:latestUpload.day,uploaded:latestUpload.uploaded}:null};
  let day=requested||ready[0], found;
  if(rev){
    day=keys.find(k=>findCalculation(state.days[k],rev));
    if(!day)throw new InputError('نسخه محاسبه پیدا نشد.');
    found=findCalculation(state.days[day],rev);
  }
  if(!day)return result;
  const record=state.days[day];
  if(!record)throw new InputError('برای تاریخ انتخاب‌شده گزارشی ثبت نشده است.');
  if(record.pending.length&&!rev)result.requested=day;
  found ||= findCalculation(record,record.result_id);
  if(!found)return result;
  const previous=ready.find(k=>k<day);
  const history=ready.filter(k=>k<day).reverse().map(k=>apiReport(k,findCalculation(state.days[k],state.days[k].result_id),false));
  history.push(apiReport(day,found,false));
  const macro=state.baseline.template?null:ready.filter(k=>k>anchorDay).reverse().map(k=>activeOf(state.days[k]).input.index[anchorDay]?.value).find(Boolean);
  return {...result,selected:apiReport(day,found,true),
    previous:previous?apiReport(previous,findCalculation(state.days[previous],state.days[previous].result_id),true):null,
    history,opening,macro_reference:macro,archived:Boolean(rev),fallback:record.fallback&&!rev};
}
export async function importDocuments(bucket,state,etag,inputs,manualDay){
  if(!state)throw new InputError('مبنای مالی هنوز آماده نشده است.',503);
  let body;
  try{
    body=await parseDaily(inputs,manualDay);
    if(state.baseline.template){
      checkOpeningCash(state.baseline,body.day,body.raw.ledger);
      if(state.baseline.autoIndex){
        const date=Object.keys(body.index).filter(d=>beforeOpening(state.baseline,d)).sort().at(-1);
        if(!date)throw new InputError('در فایل شاخص، مشاهده معتبری پیش از تاریخ ابتدای دوره موجود نیست.');
        const value=body.index[date].value;
        if(state.baseline.index!=null&&(date!==state.baseline.index_date||Number(value)!==Number(state.baseline.index)))throw new InputError('شاخص مبنای فایل جدید با شاخص ثبت‌شده متفاوت است؛ فایل شاخص همسان را وارد کنید.');
        state.baseline.index=value;state.baseline.index_date=date;
      }
    }else if(BigInt(body.raw.ledger.opening)!==BigInt(state.baseline.cash))
      throw new InputError('مانده افتتاحیه ورودی با مانده ثابت ابتدای سال برابر نیست.');
  }catch(error){
    if(error instanceof InputError){
      state.logs.push({stamp:new Date().toISOString(),message:error.message});
      await saveCatalog(bucket,state,etag);
    }
    throw error;
  }
  const {day,files,raw,original,index}=body;
  const record=state.days[day]??={versions:[],pending:[],fallback:false,result_id:null};
  const repeated=record.versions.find(v=>sameSignature(v.files,files));
  if(repeated)return {day,id:repeated.id,duplicate:true,needs_review:repeated===activeOf(record)&&Boolean(record.pending.length)};
  const id=state.nextImport++;
  const version={id,version:record.versions.length+1,uploaded:new Date().toISOString(),files,input:raw,calculations:[]};
  record.versions.push(version);
  delete record.active_id;
  await recalculate(state);
  await Promise.all(Object.entries(files).map(([role,meta])=>bucket.put(srcPath(meta.sha256),original[role])));
  await bucket.put('archive/normalized-index/'+files.index.sha256+'.json.gz',await gzip(serialized(index)));
  await saveCatalog(bucket,state,etag);
  return {id,day,duplicate:false,needs_review:Boolean(record.pending.length)};
}
export async function approvals(bucket,state,etag,id,entries){
  const day=sortedDays(state).find(k=>activeOf(state.days[k]).id===id);
  if(!day)throw new InputError('نسخه گزارش تغییر کرده است. گزارش فعال را دوباره انتخاب کنید.');
  const d=state.days[day];
  const options=new Map(d.pending.filter(r=>r.key).map(r=>[r.key,r]));
  if(d.pending.some(r=>!r.key)||!entries||!Object.keys(entries).length||!Object.keys(entries).every(k=>options.has(k)))
    throw new InputError('اقلام انتخاب‌شده با وضعیت گزارش همخوان نیست.');
  for(const [key,entry] of Object.entries(entries)){
    const option=options.get(key), note=clean(entry?.note), amount=ir(entry?.amount);
    if(note.length<5||note.length>500)throw new InputError('برای هر تأیید، دلیل مستند بین ۵ تا ۵۰۰ نویسه لازم است.');
    if(amount<0||amount>BigInt(option.amount))throw new InputError('مبلغ تأییدشده باید بین صفر و مبلغ سند باشد.');
    if(option.kind==='history_review'){
      const records=entry.history||[];
      if(!Array.isArray(records)||records.length>100)throw new InputError('حداکثر ۱۰۰ سابقه سود نقدی قابل ثبت است.');
      const current=activeOf(d).input.holdings;
      const seen=new Set(),supplemental=[];
      for(const rec of records){
        const symbol=clean(rec.symbol),key=symbol.replaceAll(' ','');
        const date=jalali(rec.day),reported=ir(rec.reported),recognized=ir(rec.recognized);
        if(!symbol||beforeOpening(state.baseline,date)||date>day||reported<=0n||recognized<0n||recognized>reported)
          throw new InputError('سابقه سود نقدی باید داخل دوره و با مبلغ معتبر باشد.');
        const token=key+'|'+reported;
        if(seen.has(token)||current.some(h=>h.key===key&&BigInt(h.last_dividend||0)===reported))
          throw new InputError('سابقه سود نقدی تکراری یا در فایل روزانه موجود است: '+symbol);
        seen.add(token);supplemental.push({symbol,key,day:date,reported,amount:recognized,note,source:'سابقه تکمیلی تأییدشده'});
      }
      state.supplementalDividends=supplemental;state.historyReviewed=true;
    }
    const eventDay=['deposit','withdrawal','dividend'].includes(option.kind)?option.day:day;
    const decided={amount,note,day:eventDay,source:'تأیید کارشناس'};
    if(option.kind==='reported_dividend'){
      const treatment=entry.treatment||'new';
      if(!['new','replace','ignore'].includes(treatment))throw new InputError('نوع رویداد سود نقدی را تعیین کنید.');
      if(treatment==='ignore'&&amount!==0n)throw new InputError('برای رویداد بدون افزایش، مبلغ را صفر وارد کنید.');
      if(treatment==='replace'&&!option.prior?.some(r=>r.event===entry.replaces))
        throw new InputError('رویداد قبلی مورد اصلاح را انتخاب کنید.');
      decided.treatment=treatment;
      if(treatment==='replace')decided.replaces=entry.replaces;
    }
    const before=state.decisions[key];
    state.decisions[key]=[...(Array.isArray(before)?before:before?[before]:[]),decided].sort((a,b)=>a.day.localeCompare(b.day));
    state.approvals.push({key,import:id,stamp:new Date().toISOString(),decision:decided});
  }
  await recalculate(state);
  await saveCatalog(bucket,state,etag);
  return {day,needs_review:Boolean(d.pending.length)};
}

export function getFileMeta(state,id,role){
  if(Number(id)===0&&role==='reference')return state.baseline.source||null;
  for(const day of Object.values(state.days)){
    const version=day.versions.find(v=>v.id===id);
    if(version)return version.files[role]||null;
  }
  return null;
}
function allFiles(state){
  return [...new Set([state.baseline?.source?.sha256,...(state.extraBases||[]).map(b=>b.source.sha256),...Object.values(state.days).flatMap(entry=>entry.versions.flatMap(v=>Object.values(v.files).map(f=>f.sha256)))].filter(Boolean))];
}
export async function initializeCatalog(bucket,payload){
  if((await readCatalog(bucket)).state)throw new InputError('مبنای مالی پیش‌تر ثبت شده است.',409);
  const {state,originals}=payload;
  if(state?.schema!==1||!state.baseline||!(state.baseline.template?state.baseline.source&&state.days:state.days?.[anchorDay])||!originals||typeof originals!=='object')
    throw new InputError('پشتیبان یا مبنای مالی معتبر نیست.');
  const restored=stateView(state);
  if(!state.baseline.template&&(!restored.latest||!restored.selected))throw new InputError('گزارش معتبری در پشتیبان یافت نشد.');
  for(const hash of allFiles(state)){
    if(!/^[a-f0-9]{64}$/.test(hash)||typeof originals[hash]!=='string')
      throw new InputError('پشتیبان فاقد یکی از فایل‌های اصلی است.');
    const bytes=fromB64(originals[hash]);
    if(await digestBytes(bytes)!==hash)throw new InputError('کنترل یکپارچگی فایل پشتیبان ناموفق بود.');
    await bucket.put(srcPath(hash),bytes);
  }
  for(const [hash,index] of Object.entries(payload.indexes||{})){
    if(/^[a-f0-9]{64}$/.test(hash)&&Object.hasOwn(originals,hash))
      await bucket.put('archive/normalized-index/'+hash+'.json.gz',await gzip(serialized(index)));
  }
  if(payload.openingIndex)await publishIndex(bucket,payload.openingIndex);
  await saveCatalog(bucket,state,null);
  return {initialized:true,latest:restored.latest,days:restored.archive.length};
}
export function backupStream(bucket,state){
  const encode=new TextEncoder();
  async function* chunks(){
    yield encode.encode('{"state":'+serialized(state)+',"originals":{');
    let first=true;
    for(const hash of allFiles(state)){
      const f=await bucket.get(srcPath(hash));
      if(!f)throw new Error('Missing archived workbook');
      const chunk=wireToB64(new Uint8Array(await f.arrayBuffer()));
      yield encode.encode((first?'':',')+JSON.stringify(hash)+':'+JSON.stringify(chunk));
      first=false;
    }
    yield encode.encode('},"indexes":{');
    first=true;
    const indexHashes=new Set(Object.values(state.days).flatMap(d=>d.versions.map(v=>v.files.index?.sha256)).filter(Boolean));
    for(const hash of indexHashes){
      const index=await readIndexObject(bucket,normalizedIndexPath(hash));
      if(!index)continue;
      yield encode.encode((first?'':',')+JSON.stringify(hash)+':'+serialized(index));
      first=false;
    }
    const openingIndex=await readIndexObject(bucket,openingIndexKey);
    yield encode.encode('},"openingIndex":'+serialized(openingIndex)+'}');
  }
  const iterator=chunks();
  return new ReadableStream({
    async pull(controller){
      try{
        const next=await iterator.next();
        if(next.done)controller.close();else controller.enqueue(next.value);
      }catch(error){controller.error(error);}
    },
    cancel(){return iterator.return();}
  }).pipeThrough(new CompressionStream('gzip'));
}

export async function registerReference(bucket,file){
  const imported=await parseReference(file);
  const now=new Date().toISOString();
  const sha256=await digestBytes(file.bytes);
  if(imported.template){
    const baseline={...imported.initial,source:{name:file.name,sha256,bytes:file.bytes.byteLength}};
    const catalog={schema:1,baseline,days:{},decisions:{},approvals:[],logs:[],nextImport:1,nextCalculation:1};
    await bucket.put(srcPath(sha256),file.bytes);await saveCatalog(bucket,catalog,null);
    return {day:imported.day,template:true};
  }
  const calc={id:1,computed:now,result:imported.result};
  const v={id:1,version:1,uploaded:now,input:imported.data,calculations:[calc],
    files:{reference:{name:file.name,sha256,bytes:file.bytes.byteLength}}};
  const catalog={schema:1,baseline:{...imported.initial,historicalDividend:imported.result.dividend_audit},days:{
    [imported.day]:{versions:[v],result_id:calc.id,pending:[],fallback:false},
  },decisions:{},approvals:[],logs:[],nextImport:2,nextCalculation:2};
  await bucket.put(srcPath(sha256),file.bytes);
  await saveCatalog(bucket,catalog,null);
  return {day:imported.day,selected:calc.id};
}

const openingIndexKey='archive/opening-index.json.gz';
const normalizedIndexPath=hash=>'archive/normalized-index/'+hash+'.json.gz';
async function readIndexObject(bucket,path){
  const found=await bucket.get(path);
  return found?await new Response(found.body.pipeThrough(new DecompressionStream('gzip'))).json():null;
}
export async function publishIndex(bucket,index,key=openingIndexKey){
  if(index&&Object.keys(index).length)await bucket.put(key,await gzip(serialized(index)));
}
export async function marketSeries(bucket,state,day,revision){
  if(!state)return [];
  const selected=stateView(state,day,revision)?.selected;
  if(!selected)return [];
  const meta=getFileMeta(state,selected.import_id,'index');
  const chartIndex=(meta?await readIndexObject(bucket,normalizedIndexPath(meta.sha256)):null)||
    await readIndexObject(bucket,openingIndexKey)||{};
  return Object.entries(chartIndex)
    .filter(([date])=>date.startsWith('1405/')&&date<=selected.day&&(!state.baseline.template||date>=state.baseline.date))
    .sort(([x],[y])=>x.localeCompare(y))
    .map(([day,row])=>({day,market:Number(row.value)/Number(state.baseline.index)-1}));
}
export function backupPreview(payload,state){
  const entries=payload?.state;
  if(entries?.schema!==1||!entries.days||!entries.baseline||!payload.originals)
    throw new InputError('ساختار نسخه پشتیبان نبض سرمایه معتبر نیست.');
  if(entries.baseline.date!==state.baseline.date||(String(entries.baseline.index)!==String(state.baseline.index)&&!(entries.baseline.autoIndex&&state.baseline.autoIndex&&(entries.baseline.index==null||state.baseline.index==null)))||
      String(entries.baseline.cash)!==String(state.baseline.cash))
    throw new InputError('مبنای نسخه پشتیبان با سال مالی فعال یکسان نیست.');
  if(Boolean(entries.baseline.template)!==Boolean(state.baseline.template)||entries.baseline.template&&entries.baseline.source?.sha256!==state.baseline.source?.sha256)throw new InputError('قالب مبنای پشتیبان با مبنای فعال یکسان نیست.');
  let count=0,days=0;
  for(const [day,incoming] of Object.entries(entries.days)){
    if(!/^1405\/\d{2}\/\d{2}$/.test(day)||!Array.isArray(incoming.versions))
      throw new InputError('در نسخه پشتیبان، تاریخ یا نسخه گزارش نامعتبر است.');
    const fresh=incoming.versions.filter(v=>!state.days[day]?.versions.some(old=>sameSignature(old.files,v.files)));
    count+=fresh.length;
    if(fresh.length)days++;
  }
  return {count:count+(entries.extraBases||[]).filter(b=>!(state.extraBases||[]).some(x=>x.id===b.id)).length,days,files:allFiles(entries).length};
}
export async function mergeArchive(bucket,state,etag,payload){
  const summary=backupPreview(payload,state);
  const archives=payload.state;
  if(!summary.count&&!(archives.extraBases||[]).some(b=>!(state.extraBases||[]).some(x=>x.id===b.id)))return summary;
  if(state.baseline.autoIndex&&state.baseline.index==null&&archives.baseline.index!=null){state.baseline.index=archives.baseline.index;state.baseline.index_date=archives.baseline.index_date;}
  // Validate all archival files before publishing a merged catalog.
  const verified=new Map();
  for(const hash of allFiles(archives)){
    if(!/^[a-f0-9]{64}$/.test(hash)||typeof payload.originals[hash]!=='string')
      throw new InputError('نسخه پشتیبان فاقد یکی از فایل‌های اصلی است.');
    const bytes=fromB64(payload.originals[hash]);
    if(await digestBytes(bytes)!==hash)throw new InputError('کنترل یکپارچگی فایل پشتیبان ناموفق بود.');
    verified.set(hash,bytes);
  }
  const relink=new Map();
  for(const [day,old] of Object.entries(archives.days).sort(([a],[b])=>a.localeCompare(b))){
    const current=state.days[day]??={versions:[],pending:[],fallback:false,result_id:null};
    const originalActive=activeOf(current);
    for(const v of old.versions){
      const known=current.versions.find(item=>sameSignature(item.files,v.files));
      if(known){relink.set(v.id,known.id);continue;}
      const id=state.nextImport++;
      relink.set(v.id,id);
      const calculations=v.calculations.map(c=>({...c,id:state.nextCalculation++}));
      const restored={...v,id,version:current.versions.length+1,calculations};
      current.versions.push(restored);
    }
    // A restore retains whichever version was active before the merge.
    if(originalActive&&activeOf(current)!==originalActive)current.active_id=originalActive.id;
  }
  const fingerprint=a=>[a.key,a.stamp,a.decision.day,String(a.decision.amount),a.decision.note].join('|');
  const existing=new Set(state.approvals.map(fingerprint));
  for(const a of archives.approvals||[]){
    if(existing.has(fingerprint(a)))continue;
    const prev=state.decisions[a.key];
    const existingDecisions=Array.isArray(prev)?prev:prev?[prev]:[];
    // Existing published approvals win if the backup disagrees for the same date.
    if(!existingDecisions.some(d=>d.day===a.decision.day))
      state.decisions[a.key]=[...existingDecisions,a.decision].sort((a,b)=>a.day.localeCompare(b.day));
    state.approvals.push({...a,import:relink.get(a.import)??null});
  }
  if(state.baseline.autoIndex&&!state.historyReviewed&&archives.historyReviewed){state.historyReviewed=true;state.supplementalDividends=archives.supplementalDividends||[];}
  state.extraBases??=[];for(const b of archives.extraBases||[])if(!state.extraBases.some(x=>x.id===b.id))state.extraBases.push(b);
  state.dividendDates={...(archives.dividendDates||{}),...(state.dividendDates||{})};
  await recalculate(state);
  for(const [hash,bytes] of verified)await bucket.put(srcPath(hash),bytes);
  for(const [hash,index] of Object.entries(payload.indexes||{}))
    if(verified.has(hash))await publishIndex(bucket,index,normalizedIndexPath(hash));
  await saveCatalog(bucket,state,etag);
  return summary;
}

// Evaluation periods are projections of validated snapshots; never change the archive.
function evaluationOrdinal(day){
  const [y,m,d]=day.split('/').map(Number);
  return (y-1405)*365+(m<=7?(m-1)*31:186+(m-7)*30)+d;
}
function periodFailure(message){throw new InputError(message,422);}
const periodSum=(rows,fn)=>rows.reduce((n,r)=>n+BigInt(fn(r)||0),0n);
function periodReport(report,start){
  const first=start.day;
  const cash=report.cash_audit.filter(r=>r.day>first&&r.day<=report.day);
  const dividends=report.dividend_audit.filter(r=>r.day>first&&r.day<=report.day);
  const market=Number(report.index)/Number(start.index)-1;
  if(!Number.isFinite(market)||Number(start.index)<=0)periodFailure('شاخص معتبر در تاریخ مبنا موجود نیست.');
  const groups=report.groups.map((end,i)=>{
    const from=start.groups[i], nav0=BigInt(from.nav);
    if(nav0<=0n)periodFailure('ارزش خالص ابتدای دوره برای یکی از سبدها مثبت نیست.');
    const deposits=BigInt(end.deposits)-BigInt(from.deposits);
    const withdrawals=BigInt(end.withdrawals)-BigInt(from.withdrawals);
    const recognized=BigInt(end.dividends)-BigInt(from.dividends);
    const choose=r=>!i||!['شتوکا','کالا','توسکا'].includes(r.key);
    const flow=k=>periodSum(cash.filter(r=>r.kind===k),r=>i?r.amount:r.total);
    if(deposits<0n||withdrawals<0n||flow('deposit')!==deposits||flow('withdrawal')!==withdrawals||
       periodSum(dividends.filter(choose),r=>r.amount)!==recognized)
      periodFailure('سوابق جریان نقدی یا سود نقدی پیش از مبنا در گزارش بعدی تغییر کرده‌اند. ابتدا گزارش مبنا را با اسناد معتبر اصلاح کنید.');
    const nav=BigInt(end.nav), profit=nav-nav0-deposits+withdrawals+recognized;
    const duration=evaluationOrdinal(report.day)-evaluationOrdinal(first);
    const weighted=cash.filter(x=>['deposit','withdrawal'].includes(x.kind)).reduce((n,x)=>n+(x.kind==='deposit'?1:-1)*Number(i?x.amount:x.total)*(evaluationOrdinal(report.day)-evaluationOrdinal(x.day))/Math.max(1,duration),0);
    const denominator=Number(nav0)+(report.weighted?(i?weighted:0.5*Number(deposits-withdrawals)):0);
    if(denominator<=0)periodFailure('مخرج بازده معتبر نیست.');
    const rate=Number(profit)/denominator;
    return {...end,nav0,nav,profit,rate,denominator,excess:rate-market,deposits,withdrawals,dividends:recognized};
  });
  const ledger=report.ledger.filter(r=>r.day>first&&r.day<=report.day);
  const ledger_counts={};for(const r of ledger)ledger_counts[r.kind]=(ledger_counts[r.kind]||0)+1;
  return {...report,market,groups,cash_audit:cash,dividend_audit:dividends,ledger,ledger_counts};
}
export function evaluationView(state,requested,rev,basis){
  const view=stateView(state,requested,rev);
  if(!view.selected)return view;
  const end=view.selected.day;
  if(!basis||basis==='year'){
    view.evaluation={basis:'year',start:state.baseline.date,end,days:evaluationOrdinal(end)-evaluationOrdinal(state.baseline.date)+(state.baseline.openingDay?1:0)};
    return view;
  }
  if(basis===state.baseline.date&&!state.days[basis])return evaluationView(state,requested,rev,'year');
  if(!/^1405\/\d{2}\/\d{2}$/.test(basis)||basis>end)
    periodFailure('تاریخ مبنا باید در سال مالی و حداکثر برابر تاریخ گزارش باشد.');
  const record=state.days[basis];
  if(!record?.result_id||record.pending?.length&&!record.fallback||!findCalculation(record,record.result_id))
    periodFailure('برای این تاریخ، گزارش معتبر پرتفوی موجود نیست. ابتدا چهار فایل همان روز را در مرکز داده ثبت و تأیید کنید.');
  const start=basis===end?view.selected:apiReport(basis,findCalculation(record,record.result_id),true);
  if(start.groups.some(g=>BigInt(g.nav)<=0n))periodFailure('ارزش خالص مبنا برای یکی از سبدها مثبت نیست.');
  const selected=periodReport(view.selected,start),history=[],omitted=[];
  let previous=null;
  for(const item of view.history){
    if(item.day<basis||item.day===end)continue;
    const r=apiReport(item.day,findCalculation(state.days[item.day],state.days[item.day].result_id),true);
    try{const p=periodReport(r,start);history.push(p);previous=p;}catch(e){if(!(e instanceof InputError))throw e;omitted.push(item.day);}
  }
  history.push(selected);
  return {...view,selected,previous,history,
    opening:{...view.opening,date:basis,index:start.index,index_date:start.index_day,holdings:start.holdings,cash:start.groups[0].cash},
    evaluation:{basis,start:basis,end,days:evaluationOrdinal(end)-evaluationOrdinal(basis),openingIndex:start.index,openingIndexDay:start.index_day,omitted}};
}
export function rebaseMarket(values,view,annualIndex){
  if(view.evaluation?.basis==='year'||!view.evaluation)return values;
  const {start,end,openingIndex}=view.evaluation;
  const list=values.filter(r=>(view.evaluation.openingDay?r.day>=start:r.day>start)&&r.day<=end).map(r=>({day:r.day,market:(1+r.market)*Number(annualIndex)/Number(openingIndex)-1}));
  // Actual snapshot index overrides the series at the two boundaries.
  const map=new Map(list.map(r=>[r.day,r]));
  if(!view.evaluation.openingDay)map.set(start,{day:start,market:0});
  map.set(end,{day:end,market:view.selected.market});
  return [...map.values()].sort((a,b)=>a.day.localeCompare(b.day));
}

export async function correctReport(bucket,state,etag,id,entries){
  const day=sortedDays(state).find(k=>activeOf(state.days[k]).id===id);
  if(!day)throw new InputError('گزارش فعال یافت نشد.');
  const result=findCalculation(state.days[day],state.days[day].result_id)?.c.result;
  if(!result)throw new InputError('ابتدا گزارش معتبر ثبت کنید.');
  const options=new Map([...result.cash_audit.filter(r=>['deposit','withdrawal'].includes(r.kind)).map(r=>[r.document,r]),...result.dividend_audit.filter(r=>r.event).map(r=>[r.event,r])]);
  for(const [key,entry] of Object.entries(entries)){
    const row=options.get(key), amount=ir(entry.amount),note=clean(entry.note);
    if(!row||amount<0n||note.length<3||(!row.reported&&amount>BigInt(row.limit??row.total)))throw new InputError('مبلغ یا توضیح اصلاح معتبر نیست.');
    if(row.reported!==undefined&&entry.actualDate!==undefined){
      state.dividendDates??={};
      const actual=clean(entry.actualDate)?jalali(entry.actualDate):null;
      if(actual&&actual>day)throw new InputError('تاریخ تحقق سود نباید بعد از تاریخ گزارش باشد.');
      state.dividendDates[key]=actual;
    }
    const decision={amount,note,day:row.day,source:'اصلاح دستی'};
    const old=state.decisions[key];state.decisions[key]=[...(Array.isArray(old)?old:old?[old]:[]),decision].sort((a,b)=>a.day.localeCompare(b.day));
    state.approvals.push({key,import:id,stamp:new Date().toISOString(),decision});
  }
  await recalculate(state);await saveCatalog(bucket,state,etag);return {day};
}

// Version 2.5: a non-destructive evaluation projection over the archived source.
export async function registerExtraBasis(bucket,state,etag,file,reportDay,requestedDate){
  const imported=await parseReference(file);
  if(!imported.template)throw new InputError('فقط فایل ابتدای دوره یا قالب مبنای مستقل را انتخاب کنید.');
  const b=imported.initial;
  if(requestedDate&&jalali(requestedDate)!==b.date)throw new InputError('تاریخ داخل فایل با تاریخ مبنای انتخابی متفاوت است.');
  const view=stateView(state,reportDay||null,null),r=view.selected;
  if(!r)throw new InputError('ابتدا یک گزارش روزانه معتبر ثبت کنید.');
  if(b.date<state.baseline.date||b.date>r.day)throw new InputError('تاریخ مبنا باید بین ابتدای دوره اصلی و تاریخ گزارش باشد.');
  const source=activeOf(state.days[r.day]);
  checkOpeningCash(b,r.day,source.input.ledger);
  const meta=source.files.index;
  const idx=meta?await readIndexObject(bucket,normalizedIndexPath(meta.sha256)):null;
  if(!idx)throw new InputError('فایل شاخص تاریخچه در گزارش موجود نیست.');
  const i=Object.keys(idx).filter(d=>beforeOpening(b,d)).sort().at(-1);
  if(!i)throw new InputError('شاخص معتبر در تاریخ مبنا موجود نیست.');
  b.index=idx[i].value;b.index_date=i;
  const sha256=await digestBytes(file.bytes), id='file:'+b.date+':'+sha256.slice(0,12);
  state.extraBases??=[];
  if(!state.extraBases.some(x=>x.id===id)){
    state.extraBases.push({...b,id,source:{name:file.name,sha256,bytes:file.bytes.byteLength}});
    await bucket.put(srcPath(sha256),file.bytes);await saveCatalog(bucket,state,etag);
  }
  return {id,day:b.date};
}
export function evaluationView25(state,requested,rev,basis,method='dietz'){
  const view=stateView(state,requested,rev);
  if(!view.selected)return view;
  const main=state.baseline,end=view.selected.day;
  let b=main,openingDay=Boolean(main.openingDay),from=main.date,startReport=null;
  if(basis&&basis!=='year'){
    const extra=(state.extraBases||[]).find(x=>x.id===basis);
    if(extra){b=extra;from=b.date;openingDay=Boolean(b.openingDay);}
    else if(basis===main.date){basis='year';}
    else{
      if(!/^1405\/\d{2}\/\d{2}$/.test(basis)||basis>end)periodFailure('تاریخ مبنا باید حداکثر برابر تاریخ گزارش باشد.');
      const r=state.days[basis],found=r&&findCalculation(r,r.result_id);
      if(!found||r.pending?.length&&!r.fallback)periodFailure('برای این تاریخ ارزش معتبر پرتفوی موجود نیست. فایل ابتدای دوره همان تاریخ را ثبت کنید.');
      startReport=apiReport(basis,found,true);from=basis;openingDay=false;
      b={...main,date:from,openingDay:false,index:startReport.index,index_date:startReport.index_day,holdings:startReport.holdings,cash:startReport.groups[0].cash};
    }
  }
  if(from>end)periodFailure('مبنای ارزیابی بعد از تاریخ گزارش است.');
  if(method==='legacy'&&!String(basis).startsWith('file:')){
    const old=evaluationView(state,requested,rev,basis);
    return {...old,evaluation:{...old.evaluation,method:'legacy'}};
  }
  const inPeriod=d=>d&&(openingDay?d>=from:d>from);
  const duration=d=>evaluationOrdinal(d)-evaluationOrdinal(from)+(openingDay?1:0);
  const annual=basis==='year'||!basis;
  const project=r=>{
    const cash=r.cash_audit.filter(x=>inPeriod(x.day)&&x.day<=r.day);
    const all=r.dividend_audit.filter(x=>!x.superseded&&BigInt(x.amount||0)!==0n).map(x=>({...x,actualDate:state.dividendDates?.[x.event]||null}));
    const div=all.filter(x=>x.actualDate?inPeriod(x.actualDate)&&x.actualDate<=r.day:annual);
    const unknown=all.filter(x=>!x.actualDate);
    const market=Number(r.index)/Number(b.index)-1;
    const groups=r.groups.map((g,i)=>{
      const included=h=>!i||!['شتوکا','کالا','توسکا'].includes(h.key);
      const nav0=startReport?BigInt(startReport.groups[i].nav):periodSum(b.holdings.filter(included),h=>h.net_market_value)+BigInt(b.cash);
      const amount=x=>i?x.amount:x.total;
      const deposits=periodSum(cash.filter(x=>x.kind==='deposit'),amount),withdrawals=periodSum(cash.filter(x=>x.kind==='withdrawal'),amount);
      const dividends=periodSum(div.filter(included),x=>x.amount);
      const profit=BigInt(g.nav)-nav0-deposits+withdrawals+dividends;
      const weighted=cash.filter(x=>['deposit','withdrawal'].includes(x.kind)).reduce((n,x)=>n+(x.kind==='deposit'?1:-1)*Number(amount(x))*Math.max(0,evaluationOrdinal(r.day)-evaluationOrdinal(x.day))/Math.max(1,duration(r.day)),0);
      const denominator=Number(nav0)+weighted;
      if(denominator<=0)periodFailure('سرمایه موزون مثبت نیست. جریان منابع و مبنا را بررسی کنید.');
      return {...g,nav0,deposits,withdrawals,dividends,profit,denominator,weightedFlow:weighted,rate:Number(profit)/denominator,excess:Number(profit)/denominator-market,unknownDividend:periodSum(unknown.filter(included),x=>x.amount)};
    });
    return {...r,groups,market,weighted:true,policy:'Modified Dietz · ۲٫۵',cash_audit:cash,dividend_audit:div,dividend_records:all,unknownDividendCount:unknown.length,provisional:unknown.length>0,periodProfit:!annual};
  };
  const selected=project(view.selected),history=[],omitted=[];
  for(const x of view.history)if(x.day!==end&&x.day>=from){
    const r=apiReport(x.day,findCalculation(state.days[x.day],state.days[x.day].result_id),true);
    try{history.push(project(r));}catch(e){if(!(e instanceof InputError))throw e;omitted.push(x.day);}
  }
  const previous=history.at(-1)||null;history.push(selected);
  return {...view,selected,previous,history,opening:b,mainOpening:main,evaluation:{basis:basis||'year',start:from,end,days:duration(end),openingIndex:b.index,openingIndexDay:b.index_date,openingDay,method:'dietz',omitted,annual}};
}
