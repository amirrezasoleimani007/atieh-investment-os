import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {test} from 'node:test';
import {parseReference,valueReport,referenceEvents,parseUserOpening} from './lib/finance.js';
import {registerReference,readCatalog,importDocuments,evaluationView,initializeCatalog,backupStream,approvals} from './lib/archive.js';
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

test('user opening layout, computed values, date and control totals',()=>{
 const rows=[['تاریخ','1405/09/08'],['مانده حساب',20],[],['ردیف','نام شرکت','نماد','تعداد','قیمت','دارایی مالی'],[1,'نمونه','الف',10,10,100],[2,'نمونه','شتوکا',5,10,50],[null,'جمع کل',null,null,null,150],[null,'جمع (بدون شتوکا، کالا، توسکا)',null,null,null,100]];
 const res=parseUserOpening(rows);assert.equal(res.initial.date,'1405/09/08');assert.equal(res.initial.index,null);assert.equal(res.initial.openingDay,true);assert.equal(res.initial.holdings[0].net_market_value,100n);
 rows[4][5]=99;assert.throws(()=>parseUserOpening(rows),/تعداد ضربدر قیمت/);rows[4][5]=100;rows[6][5]=151;assert.throws(()=>parseUserOpening(rows),/جمع کنترل/);
});
test('start-of-day basis includes transactions on the same day',async()=>{
 const base={template:true,openingDay:true,autoIndex:true,date:'1405/09/08',cash:20,holdings:[{key:'الف',net_market_value:100}],index:100,allocations:{a:{amount:10}},historicalDividend:[]};
 const input={ledger:{opening:20,cash:30,rows:[{kind:'deposit',event:'a',day:'1405/09/08',credit:10,debit:0,cash:30}]},holdings:[{key:'الف',symbol:'الف',net_market_value:110,last_dividend:0}],index:{'1405/09/08':{value:105}}};
 const out=await valueReport('1405/09/08',input,base,new Map(),{},new Map());assert.deepEqual(out.pending,[]);assert.equal(out.report.groups[0].deposits,10n);assert.equal(out.report.groups[0].profit,10n);
});
const own=process.env.CAPITAL_PULSE_USER_OPENING;
test('user workbook, three actual workbooks, automatic benchmark, approval and updated NAV bridge',{skip:!seed||!own},async()=>{
 const payload=JSON.parse(await fs.readFile(seed,'utf8'));const b=memory();const file={name:'opening.xlsx',bytes:await fs.readFile(own)};
 await registerReference(b,file);
 let {state,etag}=await readCatalog(b);assert.equal(state.baseline.date,'1405/01/01');assert.equal(state.baseline.index,null);
 const base=state.baseline;const start=base.holdings.reduce((n,h)=>n+BigInt(h.net_market_value),BigInt(base.cash));
 const selected=base.holdings.filter(h=>!['شتوکا','کالا','توسکا'].includes(h.key)).reduce((n,h)=>n+BigInt(h.net_market_value),BigInt(base.cash));
 const v=payload.state.days['1405/09/23'].versions[0],reference=v.calculations[0].result;
 const inputs=Object.values(v.files).map(f=>({name:f.name,bytes:Buffer.from(payload.originals[f.sha256],'base64')}));
 const out=await importDocuments(b,state,etag,inputs,'1405/09/23');assert.equal(out.needs_review,true);
 ({state,etag}=await readCatalog(b));assert.equal(String(state.baseline.index),String(payload.state.baseline.index));assert.equal(state.baseline.index_date,payload.state.baseline.index_date);
 const entries={};
 for(const item of state.days[out.day].pending){
   if(['deposit','withdrawal'].includes(item.kind)){const a=payload.state.baseline.allocations[item.key];assert.ok(a);entries[item.key]={amount:String(a.amount),note:'آزمون با سند مرجع موجود'};}
   else if(item.kind==='reported_dividend'){const a=reference.dividend_audit.find(d=>d.symbol===item.label&&BigInt(d.reported)===BigInt(item.amount));assert.ok(a);entries[item.key]={amount:String(a.amount),note:'آزمون با سند مرجع موجود',treatment:BigInt(a.amount)===0n?'ignore':'new'};}
   else if(item.kind==='history_review'){const current=v.input.holdings;entries[item.key]={amount:'0',note:'آزمون با سند مرجع موجود',history:reference.dividend_audit.filter(d=>!current.some(h=>h.key===d.key&&BigInt(h.last_dividend||0)===BigInt(d.reported))).map(d=>({symbol:d.symbol,day:d.day,reported:String(d.reported),recognized:String(d.amount)}))};}
   else throw Error('unexpected pending '+item.kind);
 }
 assert.equal((await approvals(b,state,etag,out.id,entries)).needs_review,false);
 ({state}=await readCatalog(b));const view=evaluationView(state,'1405/09/23',null,'year');
 assert.deepEqual(view.selected.groups.map(g=>BigInt(g.nav0)),[start,selected]);
 assert.deepEqual(view.selected.groups.map(g=>BigInt(g.profit)),reference.groups.map((g,i)=>BigInt(g.profit)+BigInt(g.nav0)-[start,selected][i]));
 assert.equal(view.evaluation.days,269);
 assert.equal(Number(view.selected.index),Number(reference.index));assert.equal(view.selected.market,reference.market);
 console.log('verified starting NAVs',String(start),String(selected),'pending decisions',Object.keys(entries).length);
});
