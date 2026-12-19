import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {test} from 'node:test';
import {parseDaily, valueReport,anchorDay,referenceEvents} from './lib/finance.js';
import {initializeCatalog,readCatalog,stateView,importDocuments} from './lib/archive.js';
import worker from './dist/server/index.js';

const fixture=process.env.CAPITAL_PULSE_TEST_SEED;
const skip=!fixture?'Set CAPITAL_PULSE_TEST_SEED to an acceptance archive':false;
const payload=fixture?JSON.parse(await fs.readFile(fixture,'utf8')):null;
function memoryStore(){
  const data=new Map();
  return {
    async get(key){
      const o=data.get(key);
      if(!o)return null;
      const response=new Response(o.value);
      return {etag:o.etag,body:response.body,arrayBuffer:()=>response.arrayBuffer()};
    },
    async put(key,value,opts){
      const current=data.get(key);
      const none=opts?.onlyIf?.get('If-None-Match')==='*';
      const match=opts?.onlyIf?.get('If-Match');
      if((none&&current)||(match&&'"'+current?.etag+'"'!==match))return null;
      const etag=crypto.randomUUID();
      data.set(key,{value,etag});return {etag};
    }
  };
}
const inputs=payload?Object.values(payload.state.days['1405/09/23'].versions[0].files).map(f=>({
  name:f.name,bytes:Uint8Array.from(Buffer.from(payload.originals[f.sha256],'base64')),
})):[];
const snapshot=day=>payload.state.days[day].versions[0].calculations[0].result;
const expected=(day,key='profit')=>snapshot(day).groups.map(g=>g[key]);
const latestDay='1405/09/23';
test('read real workbooks and reproduce both days in Worker engine',{skip}, async()=>{
  const base=payload.state.baseline;

  const anchor=payload.state.days[anchorDay].versions[0].input;
  const prior=await valueReport(anchorDay,anchor,base,await referenceEvents(base.historicalDividend),{},new Map());
  assert.deepEqual(prior.pending,[]);
  assert.deepEqual(prior.report.groups.map(g=>g.profit),expected(anchorDay).map(BigInt));
  assert.deepEqual(prior.report.groups.map(g=>(100*g.rate).toFixed(6)),expected(anchorDay,'rate').map(x=>(100*x).toFixed(6)));
  assert.equal((100*prior.report.market).toFixed(6),(100*snapshot(anchorDay).market).toFixed(6));
  const parsed=await parseDaily(inputs);
  assert.equal(parsed.day,'1405/09/23');
  assert.equal(Object.keys(parsed.index).length,6142);

  const recent=await valueReport(parsed.day,parsed.raw,base,prior.events,{},new Map());
  assert.deepEqual(recent.pending,[]);
  assert.deepEqual(recent.report.groups.map(g=>g.nav),expected(latestDay,'nav').map(BigInt));
  assert.equal(Number(recent.report.index),Number(snapshot(latestDay).index));
  assert.deepEqual(recent.report.groups.map(g=>g.profit),expected(latestDay).map(BigInt));
  assert.deepEqual(recent.report.groups.map(g=>g.dividends),expected(latestDay,'dividends').map(BigInt));
  assert.deepEqual(recent.report.groups.map(g=>g.rate.toFixed(8)),expected(latestDay,'rate').map(x=>x.toFixed(8)));
});
test('private site workflow plus originals and backup restore',{skip},async()=>{
  const BUCKET=memoryStore();
  const url='https://owner.example';
  const client=(path,init={},principal=true)=>{
    const headers=new Headers(init.headers);
    if(principal)headers.set('oai-authenticated-user-id','owner');
    return worker.fetch(new Request(url+path,{...init,headers}),{BUCKET});
  };
  assert.equal((await client('/api/state',{},false)).status,401);
  assert.equal((await client('/api/source/2/portfolio',{},false)).status,401);
  assert.equal((await client('/api/backup',{},false)).status,401);
  const secretHeaders={'Content-Type':'application/json','x-capital-pulse-service':'1','x-capital-pulse':'1'};
  const created=await client('/api/bootstrap',{method:'POST',headers:secretHeaders,body:JSON.stringify(payload)},false);
  assert.equal(created.status,201,await created.clone().text());
  const s=await (await client('/api/state')).json();
  assert.equal(s.latest,'1405/09/23');
  assert.equal(s.selected.groups[0].profit,expected(latestDay)[0]);
  assert.equal((await client('/api/state?day=1405%2F09%2F22').then(r=>r.json())).selected.groups[0].profit,expected(anchorDay)[0]);
  assert.equal((await client('/api/source/2/portfolio')).status,200);
  const form=new FormData();
  for(const f of inputs)form.append('files',new Blob([f.bytes]),f.name);
  const repeated=await client('/api/import',{method:'POST',headers:{'x-capital-pulse':'1'},body:form});
  assert.equal((await repeated.json()).duplicate,true);
  const backup=await client('/api/backup');
  assert.equal(backup.status,200);
  const restored=await new Response(backup.body.pipeThrough(new DecompressionStream('gzip'))).json();
  assert.equal(Object.keys(restored.originals).length,4);
  const newBucket=memoryStore();
  await initializeCatalog(newBucket,restored);
  assert.equal(stateView((await readCatalog(newBucket)).state).selected.groups[1].profit,expected(latestDay)[1]);
  await assert.rejects(()=>initializeCatalog(BUCKET,restored),{status:409});
});
test('archive records a rejected upload and retains financial results',{skip},async()=>{
  const bucket=memoryStore();
  await initializeCatalog(bucket,payload);
  const {state,etag}=await readCatalog(bucket);
  await assert.rejects(()=>importDocuments(bucket,state,etag,inputs.slice(1)),{status:422});
  const result=stateView((await readCatalog(bucket)).state);
  assert.equal(result.archive.length,2);
  assert.equal(result.log.length,1);
});
test('owner can register the reference workbook and then import the three daily reports',{skip},async()=>{
  const BUCKET=memoryStore();
  const client=(path,init={},principal=true)=>{
    const headers=new Headers(init.headers);
    if(principal)headers.set('oai-authenticated-user-id','owner');
    return worker.fetch(new Request('https://owner.example'+path,{...init,headers}),{BUCKET});
  };
  const makeForm=items=>{
    const f=new FormData();
    for(const entry of items)f.append('files',new Blob([entry.bytes]),entry.name);
    return f;
  };
  const post=items=>({method:'POST',headers:{'X-Capital-Pulse':'1'},body:makeForm(items)});
  assert.equal((await client('/api/state').then(r=>r.json())).initialized,false);
  const inspected=await client('/api/inspect',post(inputs));
  assert.equal(inspected.status,200);
  assert.deepEqual((await inspected.json()).map(x=>x.role).sort(),['index','ledger','portfolio']);
  const startedEarly=await client('/api/import',post(inputs));
  assert.equal(startedEarly.status,409);
  assert.match((await startedEarly.json()).detail,/فایل اکسل مرجع/);
  const ref=payload.state.days[anchorDay].versions[0].files.reference;
  const file={name:ref.name,bytes:Uint8Array.from(Buffer.from(payload.originals[ref.sha256],'base64'))};
  assert.equal((await client('/api/reference',post([file]),false)).status,401);
  assert.equal((await client('/api/reference',post([inputs[0]]))).status,422);
  const initialized=await client('/api/reference',post([file]));
  assert.equal(initialized.status,201,await initialized.clone().text());
  const first=await client('/api/state').then(r=>r.json());
  assert.equal(first.initialized,true);
  assert.equal(first.latest,anchorDay);
  assert.deepEqual(first.selected.groups.map(g=>g.profit),expected(anchorDay));
  const again=await client('/api/reference',post([file]));
  assert.equal(again.status,409);
  const incorrect=post(inputs);incorrect.body.append('day','1405/09/22');
  assert.equal((await client('/api/import',incorrect)).status,422);
  const selected=post(inputs);selected.body.append('day','1405/09/23');
  const daily=await client('/api/import',selected);
  assert.equal(daily.status,200,await daily.clone().text());
  assert.equal((await daily.json()).needs_review,false);
  const latest=await client('/api/state').then(r=>r.json());
  assert.deepEqual(latest.selected.groups.map(g=>g.profit),expected(latestDay));
  assert.equal(latest.archive.length,2);
});
test('private opening asset initializes only once, without an extra user upload',{skip}, async()=>{
  const BUCKET=memoryStore();
  const ref=payload.state.days[anchorDay].versions[0].files.reference;
  await BUCKET.put('private/opening.xlsx',Buffer.from(payload.originals[ref.sha256],'base64'));
  const client=()=>worker.fetch(new Request('https://owner.example/api/state',{headers:{'oai-authenticated-user-id':'owner'}}),{BUCKET});
  assert.equal((await (await client()).json()).latest,anchorDay);
  const {state,etag}=await readCatalog(BUCKET);
  await importDocuments(BUCKET,state,etag,inputs);
  assert.equal((await (await client()).json()).latest,latestDay);
});
test('synthetic opening NAV, selected exclusions and index fallback',async()=>{
  const holdings=['شتوکا','کالا','توسکا','الف'].map(key=>({key,net_market_value:100}));
  const base={holdings,cash:10,index:100,allocations:{}};
  const input={holdings,ledger:{opening:10,cash:20,rows:[]},index:{'1405/06/01':{value:105},'1405/06/03':{value:120}}};
  const {report}=await valueReport('1405/06/02',input,base,new Map(),{},new Map());
  assert.deepEqual(report.groups.map(g=>g.nav0),[410n,110n]);
  assert.deepEqual(report.groups.map(g=>g.profit),[10n,10n]);
  assert.equal(report.index_day,'1405/06/01');
});
