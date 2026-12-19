import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {test} from 'node:test';
import {parseReference,valueReport,referenceEvents} from './lib/finance.js';
import {registerReference,readCatalog,importDocuments,evaluationView,initializeCatalog,backupStream} from './lib/archive.js';
function memory(){const m=new Map();return {async get(key){const e=m.get(key);return e?{etag:e.etag,body:new Blob([e.bytes]).stream(),arrayBuffer:()=>new Blob([e.bytes]).arrayBuffer()}:null},async put(key,bytes,opts){const old=m.get(key);if(opts?.onlyIf?.get('If-None-Match')==='*'&&old)return null;if(opts?.onlyIf?.get('If-Match')&&opts.onlyIf.get('If-Match')!=='"'+old?.etag+'"')return null;const etag=crypto.randomUUID();m.set(key,{bytes,etag});return {etag}}}}
const seed=process.env.CAPITAL_PULSE_TEST_SEED, actual=process.env.CAPITAL_PULSE_OPENING_TEST;
test('blank template rejects missing financial data',async()=>{const bytes=await fs.readFile('CapitalPulse-Opening-Template.xlsx');await assert.rejects(()=>parseReference({name:'blank.xlsx',bytes}),/تاریخ شمسی/)});
test('independent basis date, no prior flows or double-counted dividends',async()=>{
 const base={template:true,date:'1405/09/08',cash:20,holdings:[{key:'الف',net_market_value:100},{key:'شتوکا',net_market_value:50}],index:100,allocations:{after:{amount:10}},historicalDividend:[{key:'الف',symbol:'الف',reported:8,amount:0,day:'1405/09/08'}]};
 const input={ledger:{opening:10,cash:30,rows:[{kind:'deposit',event:'before',day:'1405/09/07',credit:10,debit:0,cash:20},{kind:'deposit',event:'after',day:'1405/09/09',credit:10,debit:0,cash:30}]},holdings:[{key:'الف',symbol:'الف',net_market_value:130,last_dividend:8},{key:'شتوکا',symbol:'شتوکا',net_market_value:55,last_dividend:0}],index:{'1405/09/09':{value:110}}};
 const out=await valueReport('1405/09/09',input,base,await referenceEvents(base.historicalDividend),{},new Map());
 assert.deepEqual(out.pending,[]);assert.deepEqual(out.report.groups.map(g=>g.profit),[35n,30n]);assert.deepEqual(out.report.groups.map(g=>g.deposits),[10n,10n]);assert.deepEqual(out.report.groups.map(g=>g.dividends),[0n,0n]);
 await assert.rejects(()=>valueReport('1405/09/09',input,{...base,cash:21},new Map(),{},new Map()),/مانده نقد/);
});
test('real template opens independent archive; imports real 23 Azar and matches reference period; round-trip backup',{skip:!seed||!actual},async()=>{
 const payload=JSON.parse(await fs.readFile(seed,'utf8'));const b=memory();const file={name:'opening.xlsx',bytes:await fs.readFile(actual)};
 const initialized=await registerReference(b,file);assert.equal(initialized.day,'1405/09/22');
 let {state,etag}=await readCatalog(b);assert.equal(Object.keys(state.days).length,0);
 const snapshot=day=>payload.state.days[day].versions[0].calculations[0].result;
 const v=payload.state.days['1405/09/23'].versions[0];
 const inputs=Object.values(v.files).map(f=>({name:f.name,bytes:Buffer.from(payload.originals[f.sha256],'base64')}));
 const backup=await new Response(backupStream(b,state).pipeThrough(new DecompressionStream('gzip'))).json();
 const restored=memory();await initializeCatalog(restored,backup);assert.equal((await readCatalog(restored)).state.baseline.date,'1405/09/22');
 const result=await importDocuments(b,state,etag,inputs,'1405/09/23');assert.equal(result.needs_review,false);
 ({state}=await readCatalog(b));const view=evaluationView(state,'1405/09/23',null,'year');
 assert.equal(view.evaluation.days,1);assert.deepEqual(view.selected.groups.map(g=>BigInt(g.profit)),snapshot('1405/09/23').groups.map((g,i)=>BigInt(g.profit)-BigInt(snapshot('1405/09/22').groups[i].profit)));
 assert.deepEqual(view.selected.groups.map(g=>BigInt(g.nav0)),snapshot('1405/09/22').groups.map(g=>BigInt(g.nav)));
});
