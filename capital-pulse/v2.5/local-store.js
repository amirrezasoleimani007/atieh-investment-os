import {InputError,uploadMax} from './lib/xlsx.js';
import {safeJson,inspectFile,valueReport} from './lib/finance.js?v=2.5.0';
import {readCatalog,registerReference,initializeCatalog,stateView,marketSeries,importDocuments,approvals,backupPreview,mergeArchive,backupStream,getFileMeta,evaluationView,rebaseMarket,correctReport,evaluationView25,registerExtraBasis} from './lib/archive.js?v=2.5.0';

let database;
function open(){
  return database??=new Promise((resolve,reject)=>{
    const req=indexedDB.open(new URLSearchParams(location.search).has('opening')?'capital-pulse-1405-user-opening-v1':new URLSearchParams(location.search).has('basisfile')?'capital-pulse-1405-template-v1':'capital-pulse-1405-v21',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('records');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
export const bucket={
  async get(key){
    const db=await open();
    return new Promise((resolve,reject)=>{
      const req=db.transaction('records').objectStore('records').get(key);
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        if(!req.result)return resolve(null);
        const {etag,bytes}=req.result,blob=new Blob([bytes]);
        resolve({etag,body:blob.stream(),arrayBuffer:()=>blob.arrayBuffer()});
      };
    });
  },
  async put(key,bytes,options){
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('records','readwrite'), store=tx.objectStore('records');
      const req=store.get(key),cond=options?.onlyIf;
      let result=null;
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(tx.error);
      req.onsuccess=()=>{
        const match=cond?.get('If-Match');
        if(cond?.get('If-None-Match')==='*'&&req.result)return;
        if(match&&match!=='"'+req.result?.etag+'"')return;
        result={etag:crypto.randomUUID()};
        store.put({...result,bytes},key);
      };
    });
  }
};
export const demo=typeof location!=='undefined'&&new URLSearchParams(location.search).has('demo');
async function example(){
 const holdings=['شتوکا','کالا','توسکا','نمونه الف','نمونه ب'].map((key,i)=>({key,symbol:key,company:key,quantity:100000,total_pnl:0,net_market_value:[150,65,56,40,25][i]*1e10}));
 const baseline={date:'1404/12/29',holdings,cash:0,index:100,index_date:'1404/12/29',allocations:{},alternate:[0,0]};
 const state={baseline,days:{},logs:[]},market=[];
 for(let i=1;i<=8;i++){
   const day='1405/09/0'+i;
   const input={holdings:holdings.map((h,j)=>({...h,net_market_value:h.net_market_value+[1,3,2,5,4,6,9,8][i-1]*(6-j)*1e9})),ledger:{opening:0,cash:0,rows:[]},index:{[day]:{value:100+i}}};
   const {report}=await valueReport(day,input,baseline,new Map(),{},new Map());
   const stamp=new Date().toISOString();
   state.days[day]={versions:[{version:1,id:i,uploaded:stamp,input,calculations:[{id:i,computed:stamp,result:report}],files:{}}],result_id:i,pending:[]};
   market.push({day,market:i/100});
 }
 return {state,market};
}
let sample;
export async function localApi(path,opts={},store=bucket){
 const {pathname,searchParams:q}=new URL(path,'https://local.invalid');
 const day=q.get('day'),revision=Number(q.get('revision'))||null,body=opts.body,basis=q.get('basis')||'year',method=q.get('method')||'dietz';
 if(demo){
   const {market,state}=await(sample??=example());
   if(pathname==='/api/state')return evaluationView25(state,day,revision,basis,method);
   if(pathname==='/api/market')return rebaseMarket(market.filter(m=>!day||m.day<=day),evaluationView25(state,day,revision,basis,method),state.baseline.index);
   throw Error('برای ثبت فایل، از حالت نمونه خارج شوید.');
 }
 const {state,etag}=await readCatalog(store);
 if(pathname==='/api/state')return evaluationView25(state,day,revision,basis,method);
 if(pathname==='/api/market')return rebaseMarket(await marketSeries(store,state,day,revision),evaluationView25(state,day,revision,basis,method),state?.baseline?.index);
 if(pathname==='/api/restore'||pathname==='/api/restore-preview'){
   if(body.size>180*1024*1024)throw Error('حجم پشتیبان بیش از حد است.');
   let data;
   try{data=await new Response(body.stream().pipeThrough(new DecompressionStream('gzip'))).json();}
   catch{throw Error('فایل پشتیبان معتبر با پسوند json.gz را انتخاب کنید.');}
   if(!state){
     if(data?.state?.schema!==1||!(data.state.baseline?.template?data.state.baseline.source:data.state.days?.['1405/09/22'])||!data.originals)throw Error('پشتیبان نبض سرمایه معتبر نیست.');
     if(pathname.endsWith('preview'))return {days:Object.keys(data.state.days).length,count:Object.values(data.state.days).reduce((s,d)=>s+d.versions.length,0)+(data.state.baseline?.template?1:0),files:Object.keys(data.originals).length};
     return initializeCatalog(store,data);
   }
   return pathname.endsWith('preview')?backupPreview(data,state):mergeArchive(store,state,etag,data);
 }
 if(pathname.startsWith('/api/correct/'))return correctReport(store,state,etag,Number(pathname.split('/').pop()),JSON.parse(body));
 if(pathname.startsWith('/api/approve/'))return approvals(store,state,etag,Number(pathname.split('/').pop()),JSON.parse(body));
 const inputs=body.getAll('files');
 if(inputs.some(f=>f.size>uploadMax))throw Error('حداکثر حجم هر فایل ۸ مگابایت است.');
 const files=await Promise.all(inputs.map(async f=>({name:f.name,bytes:new Uint8Array(await f.arrayBuffer())})));
 if(pathname==='/api/evaluation-basis')return registerExtraBasis(store,state,etag,files[0],body.get('reportDay'),body.get('basisDate'));
 if(pathname==='/api/reference'){
   if(state)throw Error('مبنا قبلاً ثبت شده است.');
   return registerReference(store,files[0]);
 }
 if(pathname==='/api/inspect')return Promise.all(files.map(async f=>{
   try{const r=await inspectFile(f);return {role:r.role,name:r.name,day:r.date};}
   catch(e){if(e instanceof InputError)return {name:f.name,error:e.message};throw e;}
 }));
 if(pathname==='/api/import')return importDocuments(store,state,etag,files,body.get('day'));
 throw Error('درخواست ناشناخته');
}
export async function localResult(path,opts){
 try{return JSON.parse(JSON.stringify(await localApi(path,opts),safeJson));}
 catch(e){if(e.name==='QuotaExceededError')throw Error('فضای مرورگر کافی نیست. پیش از هر اقدامی پشتیبان بگیرید.');throw e;}
}
export async function download(path){
 if(demo)throw Error('گزارش نمونه فایل واقعی ندارد.');
 const {state}=await readCatalog(bucket);
 let blob,name;
 if(path==='/api/backup'){
   blob=await new Response(backupStream(bucket,state)).blob();name='CapitalPulse-Backup.json.gz';
 }else{
   const [,id,role]=path.match(/^\/api\/source\/(\d+)\/(portfolio|ledger|index|trades|reference)$/);
   const meta=getFileMeta(state,Number(id),role);
   const data=await bucket.get('archive/original/'+meta.sha256+'.xlsx');
   blob=new Blob([await data.arrayBuffer()]);name=meta.name;
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
