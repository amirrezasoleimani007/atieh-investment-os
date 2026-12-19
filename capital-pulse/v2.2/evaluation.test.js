import assert from 'node:assert/strict';
import {test} from 'node:test';
import {evaluationView,rebaseMarket,stateView} from './lib/archive.js';
import fs from 'node:fs/promises';
const makeGroup=(nav,deposits=0,withdrawals=0,dividends=0,nav0=100)=>({nav0,nav,value:nav,cash:0,deposits,withdrawals,dividends,profit:nav-nav0-deposits+withdrawals+dividends,rate:(nav-nav0-deposits+withdrawals+dividends)/nav0,excess:0});
function mock(){
 const baseline={date:'1404/12/29',index:100,cash:0,holdings:[],alternate:[0,0]};
 const state={baseline,days:{},logs:[]};
 const flow={kind:'deposit',day:'1405/09/10',amount:20,total:50,document:'a'};
 const div={day:'1405/09/12',key:'نمونه',amount:4};
 const entries=[['1405/09/08',[makeGroup(150),makeGroup(120)],110,[],[]],['1405/09/12',[makeGroup(210,50,0,4),makeGroup(146,20,0,4)],121,[flow],[div]],['1405/09/25',[makeGroup(225,50,0,4),makeGroup(150,20,0,4)],132,[flow],[div]]];
 entries.forEach(([day,groups,index,cash_audit,dividend_audit],i)=>{
  const result={groups,index,market:index/100-1,index_day:day,holding_keys:[],cash_audit,dividend_audit,ledger_counts:{}};
  const v={id:i+1,version:1,uploaded:day,input:{holdings:[],ledger:{rows:[]},index:{}},calculations:[{id:i+1,result,computed:day}],files:{}};
  state.days[day]={versions:[v],result_id:i+1,pending:[],fallback:false};
 });
 return state;
}
test('period changes flows, NAV, income, rate, excess, market and calendar days',()=>{
 const s=mock(),original=JSON.stringify(s);
 const v=evaluationView(s,'1405/09/25',null,'1405/09/08');
 assert.equal(v.evaluation.days,17);
 assert.deepEqual(v.selected.groups.map(g=>g.nav0),[150n,120n]);
 assert.deepEqual(v.selected.groups.map(g=>g.deposits),[50n,20n]);
 assert.deepEqual(v.selected.groups.map(g=>g.dividends),[4n,4n]);
 assert.deepEqual(v.selected.groups.map(g=>g.profit),[29n,14n]);
 assert.ok(Math.abs(v.selected.market-0.2)<1e-12);
 assert.ok(Math.abs(v.selected.groups[0].excess-(29/150-0.2))<1e-12);
 assert.equal(v.history.length,3);assert.equal(v.history[0].groups[0].rate,0);
 assert.equal(v.previous.day,'1405/09/12');
 const m=rebaseMarket([{day:'1405/09/07',market:.09},{day:'1405/09/12',market:.21}],v,100);
 assert.deepEqual(m.map(x=>x.day),['1405/09/08','1405/09/12','1405/09/25']);
 assert.ok(Math.abs(m[1].market-.1)<1e-12);
 assert.equal(JSON.stringify(s),original);
});
test('same-day period is zero; year view remains unchanged; no invented date',()=>{
 const s=mock(),v=evaluationView(s,'1405/09/25',null,'1405/09/25');
 assert.equal(v.evaluation.days,0);assert.equal(v.selected.groups[0].profit,0n);
 const annual=evaluationView(s,'1405/09/25',null,'year');
 assert.deepEqual(annual.selected,stateView(s,'1405/09/25').selected);
 assert.equal(annual.evaluation.days,271);
 assert.throws(()=>evaluationView(s,'1405/09/25',null,'1405/09/09'),/گزارش معتبر/);
 assert.throws(()=>evaluationView(s,'1405/09/12',null,'1405/09/25'),/تاریخ مبنا/);
});
test('do not attribute old adjustments to a new period',()=>{
 const s=mock();s.days['1405/09/25'].versions[0].calculations[0].result.cash_audit[0]={kind:'deposit',day:'1405/09/01',amount:20,total:50};
 assert.throws(()=>evaluationView(s,'1405/09/25',null,'1405/09/08'),/سوابق جریان/);
});
test('verify real archive period bridge and unchanged annual result',{skip:!process.env.CAPITAL_PULSE_TEST_SEED},async()=>{
 const {state:s}=JSON.parse(await fs.readFile(process.env.CAPITAL_PULSE_TEST_SEED,'utf8'));
 const v=evaluationView(s,'1405/09/23',null,'1405/09/22'),base=stateView(s,'1405/09/22'),end=stateView(s,'1405/09/23');
 assert.equal(v.evaluation.days,1);
 for(let i=0;i<2;i++){
  const g=v.selected.groups[i];
  assert.equal(g.nav0,BigInt(base.selected.groups[i].nav));
  assert.equal(g.profit,BigInt(end.selected.groups[i].profit)-BigInt(base.selected.groups[i].profit));
  assert.equal(g.nav,g.nav0+g.deposits-g.withdrawals+g.profit-g.dividends);
 }
});
