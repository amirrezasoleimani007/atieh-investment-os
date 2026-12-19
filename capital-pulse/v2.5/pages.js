import {series,allocationColors,resetCharts,timeline,bridge,bridgeParts,donut} from './web/charts.js';

const $ = id=>document.getElementById(id);
const esc = value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const paths = {
  pulse:'<path d="M2 12h5l2.7-6.2L14 18l2.6-6H22"/>',
  trend:'<path d="M3 19V5m0 14h18M6 15l4-4 3 2 6-7m0 0h-4m4 0v4"/>',
  pie:'<path d="M10 3.2a9 9 0 1 0 10.8 10.9H10V3.2zM13 3v8h8a9 9 0 0 0-8-8z"/>',
  layers:'<path d="m3 8 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5M3 16l9 5 9-5"/>',
  exit:'<path d="M10 7V4H4v16h6v-3m-1-5h12m-4-4 4 4-4 4"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  arrow:'<path d="M20 12H4m6-5-6 5 6 5"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  download:'<path d="M12 4v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  bolt:'<path d="m13 2-8 12h6l-1 8 9-12h-7l1-8z"/>',
};
const icon = name=>`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||''}</svg>`;
document.querySelectorAll('i[data-icon]').forEach(n=>n.innerHTML=icon(n.dataset.icon));
const months=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const formatters=new Map();
function number(v,dp=0){
  if(v===null||v===undefined||!Number.isFinite(Number(v)))return '—';
  if(!formatters.has(dp))formatters.set(dp,new Intl.NumberFormat('fa-IR-u-nu-arabext',{maximumFractionDigits:dp,minimumFractionDigits:dp}));
  const fmt=formatters.get(dp);
  const display=fmt.format(v).replace(/[\u061c\u200e\u200f]/g,'');
  return display.startsWith('−')&&!/[۱-۹]/.test(display)?display.slice(1):display;
}
function date(value,year=true){
  if(!value)return '—';
  const [y,m,d]=value.split('/').map(Number);
  return number(d)+' '+months[m-1]+(year?' '+y.toLocaleString('fa-IR',{useGrouping:false}):'');
}
const short=day=>date(day,false);
const rial=v=>number(v===null||v===undefined?null:BigInt(v));
const money=(v,dp=1)=>number(Number(v)/1e10,dp);
const percent=v=>number(v*100,2)+'٪';
const shownSign=(v,fmt)=>!/[۱-۹]/.test(fmt(v))?'subtle':Number(v)<0?'negative':Number(v)>0?'positive':'subtle';
const plus=(v,fmt)=>shownSign(v,fmt)==='positive'?'+'+fmt(v):fmt(v);
const pp=v=>plus(v,x=>number(x*100,2))+' واحد درصد';
const bdi=(t,cl='')=>`<bdi dir="ltr" class="${cl}">${esc(t)}</bdi>`;
const groups=['کل پرتفوی','پرتفوی منتخب'];
const major=['شتوکا','کالا','توسکا','پرتفوی منتخب'];
const isMajor=k=>major.slice(0,3).includes(k);
const f={number,date,short,rial,money};
const defs={performance:['نمای عملکرد','پایش بازده و سود سرمایه‌گذاری بورسی در دوره انتخابی'],
  portfolio:['ساختار پرتفوی','ترکیب دارایی‌ها، تمرکز سرمایه و تغییرات نسبت به گزارش قبل'],
  trades:['نبض معاملات','رصد خرید و فروش به تفکیک نماد و تاریخ'],
  data:['مرکز داده','ورود گزارش روزانه، بررسی مغایرت‌ها و دسترسی به سوابق']};
const fileRoles={portfolio:'پرتفوی پیشرفته',ledger:'دفتر حسابداری',index:'شاخص بورس',trades:'گزارش معاملات',reference:'اکسل مرجع'};
const ledgerKinds={opening:'سند افتتاحیه',carry:'نقل از قبل',buy:'خرید',sell:'فروش',other:'سایر و اصلاحات',
  dividend:'سند سود نقدی',deposit:'واریز',withdrawal:'برداشت',reported_dividend:'آخرین سود مجمع',
  ledger_reconciliation:'تطبیق دو دفتر تجمعی',dependency:'وابستگی به گزارش پیشین'};
let state, page='performance', mode='rate', bridgeGroup=0, portfolioFilter=null, showHistory=false;
let sortKey='value', sortDir=-1, search='', busy=false, noticeTimer, requestId=0;
const staged=new Map(), slotErrors=new Map(), marketCache=new Map();
let verifying=0, manualDate='', chosenMonth='', chosenDay='', importIssue='', archiveFilter='', drawerTrigger, expectedRole=null;
const dailySlots=['portfolio','ledger','index','trades'];
const slotHelp={portfolio:'موجودی و خالص ارزش فروش',ledger:'گردش تجمعی از ابتدای سال',index:'تاریخچه واقعی شاخص کل',trades:'خرید و فروش، حجم و کارمزد'};
const reduced=matchMedia('(prefers-reduced-motion: reduce)');

function toast(message,error=false){
  clearTimeout(noticeTimer);
  const el=$('toast');
  el.textContent=message;
  el.className=error?'error':'';
  el.hidden=false;
  noticeTimer=setTimeout(()=>el.hidden=true,error?7000:3800);
}
function signed(v,formatter){return bdi(plus(v,formatter),shownSign(v,formatter));}
import {localResult as api,download,demo} from './local-store.js?v=2.5.0';
const openingMode=new URLSearchParams(location.search).has('opening'),oldTemplate=new URLSearchParams(location.search).has('basisfile');
$('storageNotice').innerHTML=demo?'<b>نمایش آزمایشی · اعداد ساختگی هستند</b><a href="./#data">خروج از نمونه و ثبت اطلاعات</a>':('<span>نسخه محلی · '+(openingMode?'آرشیو فایل ابتدای دوره':oldTemplate?'آرشیو قالب مبنای قبلی':'آرشیو قبلی')+' · داده‌ها در همین مرورگر ذخیره می‌شوند.</span><a href="'+(openingMode?'./#data':'?opening=1#data')+'">'+(openingMode?'بازگشت به آرشیو قبلی':'ثبت مبنا با فایل ابتدای دوره')+'</a>');
document.addEventListener('click',action(async e=>{
 const button=e.target.closest('[data-download]');
 if(button){e.preventDefault();await download(button.dataset.download);}
}));
let evaluationBasis='year', evaluationMethod='dietz';
async function load(params={}){
  const wanted=params.basis??evaluationBasis;
  params={...params,basis:wanted,method:params.method??evaluationMethod};
  const stamp=++requestId;
  const query=new URLSearchParams(params);
  const incoming=await api('/api/state?'+query);
  if(stamp!==requestId)return;
  state=incoming;
  evaluationBasis=incoming.evaluation?.basis||'year'; evaluationMethod=incoming.evaluation?.method||evaluationMethod;
  $('app').hidden=false;
  render();
}
function action(task){
  return async ev=>{try {await task(ev);} catch(error){toast(error.message,true);}};
}
function setPage(next){
  const desired='#'+next;
  if(location.hash!==desired)location.hash=desired;
  else if(state)render();
}
function header(){
  page=location.hash.slice(1);
  if(!defs[page])page='performance';
  $('pageTitle').textContent=defs[page][0];
  $('pageIntro').textContent=defs[page][1];
  document.querySelectorAll('[data-nav]').forEach(a=>{
    const active=a.dataset.nav===page;
    a.classList.toggle('active',active);
    if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  });
  const selected=state.selected?.day || state.requested || state.latest;
  const reportOptions=state.archive.map(day=>`<option value="${day.day}" ${day.day===selected?'selected':''}>
    ${date(day.day)}${day.day===state.latest?' · آخرین معتبر':''}${day.pending.length?' · در بررسی':''}</option>`).join('');
  $('dateSelect').innerHTML=(reportOptions||'<option value="" disabled>بدون گزارش ثبت‌شده</option>')+'<option value="new">ثبت گزارش تاریخ دلخواه…</option>';
  $('dateSelect').value=page==='data'?'new':(selected||'');
  $('dateSelect').disabled=false;
  $('method').hidden=!state.selected||!state.opening;
  $('footerPolicy').textContent=state.selected?.policy||'سال مالی ۱۴۰۵';
  evaluationHeader();

}
function evaluationHeader(){
  const target=$('evaluationBar'), e=state.evaluation;
  target.hidden=!e||page==='data';
  if(target.hidden)return;
  const report=state.selected;
  const extra=(state.extraBases||[]).filter(x=>x.date<=e.end);
  const dates=state.archive.filter(x=>x.result_id&&(!x.pending.length||x.fallback)&&x.day<=e.end);
  target.innerHTML=`<div class="evaluation-control"><label for="evaluationSelect">مبنای ارزیابی</label><select class="field" id="evaluationSelect">
    <option value="year" ${e.basis==='year'?'selected':''}>${state.opening?.template&&!['1404/12/29','1405/01/01'].includes(state.opening.date)?'از مبنای ثبت‌شده':'ابتدای سال مالی'}</option>
    ${dates.map(x=>`<option value="${esc(x.day)}" ${e.basis===x.day?'selected':''}>${date(x.day)}</option>`).join('')}
     ${extra.map(x=>`<option value="${esc(x.id)}" ${e.basis===x.id?'selected':''}>فایل مبنا · ${date(x.date)}${x.openingDay?' · ابتدای روز':''}</option>`).join('')}
    <option value="other">تاریخ دلخواه…</option></select></div>
    <div class="evaluation-control"><label for="returnMethod">روش بازده</label><select class="field" id="returnMethod"><option value="dietz" ${evaluationMethod==='dietz'?'selected':''}>وزن زمانی (Modified Dietz)</option><option value="legacy" ${String(e.basis).startsWith('file:')?'disabled':''} ${evaluationMethod==='legacy'?'selected':''}>مرجع اکسل قبلی</option></select></div>
    <div class="evaluation-presets"><button class="button small" data-period="year">ابتدای سال</button><button class="button small" data-period="last">گزارش قبل</button><button class="button small" data-period="7">۷ روز</button><button class="button small" data-period="30">۳۰ روز</button><button class="button small" id="addEvalBasis">ثبت فایل مبنای جدید</button></div>
    <div class="evaluation-dates"><span>مبنا <b>${date(e.start)}</b></span><span>تا <b>${date(e.end)}</b></span><span class="evaluation-duration"><b>${number(e.days)}</b> روز</span></div>
    <div class="evaluation-note">${e.basis==='year'?(state.opening?.template?(state.opening.openingDay?'ارزش ابتدای روز ':'ارزش پایان روز ')+date(state.opening.date)+' مبنای عملکرد است.':'ارزش پایان سال قبل، مبنای عملکرد سال مالی است.'):e.openingDay?'ارزش ابتدای روز مبنا؛ جریان نقدی همان روز در دوره محاسبه می‌شود.':'ارزش پایان روز مبنا؛ جریان نقدی همان روز در NAV مبنا منظور شده است.'}
      ${e.omitted?.length?' · '+number(e.omitted.length)+' گزارش میان‌دوره به علت مغایرت حذف شد.':''}</div>
    <div class="evaluation-custom" id="evaluationCustom" hidden><label for="evaluationInput">تاریخ شمسی مبنا</label><input id="evaluationInput" class="field" dir="ltr" placeholder="1405/09/08"><button id="evaluationApply" class="primary">اعمال</button></div><div id="evaluationError" class="evaluation-error" hidden role="alert"></div>`;
  const select=$('evaluationSelect');
  const apply=async basis=>{
    try{
      if(basis!=='year'&&!basis.startsWith('file:')){
        const normalized=basis.replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)-(d>='۰'?1776:1632))).trim();
        const match=/^(1405)[/-](\d{1,2})[/-](\d{1,2})$/.exec(normalized);
        if(!match)throw Error('تاریخ را به شکل ۱۴۰۵/۰۹/۰۸ وارد کنید.');
        const m=+match[2],d=+match[3];
        if(m<1||m>12||d<1||d>(m<=6?31:m===12?29:30))throw Error('تاریخ شمسی معتبر نیست.');
        basis=match[1]+'/'+match[2].padStart(2,'0')+'/'+match[3].padStart(2,'0');
      }
      const matching=extra.find(x=>x.date===basis);
      if(matching&&!dates.some(x=>x.day===basis))basis=matching.id;
      await load({day:report.day,...(state.archived?{revision:report.id}:{}),basis});
    }catch(error){
      const el=$('evaluationError');el.hidden=false;el.textContent=error.message+' ';
      const link=document.createElement('button');link.className='button small';link.textContent='بارگذاری فایل مبنای این تاریخ';link.onclick=()=>openBasisUpload(basis,report.day);el.append(link);
      select.value=e.basis;
    }
  };
  select.onchange=()=>{if(select.value==='other'){$('evaluationCustom').hidden=false;$('evaluationInput').focus();}else apply(select.value);};
  $('evaluationApply').onclick=()=>apply($('evaluationInput').value);
  $('returnMethod').onchange=action(async()=>{const method=$('returnMethod').value;await load({day:report.day,basis:e.basis,method});});
  $('addEvalBasis').onclick=()=>openBasisUpload('',report.day);
  document.querySelectorAll('[data-period]').forEach(n=>n.onclick=()=>{
    const k=n.dataset.period;
    if(k==='year')return apply('year');
    if(k==='last'){const prev=dates.filter(x=>x.day<report.day).sort((a,b)=>a.day.localeCompare(b.day)).at(-1);if(prev)return apply(prev.day);return toast('گزارش قبلی در آرشیو موجود نیست.',true);}
    let [y,m,d]=report.day.split('/').map(Number);let left=Number(k);while(left--){if(--d===0){if(--m===0){m=12;y--;}d=m<=6?31:m===12?29:30;}}
    const wanted=[y,String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('/');apply(wanted);
  });
}
function render(){
  resetCharts();
  header();
  if(page==='data'&&demo){$('content').innerHTML='<section class="empty"><h2>مرکز داده در حالت نمونه</h2><p>برای ثبت گزارش واقعی به آرشیو محلی برگردید.</p><a class="primary" href="./#data">ورود به مرکز داده</a></section>';return;}
  if (page==='data'){renderData();return;}
  if(state.recovery&&typeof renderRecovery==='function'){renderRecovery();return;}
  if (!state.selected){
    if(!state.initialized){
      $('content').innerHTML=`<section class="welcome"><div><p>نبض سرمایه  ·  ۲٫۵</p><h2>پایش سبدهای سرمایه‌گذاری</h2>
      <p>برای شروع، فایل ابتدای دوره را یک بار در مرکز داده بارگذاری کنید. پس از آن برای هر گزارش فقط چهار فایل روزانه لازم است.</p>
      <div class="actions"><a class="primary" href="#data">راه‌اندازی و بازیابی</a><a class="button" href="?demo=1#${page==='portfolio'?'portfolio':'performance'}">مشاهده داشبورد نمونه</a></div></div>
      <svg viewBox="0 0 360 172" aria-hidden="true"><path d="M8 40H350M8 85H350M8 130H350" stroke="#38516b"/><g stroke-width="3" fill="none" stroke-linejoin="round"><path stroke="#70d8bd" d="M8 150L60 100L110 113L160 65L213 80L270 30L310 48L350 14"/><path stroke="#9abfe6" d="M8 150L60 137L110 140L160 104L213 118L270 82L310 95L350 59"/></g></svg></section>`;
    }else{
      $('content').innerHTML=`<section class="empty"><h2>${state.requested?'گزارش در انتظار بررسی':'گزارش معتبری در دسترس نیست'}</h2><p>${state.requested?'جزئیات گزارش را در مرکز داده بررسی کنید.':'پس از ثبت منابع، گزارش در این بخش نمایش داده می‌شود.'}</p><a class="primary" href="#data">مرکز داده</a></section>`;
    }
    return;
  }
  if(page==='trades')renderTrades();else if(page==='portfolio')renderPortfolio();else renderPerformance();
}
const scopeNames=['کل پرتفوی','پرتفوی منتخب','شاخص کل بورس'];
const plotMask=new Set();
let animatedValues=new Map();
let graphMeasured=false;

function metricButton(label,text,value,format,key,detail){
  return `<button class="metric" data-inspect="${detail}" type="button" aria-label="${esc(label+' '+text)}">
    <span class="metric-label">${label}</span>
    <bdi dir="ltr" class="metric-value" data-count="${value}" data-unit="${format}" data-metric="${key}">${text}</bdi>
    ${format==='money'?'<span class="metric-unit">میلیارد تومان</span>':''}
  </button>`;
}
function heroSegment(g,i){
  const prior=state.previous?.groups[i];
  const change=prior?BigInt(g.profit)-BigInt(prior.profit):null;
  return `<section class="hero-segment ${i===0?'total':'selected'}" aria-label="${groups[i]}">
    <div class="hero-label"><span class="dot"></span><h2>${groups[i]}</h2>${i===1?'<span>بدون شتوکا، کالا و توسکا</span>':''}</div>
    <div class="hero-metrics">
      ${metricButton('بازده تجمعی',percent(g.rate),g.rate*100,'percent','rate'+i,i)}
      ${metricButton('سود تجمعی',money(g.profit),Number(g.profit)/1e10,'money','profit'+i,i)}
    </div>
    <div class="hero-nav"><span>ارزش خالص دارایی</span><strong>${bdi(money(g.nav))}</strong><small>میلیارد تومان</small></div>
    <div class="hero-deltas">
      <div><span>تغییر بازده تجمعی</span><strong>${prior?signed(g.rate-prior.rate,v=>number(v*100,2)):'—'}</strong><small>واحد درصد</small></div>
      <div><span>تغییر سود</span><strong>${prior?signed(change,money):'—'}</strong><small>میلیارد تومان</small></div>
    </div>
  </section>`;
}
function marketSegment(report){
  const prior=state.previous;
  return `<section class="hero-benchmark market">
    <div class="hero-label"><span class="dot"></span><h2>شاخص کل بورس</h2></div>
    ${metricButton('بازده تجمعی',percent(report.market),report.market*100,'percent','market','market')}
    <div class="benchmark-info"><span>مقدار شاخص</span><strong>${bdi(number(report.index,Number(report.index)%1?2:0))}</strong></div>
    <div class="benchmark-info"><span>تاریخ مشاهده</span><strong>${date(report.index_day)}</strong></div>
    <div class="benchmark-info"><span>تغییر بازده تجمعی</span><strong>${prior?signed(report.market-prior.market,v=>number(v*100,2)):'—'}</strong><small>واحد درصد</small></div>
  </section>`;
}
function reportHero(report){
  return `<section class="report-hero">
    <header class="hero-caption"><h2>${evaluationBasis==='year'?(state.opening?.template&&!['1404/12/29','1405/01/01'].includes(state.opening.date)?'عملکرد از تاریخ مبنا':'عملکرد از ابتدای سال'):'عملکرد دوره انتخابی'}</h2>
      <span>${state.previous?'تغییرات نسبت به '+date(state.previous.day):'گزارش پایه برای مقایسه تغییرات'}</span>
    </header>
    <div class="hero-main">${report.groups.map(heroSegment).join('')}${marketSegment(report)}</div>
  </section>`;
}
function animateMetrics(){
  const nodes=[...document.querySelectorAll('[data-count]')];
  const start=performance.now(), previous=new Map(animatedValues);
  for(const node of nodes)animatedValues.set(node.dataset.metric,Number(node.dataset.count));
  if(reduced.matches||!previous.size)return;
  function paint(now){
    const t=Math.min(1,(now-start)/390), eased=1-(1-t)**3;
    for(const node of nodes){
      if(!node.isConnected)continue;
      const end=Number(node.dataset.count), from=previous.get(node.dataset.metric)??end;
      const value=from+(end-from)*eased, percent=node.dataset.unit==='percent';
      node.textContent=number(value,percent?2:1)+(percent?'٪':'');
    }
    if(t<1&&nodes[0]?.isConnected)requestAnimationFrame(paint);
  }
  requestAnimationFrame(paint);
}
function benchmarkRail(report){
  const extent=Math.max(1,...report.groups.map(g=>Math.abs(g.excess*100)));
  const magnitude=10**Math.floor(Math.log10(extent/2));
  const edge=Math.ceil(extent/magnitude)*magnitude;
  const tracks=report.groups.map((g,i)=>{
    const at=50+g.excess*100/edge*50, begin=Math.min(50,at), width=Math.abs(at-50);
    const v=g.excess*100;
    return `<div class="bench-row"><div class="bench-key"><span class="${i===0?'total':'selected'}"><i class="dot"></i>${groups[i]}</span>
      <strong>${signed(v,x=>number(x,2))}</strong></div>
      <svg class="bench-rail" viewBox="0 0 100 8" preserveAspectRatio="none" role="img" aria-label="${esc(groups[i]+' '+pp(g.excess))}">
        <rect x="0" y="1" width="100" height="6" rx="1.5" fill="#e7edf4"/>
        <rect x="${begin}" y="1" width="${width}" height="6" fill="${series[i]}"/>
        <line x1="50" y1="0" x2="50" y2="8" stroke="#667b93" stroke-width=".45"/>
      </svg></div>`;
  }).join('');
  return `<section class="benchmark-card panel"><header><h2>فاصله از بازار</h2><p>اختلاف بازده با شاخص کل · واحد درصد</p></header>
    ${tracks}<div class="bench-labels" dir="ltr"><span>${bdi(number(-edge))}<small>پایین‌تر</small></span><span>${bdi(number(0))}<small>شاخص</small></span><span>${bdi('+'+number(edge))}<small>بالاتر</small></span></div>
  </section>`;
}
function insightPanel(report){
  const prior=state.previous;
  const first=report.groups.map((g,i)=>{
    const market=shownSign(g.excess,v=>number(v*100,2));
    if(market==='subtle')return 'بازده '+groups[i]+' در سطح شاخص است';
    return groups[i]+' <strong>'+bdi(number(Math.abs(g.excess)*100,2))+'</strong> واحد درصد '+
      (market==='negative'?'پایین‌تر از شاخص است':'بالاتر از شاخص است');
  });
  const shares=Number(report.groups[0].value)?1-Number(report.groups[1].value)/Number(report.groups[0].value):null;
  const changes=prior?report.groups.map((g,i)=>BigInt(g.profit)-BigInt(prior.groups[i].profit)):null;
  const describe=(v,i)=>{
    const label='سود '+(i===0?'کل':'منتخب');
    if(shownSign(v,x=>money(x,2))==='subtle')return label+' ثابت ماند';
    return label+' <strong>'+bdi(money(v<0n?-v:v,2))+'</strong> میلیارد تومان '+(v>0n?'افزایش':'کاهش')+' داشت';
  };
  return `<section class="insight-card panel"><header><h2>برآیند گزارش</h2></header>
    <p>${first.join(' و ')}.</p>
    ${changes?`<p>نسبت به ${short(prior.day)}، ${changes.map(describe).join(' و ')}.</p>`:shares!==null?`<p>سهم شتوکا، کالا و توسکا از ارزش سهام ${bdi(percent(shares))} است.</p>`:''}
  </section>`;
}
function plotLegend(){
  return scopeNames.map((name,i)=>`<button type="button" class="${['total','selected','market'][i]}" data-series="${i}"
    aria-pressed="${!plotMask.has(i)}" ${i===2&&mode!=='rate'?'hidden':''}><span class="dot"></span>${name}</button>`).join('');
}
function mountTimeline(plotMode, selected){
  const canvas=$('trendChart'), tip=$('trendTip'), metric=plotMode, cacheKey=selected.id+'|'+evaluationBasis+'|'+evaluationMethod;
  graphMeasured=false;
  $('trendArea').setAttribute('aria-busy',String(metric==='rate'&&!marketCache.has(selected.id+'|'+evaluationBasis+'|'+evaluationMethod)));
  const draw=market=>{
    if(!canvas.isConnected||mode!==metric||graphMeasured)return;
    graphMeasured=true;
    $('trendArea').setAttribute('aria-busy','false');
    $('marketHint').hidden=mode!=='rate'||market.length>0;
    timeline(canvas,tip,state.history,metric,f,market,plotMask);
  };
  if(metric!=='rate'){draw([]);return;}
  if(marketCache.has(selected.id+'|'+evaluationBasis+'|'+evaluationMethod)){draw(marketCache.get(selected.id+'|'+evaluationBasis+'|'+evaluationMethod));return;}
  api('/api/market?'+new URLSearchParams({day:selected.day,revision:selected.id,basis:evaluationBasis,method:evaluationMethod})).then(values=>{
    marketCache.set(cacheKey,values);draw(values);
  }).catch(()=>draw([]));
}
function updateChartSelection(selected){
  $('trendChart').replaceWith(Object.assign(document.createElement('canvas'),{id:'trendChart',className:'chart',tabIndex:0}));
  $('trendChart').setAttribute('role','img');
  $('trendTip').hidden=true;
  $('trendUnit').textContent=(mode==='rate'?'درصد بازده تجمعی':'میلیارد تومان')+' · '+number(state.history.length)+' گزارش ثبت‌شده';
  $('marketHint').hidden=true;
  document.querySelectorAll('[data-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mode===mode)));
  document.querySelectorAll('[data-series]').forEach(button=>{
    const i=+button.dataset.series;
    button.hidden=i===2&&mode!=='rate';
    button.setAttribute('aria-pressed',String(!plotMask.has(i)));
  });
  mountTimeline(mode,selected);
}
function showMetric(r,key){
  if(key==='market'){
    openDrawer('شاخص کل بورس',`<div class="summary-line"><span>بازده تجمعی</span><strong>${bdi(number(r.market*100,6)+'٪')}</strong></div>
      <div class="summary-line"><span>مقدار شاخص</span><strong>${bdi(number(r.index,Number(r.index)%1?2:0))}</strong></div>
      <div class="summary-line"><span>تاریخ مشاهده شاخص</span><strong>${date(r.index_day)}</strong></div>`);
    return;
  }
  const i=+key,g=r.groups[i];
  openDrawer(groups[i],`<div class="summary-line"><span>بازده تجمعی</span><strong>${bdi(number(g.rate*100,6)+'٪')}</strong></div>
    <div class="summary-line"><span>فاصله از شاخص · واحد درصد</span><strong>${signed(g.excess,v=>number(v*100,6))}</strong></div>`+bridgeTable(g));
}
function bridgePanel(r){
  const g=r.groups[bridgeGroup];
  $('bridgeSummary').innerHTML=`<span>ارزش ابتدای دوره<strong>${bdi(money(g.nav0))}</strong></span>
    <span>ارزش خالص پایان گزارش<strong>${bdi(money(g.nav))}</strong></span>`;
  const bars=bridgeParts(g);
  $('bridgeSteps').innerHTML=bars.map(({label,amount,kind},i)=>`<button type="button" data-step="${i}" class="${kind}">
     <span>${label}</span><bdi dir="ltr">${kind==='balance'?money(amount):plus(amount,money)}</bdi>
     </button>`).join('');
  $('bridgeSteps').querySelectorAll('button').forEach(button=>button.onclick=()=>bridgeDetails(r,+button.dataset.step));
  const canvas=$('bridgeChart'), next=Object.assign(document.createElement('canvas'),{id:'bridgeChart',className:'chart bridge-chart'});
  next.setAttribute('role','img');canvas.replaceWith(next);$('bridgeTip').hidden=true;
  bridge(next,$('bridgeTip'),g,f,index=>bridgeDetails(r,index));
}
function bridgeDetails(r,index){
  const g=r.groups[bridgeGroup], part=bridgeParts(g)[index];
  let source='';
  if(index===1||index===2){
    const label=index===1?'deposit':'withdrawal', amount=entry=>bridgeGroup===0?entry.total:entry.amount;
    const relevant=r.cash_audit.filter(entry=>entry.kind===label&&BigInt(amount(entry))!==0n);
    source=relevant.length?`<ul class="flow-list">${relevant.map(entry=>`<li><strong>${date(entry.day)} · ${bdi(rial(amount(entry)))} ریال</strong>
      <p>${esc(entry.label)}</p><p class="subtle">${esc(entry.note)} ${esc(entry.source)}</p></li>`).join('')}</ul>`:'<p class="inline-note">برای این سبد سند تخصیص‌یافته‌ای در گزارش نیست.</p>';
  }else if(index===4){
    const relevant=r.dividend_audit.filter(entry=>BigInt(entry.amount)!==0n&&(bridgeGroup===0||!isMajor(entry.key)));
    source=`<ul class="flow-list">${relevant.map(entry=>`<li><strong>${esc(entry.symbol)} · ${bdi(rial(entry.amount))} ریال</strong>
      <p>${date(entry.day)} · ${esc(entry.note)}</p></li>`).join('')}</ul>`;
  }else source=bridgeTable(g);
  openDrawer(part.label,`<div class="summary-line"><span>${groups[bridgeGroup]}</span><strong>${bdi(rial(part.amount))} ریال</strong></div>`+source);
}
function renderPerformance(){
  const r=state.selected;
  const archiveNote=state.fallback?'<p class="inline-note warn report-notice">نسخه معتبر قبلی نمایش داده می‌شود. آخرین ورودی این تاریخ در مرکز داده در انتظار بررسی است.</p>':
    state.archived?`<p class="inline-note warn report-notice">محاسبه بایگانی‌شده · نسخه ${number(r.version)} گزارش ${date(r.day)}</p>`:'';
  const choices=[['rate','بازده'],['profit','سود'],['nav','ارزش خالص']];
  $('content').innerHTML=`${archiveNote}${reportHero(r)}
    ${r.provisional?`<section class="panel period-alert"><strong>سود نقدی بدون تاریخ تحقق · ${number(r.unknownDividendCount)} مورد</strong><span>${state.evaluation?.annual?'در بازده تجمعی به‌صورت موقت منظور شده است.':'در بازده دوره کوتاه منظور نشده است.'} مبلغ نامشخص کل: ${money(r.groups[0].unknownDividend||0)} میلیارد تومان.</span><a class="button small" href="#data">کنترل سود نقدی</a></section>`:''}
    <section class="panel return-audit"><div><h2>جزئیات سرمایه موزون</h2><p>مبالغ به میلیارد تومان · ${evaluationMethod==='dietz'?'Modified Dietz':'مرجع اکسل'}</p></div><div class="return-audit-grid">${r.groups.map((g,i)=>`<div><h3>${groups[i]}</h3><span>ارزش مبنا <b>${money(g.nav0)}</b></span><span>خالص جریان منابع <b>${money(BigInt(g.deposits)-BigInt(g.withdrawals))}</b></span><span>سرمایه موزون <b>${g.denominator==null?'—':money(g.denominator)}</b></span><span>سود نقدی منظورشده <b>${money(g.dividends)}</b></span></div>`).join('')}</div><div class="audit-fresh">آخرین سند حسابداری: ${date(r.ledger?.filter(x=>x.event).map(x=>x.day).sort().at(-1))} · آخرین معامله: ${date(r.trades?.map(x=>x.day).sort().at(-1))} · تاریخ شاخص مبنا: ${date(state.opening?.index_date)}</div></section>
    <div class="performance-grid">
      <section class="panel trend-panel">
        <div class="panel-heading"><div><h2>مسیر سرمایه</h2><p id="trendUnit">${mode==='rate'?'درصد بازده تجمعی':'میلیارد تومان'} · ${number(state.history.length)} گزارش ثبت‌شده</p></div>
        <div class="segment" aria-label="معیار نمودار">${choices.map(([key,label])=>`<button type="button" data-mode="${key}" aria-pressed="${mode===key}">${label}</button>`).join('')}</div></div>
        <div class="legend" aria-label="نمایش سری‌های نمودار">${plotLegend()}</div>
        <div id="trendArea" class="chart-block"><canvas id="trendChart" class="chart" role="img" tabindex="0"></canvas><div id="trendTip" class="chart-tip" hidden></div></div>
        <p id="marketHint" class="chart-note" hidden>تاریخچه شاخص برای این گزارش در دسترس نیست.</p>
        <p class="chart-note">هر نقطه پرتفوی یک گزارش ثبت‌شده است. فاصله میان گزارش‌ها در نمودار باز می‌ماند.</p>
      </section>
      <aside class="management-column">${benchmarkRail(r)}${insightPanel(r)}</aside>
    </div>
    <section class="panel bridge-panel">
      <div class="panel-heading"><div><h2>مسیر تغییر ارزش سرمایه</h2><p>مبالغ به میلیارد تومان</p></div>
        <div class="actions"><div class="segment" aria-label="سبد نمودار"><button type="button" data-bridge="0" aria-pressed="${bridgeGroup===0}">کل پرتفوی</button>
        <button type="button" data-bridge="1" aria-pressed="${bridgeGroup===1}">منتخب</button></div><button id="bridgeDetail" class="button">صورت تطبیق</button></div></div>
      <div id="bridgeSummary" class="bridge-summary"></div>
      <div class="chart-block"><canvas id="bridgeChart" class="chart bridge-chart" role="img"></canvas><div id="bridgeTip" class="chart-tip" hidden></div></div>
      <div id="bridgeSteps" class="bridge-steps"></div>
    </section>`;
  document.querySelectorAll('[data-inspect]').forEach(button=>button.onclick=()=>showMetric(r,button.dataset.inspect));
  document.querySelectorAll('[data-mode]').forEach(button=>button.onclick=()=>{if(mode===button.dataset.mode)return;mode=button.dataset.mode;updateChartSelection(r);});
  document.querySelectorAll('[data-series]').forEach(button=>button.onclick=()=>{
    const i=+button.dataset.series;
    if(plotMask.has(i))plotMask.delete(i);else plotMask.add(i);
    updateChartSelection(r);
  });
  document.querySelectorAll('[data-bridge]').forEach(button=>button.onclick=()=>{
    bridgeGroup=+button.dataset.bridge;
    document.querySelectorAll('[data-bridge]').forEach(control=>control.setAttribute('aria-pressed',String(+control.dataset.bridge===bridgeGroup)));
    bridgePanel(r);
  });
  $('bridgeDetail').onclick=()=>openDrawer('صورت تطبیق ارزش خالص دارایی‌ها',bridgeTable(r.groups[bridgeGroup]));
  mountTimeline(mode,r);bridgePanel(r);animateMetrics();
}
function bridgeTable(r){
  return `<p class="subtle small">تمام مبالغ به ریال</p>`+[
    ['ارزش خالص ابتدای دوره',r.nav0],['واریز',r.deposits],['برداشت',-BigInt(r.withdrawals)],
    ['سود دوره',r.profit],['کسر سود نقدی شناسایی‌شده',-BigInt(r.dividends)],
    ['ارزش خالص پایان دوره',r.nav],['خالص ارزش فروش سهام',r.value],['مانده حساب کارگزاری',r.cash]
  ].map(([label,v])=>`<div class="summary-line"><span>${label}</span><strong>${bdi(rial(v))}</strong></div>`).join('');
}
function consolidate(rows){
  const combined=new Map();
  for(const row of rows||[]){
    const existing=combined.get(row.key);
    if(!existing){combined.set(row.key,{...row,rawRows:[row]});continue;}
    existing.rawRows.push(row);
    for(const k of ['quantity','net_market_value','last_dividend','total_pnl'])existing[k]=BigInt(existing[k]??0)+BigInt(row[k]??0);
  }
  return combined;
}
let portfolioScope=0, showAllPositions=false;
function valueMeter(ratio,label=''){
  return `<svg class="value-meter" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
    <rect x="0" y="0" width="100" height="8" rx="1.5" fill="#eaf0f6"/>
    <rect x="0" y="0" width="${Math.max(0,Math.min(100,ratio*100))}" height="8" rx="1.5" fill="${label||'#4484b3'}"/></svg>`;
}
function portfolioSummary(report,prev){
  const delta=prev?BigInt(report.value)-BigInt(prev.value):null;
  return `<section class="portfolio-band panel" aria-label="خلاصه ارزش سبد">
    <div class="portfolio-lead"><span>خالص ارزش فروش سهام</span><button type="button" class="text-button" id="scopeValue">${bdi(money(report.value))}</button><small>میلیارد تومان</small></div>
    <div><span>تغییر ارزش فروش</span><strong>${delta===null?'—':signed(delta,money)}</strong><small>میلیارد تومان${prev?' · نسبت به '+short(state.previous.day):''}</small></div>
    <div><span>خالص ارزش دارایی‌ها</span><strong>${bdi(money(report.nav))}</strong><small>میلیارد تومان</small></div>
    <div><span>مانده حساب کارگزاری</span><strong>${bdi(money(report.cash))}</strong><small>میلیارد تومان</small></div>
  </section>`;
}
function concentrationCard(weight,label,primary){
  return `<aside class="concentration-card panel"><header><h2>تمرکز سرمایه‌گذاری</h2><p>${label}</p></header>
    <strong>${bdi(percent(weight))}</strong>${valueMeter(weight,primary)}
    <div class="concentration-foot"><span>سهم از ارزش سهام</span><span>${groups[portfolioScope]}</span></div></aside>`;
}
function renderPortfolio(){
  const current=consolidate(state.selected.holdings), past=consolidate(state.previous?.holdings);
  const scope=portfolioScope, report=state.selected.groups[scope], recent=state.previous?.groups[scope];
  const base=Number(report.value), oldBase=recent?Number(recent.value):0;
  const include=row=>scope===0||!isMajor(row.key);
  const valid=[...current.values()].filter(r=>include(r)&&Number(r.net_market_value)>0)
    .sort((a,b)=>Number(b.net_market_value)-Number(a.net_market_value));
  const totals=major.map((label,i)=>({label,value:valid.filter(r=>i===3?!isMajor(r.key):r.key===label)
    .reduce((acc,r)=>acc+BigInt(r.net_market_value),0n)}));
  const top=scope===0?totals.slice(0,3):valid.slice(0,3);
  const concentrated=base?top.reduce((sum,r)=>sum+Number(r.value??r.net_market_value),0)/base:0;
  const concentrationLabel=scope===0?'مجموع وزن شتوکا، کالا و توسکا':'مجموع وزن سه نماد بزرگ منتخب';
  const displayRows=[...current.values()].filter(include);
  if(showHistory)for(const [key,row] of past){
    if(!current.has(key)&&include(row))displayRows.push({...row,quantity:0,net_market_value:0,removed:true});
  }
  const allocations=scope===0?`<div class="allocation"><figure class="allocation-ring">
     <canvas id="donut" class="donut" role="img"></canvas><div class="donut-value"><span>خالص ارزش فروش</span><strong>${bdi(money(report.value))}</strong><small>میلیارد تومان</small></div></figure>
     <div class="allocation-list">${totals.map((r,i)=>`<button type="button" class="allocation-row color-${i}" data-sector="${i}" aria-pressed="${portfolioFilter===i}">
       <span><i class="dot"></i>${r.label}</span><bdi dir="ltr">${money(r.value)}</bdi><strong>${bdi(percent(base?Number(r.value)/base:0))}</strong>
       </button>`).join('')}</div></div>`:
    `<div class="holding-bars">${valid.slice(0,7).map(r=>`<button type="button" data-asset="${esc(r.key)}"><span>${esc(r.symbol)}</span>
      ${valueMeter(base?Number(r.net_market_value)/base:0,'#2b8a7a')}
      <strong>${bdi(percent(base?Number(r.net_market_value)/base:0))}</strong><bdi dir="ltr">${money(r.net_market_value)}</bdi></button>`).join('')}
      ${valid.length>7?`<button type="button" id="others"><span>سایر نمادها</span>${valueMeter(base?valid.slice(7).reduce((sum,r)=>sum+Number(r.net_market_value),0)/base:0,'#85a69f')}
        <strong>${bdi(percent(base?valid.slice(7).reduce((sum,r)=>sum+Number(r.net_market_value),0)/base:0))}</strong>
        <bdi dir="ltr">${money(valid.slice(7).reduce((sum,r)=>sum+BigInt(r.net_market_value),0n))}</bdi></button>`:''}
      ${valid.length?'':'<p class="inline-note">برای این سبد دارایی بورسی ثبت نشده است.</p>'}</div>`;
  $('content').innerHTML=`<div class="portfolio-controls"><div class="segment" aria-label="دامنه ساختار پرتفوی">
     ${groups.map((label,i)=>`<button type="button" data-scope="${i}" aria-pressed="${scope===i}">${label}</button>`).join('')}</div>
     <span>${scope===0?'مخرج وزن‌ها، خالص ارزش فروش سهام کل است.':'مخرج وزن‌ها، خالص ارزش فروش سهام منتخب است.'}</span></div>
     ${portfolioSummary(report,recent)}<div class="allocation-layout"><section class="panel allocation-panel">
     <div class="panel-heading"><div><h2>${scope===0?'ترکیب دارایی‌ها':'ترکیب نمادهای منتخب'}</h2><p>ارزش فروش به میلیارد تومان · وزن از ارزش سهام ${scope===0?'کل':'منتخب'}</p></div>
     ${portfolioFilter!==null?'<button id="clearGroup" type="button" class="button small">پاک‌کردن فیلتر گروه</button>':''}</div>
     ${allocations}</section>${concentrationCard(concentrated,concentrationLabel,scope===0?'#315b80':'#328777')}</div>
     <section class="panel positions-panel"><div class="panel-heading">
       <div><h2>نمادهای ${scope===0?'کل پرتفوی':'پرتفوی منتخب'}</h2><p>ارزش و سود و زیان کارگزاری به میلیارد تومان</p><p id="positionFilter" class="filter-chip" hidden></p></div>
       <div class="actions table-actions"><label class="table-checkbox"><input type="checkbox" id="showHistory" ${showHistory?'checked':''}> نمادهای بدون مانده و خروجی</label>
         <input id="search" class="search" type="search" value="${esc(search)}" placeholder="جست‌وجوی نماد" aria-label="جست‌وجوی نماد"></div></div>
       <div class="tablewrap positions-scroll"><table><thead><tr>${[['symbol','نماد'],['qty','تعداد سهام'],['value','ارزش فروش'],['weight','وزن از ارزش سهام'],['broker','سود و زیان کارگزاری'],['change','تغییر ارزش']].map(([key,l])=>`<th scope="col" ${sortKey===key?`aria-sort="${sortDir===1?'ascending':'descending'}"`:''}><button type="button" data-sort="${key}">${l}${sortKey===key?(sortDir===1?' ↑':' ↓'):''}</button></th>`).join('')}</tr></thead><tbody id="positions"></tbody></table></div>
       <div id="positionFoot" class="table-foot" hidden><span id="positionCount"></span><button type="button" id="allPositions" class="button">نمایش همه نمادها</button></div>
     </section>`;
  const normalized=s=>s.replace(/[\s\u200c]/g,'').replaceAll('ي','ی').replaceAll('ك','ک');
  function renderRows(){
    const listed=displayRows.map(row=>{
      const prev=past.get(row.key), weight=base?Number(row.net_market_value)/base:0;
      const weightBefore=oldBase?Number(prev?.net_market_value??0)/oldBase:0;
      return {...row,qty:row.quantity,value:row.net_market_value,weight,broker:row.total_pnl??0,weightBefore,
        change:BigInt(row.net_market_value)-BigInt(prev?.net_market_value??0)};
    }).filter(row=>(showHistory||BigInt(row.qty)>0n||BigInt(row.value)>0n)&&
      (portfolioFilter===null||(portfolioFilter===3?!isMajor(row.key):row.key===major[portfolioFilter]))&&
      normalized(row.key).includes(normalized(search)));
    listed.sort((a,b)=>{
      const x=a[sortKey],y=b[sortKey];
      if(sortKey==='symbol')return sortDir*x.localeCompare(y,'fa');
      if(sortKey==='weight')return sortDir*(x-y);
      return sortDir*(BigInt(x)>BigInt(y)?1:BigInt(x)<BigInt(y)?-1:0);
    });
    const filtered=showAllPositions||search?listed:listed.slice(0,10);
    $('positions').innerHTML=filtered.length?filtered.map(r=>`<tr data-row="${esc(r.key)}"><td>
      <button class="text-button rowlink" type="button" data-symbol="${esc(r.key)}">${esc(r.symbol)}</button>${r.removed?' <span class="tag neutral">خروجی</span>':''}
      </td><td>${bdi(rial(r.qty))}</td><td>${bdi(money(r.value,2))}</td><td>
      <span class="weight-cell">${bdi(percent(r.weight))}${valueMeter(r.weight,scope===0?'#315b80':'#328777')}</span></td>
      <td>${r.total_pnl==null||r.removed?'—':signed(r.total_pnl,v=>money(v,2))}</td>
      <td>${recent?signed(r.change,v=>money(v,2)):'—'}</td></tr>`).join(''):
      '<tr><td colspan="6" class="empty-row">نمادی برای این انتخاب پیدا نشد.</td></tr>';
    const map=new Map(listed.map(r=>[r.key,r]));
    $('positions').querySelectorAll('[data-row]').forEach(tr=>tr.onclick=()=>symbolDetails(map.get(tr.dataset.row)));
    $('positionFoot').hidden=listed.length<=10||Boolean(search);
    $('allPositions').textContent=showAllPositions?'نمایش ۱۰ نماد':'نمایش همه نمادها';
    $('positionCount').textContent=number(filtered.length)+' از '+number(listed.length)+' نماد';
    $('positionFilter').hidden=portfolioFilter===null;
    $('positionFilter').textContent=portfolioFilter===null?'':'فیلتر نمایش · '+major[portfolioFilter];
  }
  const changeFilter=i=>{
    portfolioFilter=portfolioFilter===i?null:i;
    document.querySelectorAll('[data-sector]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.sector===portfolioFilter)));
    const panel=$('donut');
    if(panel){
      const clone=panel.cloneNode();
      panel.replaceWith(clone);donut(clone,totals,portfolioFilter,f,changeFilter);
    }
    const clear=$('clearGroup');
    if(clear)clear.hidden=portfolioFilter===null;
    else if(portfolioFilter!==null){
      const control=Object.assign(document.createElement('button'),{id:'clearGroup',type:'button',className:'button small',textContent:'پاک‌کردن فیلتر گروه'});
      control.onclick=()=>changeFilter(portfolioFilter);
      document.querySelector('.allocation-panel .panel-heading').append(control);
    }
    renderRows();
  };
  document.querySelectorAll('[data-scope]').forEach(b=>b.onclick=()=>{
    if(+b.dataset.scope===portfolioScope)return;
    portfolioScope=+b.dataset.scope;portfolioFilter=null;showAllPositions=false;search='';
    render();document.querySelector('[data-scope="'+portfolioScope+'"]').focus();
  });
  document.querySelectorAll('[data-sector]').forEach(b=>b.onclick=()=>changeFilter(+b.dataset.sector));
  $('clearGroup')?.addEventListener('click',()=>changeFilter(portfolioFilter));
  if(scope===0)donut($('donut'),totals,portfolioFilter,f,changeFilter);
  document.querySelectorAll('[data-asset]').forEach(b=>b.onclick=()=>symbolDetails(current.get(b.dataset.asset)));
  $('others')?.addEventListener('click',()=>openDrawer('سایر نمادهای منتخب',valid.slice(7)
    .map(r=>`<div class="summary-line"><span>${esc(r.symbol)}</span><strong>${bdi(rial(r.net_market_value))} ریال</strong></div>`).join('')));
  $('scopeValue').onclick=()=>openDrawer('ارزش سبد · '+groups[scope],bridgeTable(report));
  $('search').oninput=e=>{search=e.target.value.trim();renderRows();};
  $('showHistory').onchange=e=>{showHistory=e.target.checked;render();$('showHistory').focus();};
  $('allPositions').onclick=()=>{showAllPositions=!showAllPositions;renderRows();};
  document.querySelectorAll('[data-sort]').forEach(btn=>btn.onclick=()=>{
    const key=btn.dataset.sort;sortDir=sortKey===key?-sortDir:key==='symbol'?1:-1;sortKey=key;
    document.querySelectorAll('[data-sort]').forEach(b=>{
      const th=b.closest('th'), selected=b.dataset.sort===sortKey;
      b.textContent=b.textContent.replace(/ [↑↓]$/,'')+(selected?(sortDir===1?' ↑':' ↓'):'');
      if(selected)th.setAttribute('aria-sort',sortDir===1?'ascending':'descending');else th.removeAttribute('aria-sort');
    });
    renderRows();
  });
  renderRows();
}
function symbolDetails(row){
  const props={quantity:'تعداد مانده',buy_quantity:'تعداد خرید',sell_quantity:'تعداد فروش',last_price:'آخرین قیمت',closing_price:'قیمت پایانی',
    price_change:'تغییر قیمت (منبع)',average_price:'قیمت میانگین',breakeven_price:'قیمت سربه‌سر',total_breakeven_price:'سربه‌سر کل',
    acquisition_cost:'بهای کل خرید',net_market_value:'خالص ارزش فروش',daily_pnl:'بازدهی روز به ریال',total_dividend:'سود مجمع',
    last_dividend:'آخرین سود مجمع',corrected_dividend:'سود مجمع اصلاح‌شده (ستون P)',realized_pnl:'سود و زیان فروش',
    unrealized_pnl:'سود و زیان مانده',unrealized_return:'درصد سود و زیان مانده',total_pnl:'سود و زیان کل کارگزاری',
    total_return:'درصد سود و زیان کل',reported_weight:'وزن ثبت‌شده کارگزاری',tse_id:'شناسه TSE'};
  const recognized=state.selected.dividend_audit.filter(d=>d.key===row.key);
  const groupValue=Number(state.selected.groups[portfolioScope].value);
  const previous=state.previous;
  const previousRow=previous?consolidate(previous.holdings).get(row.key):null;
  const previousValue=Number(previous?.groups[portfolioScope].value||0);
  const weight=groupValue?Number(row.net_market_value)/groupValue:0;
  const oldWeight=previousValue?Number(previousRow?.net_market_value??0)/previousValue:0;
  const change=BigInt(row.net_market_value)-BigInt(previousRow?.net_market_value??0);
  const intro=row.removed?'جزئیات آخرین ردیف موجود در گزارش قبل. ارزش جاری ردیف در این تاریخ صفر است.':
    'مبالغ به ریال‌اند. محاسبه سود سال مالی به تفکیک نماد به داده تکمیلی معاملات و اقدامات شرکتی نیاز دارد.';
  openDrawer('نماد '+row.symbol,`<p class="inline-note">${intro}</p>
    <div class="summary-line"><span>وزن در ${groups[portfolioScope]}</span><strong>${bdi(percent(weight))}</strong></div>
    ${previous?`<div class="summary-line"><span>تغییر وزن · واحد درصد</span><strong>${signed(weight-oldWeight,v=>number(v*100,2))}</strong></div>
      <div class="summary-line"><span>تغییر ارزش · ریال</span><strong>${signed(change,rial)}</strong></div>`:''}
    ${recognized.length?`<details class="symbol-details"><summary>سوابق سود نقدی در روش مرجع</summary>${recognized.map(d=>`<div class="summary-line"><span>${date(d.day)} · ${esc(d.note)}</span><strong>${bdi(rial(d.amount))}</strong></div>`).join('')}</details>`:''}
    ${row.rawRows.map((r,j)=>`<section>${row.rawRows.length>1?`<h3>ردیف منبع ${number(j+1)}</h3>`:''}${Object.entries(props).filter(([k])=>r[k]!==null&&r[k]!==undefined&&r[k]!=='').map(([k,label])=>
    `<div class="summary-line"><span>${label}</span><strong>${bdi(k==='tse_id'?r[k]:typeof r[k]==='string'&&r[k].includes('.')?number(Number(r[k]),2):rial(r[k]))}</strong></div>`).join('')}</section>`).join('')}`);
}
function renderInitialConfig(){
  document.querySelector('.ingest').insertAdjacentHTML('afterend',`<section class="panel setup-panel" id="baselineSetup"><div class="panel-heading"><div><h2>تعریف پرتفوی اولیه</h2>
  <p>فایل ابتدای دوره خود را یک بار ثبت کنید؛ تاریخ، مانده نقد، تعداد و قیمت نمادها مستقیماً خوانده می‌شوند.</p></div></div>
  <div class="actions"><a class="button" href="../v2.2/CapitalPulse-Opening-Template.xlsx" download>دریافت قالب جایگزین (اختیاری)</a></div>
  <form id="referenceForm"><div class="drop"><span class="drop-icon">${icon('upload')}</span>
  <label for="referenceFile"><strong>فایل اکسل ابتدای دوره</strong></label>
  <input id="referenceFile" type="file" class="field" accept=".xlsx" required>
  <button class="primary" type="submit">ثبت مبنای مالی</button>
  <p id="referenceStatus" class="subtle small" role="status">مقدار شاخص مبنا از اولین فایل شاخص روزانه استخراج می‌شود. در قالب ابتدای دوره، ارزش دارایی از تعداد × قیمت به دست می‌آید.</p></div></form></section>`);
  $('referenceForm').onsubmit=async ev=>{
    ev.preventDefault();
    const file=$('referenceFile').files[0], status=$('referenceStatus');
    if(!file||!file.name.toLowerCase().endsWith('.xlsx')||file.size>8*1024*1024){
      status.className='negative small';status.textContent='یک فایل مرجع XLSX تا ۸ مگابایت انتخاب کنید.';return;
    }
    const form=new FormData();
    form.append('files',file,file.name);
    const button=ev.target.querySelector('button');
    button.disabled=true;
    status.className='subtle small';status.textContent='در حال تطبیق اسناد و محاسبات فایل مرجع…';
    try{
      const result=await api('/api/reference',{method:'POST',body:form});
      await load({basis:'year'});setPage('data');toast('مبنای مالی '+date(result.day)+' ثبت شد. تاریخ و فایل‌های گزارش روزانه را تکمیل کنید.');
    }catch(error){status.className='negative small';status.textContent=error.message;}
    finally{button.disabled=false;}
  };
}
function renderData(){
  const target=state.archive.find(row=>row.day===(state.requested||state.selected?.day));
  const pendingCount=state.archive.filter(row=>row.pending.length).length;
  $('content').innerHTML=`<section class="panel ingest"><div class="panel-heading"><div><h2>ثبت گزارش روزانه</h2>
    <p>چهار فایل هم‌تاریخ را بارگذاری کنید. تاریخ از عنوان گزارش‌ها خوانده می‌شود و در صورت نیاز قابل انتخاب است.</p></div><div class="status light" id="stepStatus"></div></div>
    <div id="manualDate" class="manual-date report-date-field">
      <label for="manualMonth">تاریخ گزارش انتخابی شما</label><select class="field" id="manualDay" aria-label="روز"><option value="">روز</option>${Array.from({length:31},(_,i)=>`<option value="${i+1}">${number(i+1)}</option>`).join('')}</select>
      <select class="field" id="manualMonth" aria-label="ماه"><option value="">ماه</option>${months.map((m,i)=>`<option value="${i+1}">${m}</option>`).join('')}</select><span>۱۴۰۵</span></div>
    <div id="drop" class="upload-zone">
    <div id="slots" class="upload-slots"></div>
    <input id="upload" type="file" accept=".xlsx" multiple hidden><div class="upload-controls">
    <button class="button" id="pickFiles">${icon('upload')} انتخاب فایل‌ها</button>

    <button class="primary" id="submitFiles" disabled>محاسبه و مشاهده گزارش</button></div>
    <p id="progress" class="subtle small" role="status"></p></div></section>
    <div class="archive-tools panel"><div><h2>تاریخچه و پشتیبان</h2><p class="subtle small">${number(state.archive.length)} تاریخ ثبت‌شده · ${number(pendingCount)} گزارش در انتظار بررسی</p></div>
      <div class="archive-status"><span>آخرین گزارش معتبر <b>${date(state.latest)}</b></span>
       <span>آخرین ورودی <b>${state.latest_upload?date(state.latest_upload.day):'—'}</b></span>
       <span>گزارش بازشده از آرشیو <b>${date(state.selected?.day||state.requested)}</b></span></div>
       <div class="actions">${state.initialized?'<a class="button" href="#data" data-download="/api/backup">دریافت پشتیبان</a>':''}
       <button class="button" id="pickRestore">بازیابی پشتیبان</button><input id="restoreFile" type="file" accept=".gz" hidden>
       <button id="recentErrors" class="button">سوابق خطاها</button></div></div>
    <section class="panel archive-table"><div class="panel-heading"><h2>آرشیو گزارش‌ها</h2>
      <input id="archiveFilter" class="search" type="search" aria-label="جست‌وجوی تاریخ" placeholder="جست‌وجوی تاریخ شمسی" value="${esc(archiveFilter)}"></div>
    <div class="tablewrap"><table><thead><tr><th>تاریخ گزارش</th><th>وضعیت</th><th>آخرین نسخه</th><th>فایل منبع</th><th>اقدامات</th></tr></thead>
    <tbody id="archiveRows"></tbody></table></div></section>`;
  const drop=$('drop'), input=$('upload');
  $('pickFiles').onclick=()=>{expectedRole=null;input.click();};
  input.onchange=e=>{const files=Array.from(e.target.files), expected=expectedRole;expectedRole=null;input.value='';stageFiles(files,expected);};
  drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('is-over');});
  drop.addEventListener('dragleave',e=>{if(!drop.contains(e.relatedTarget))drop.classList.remove('is-over');});
  drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('is-over');if(!busy)stageFiles(Array.from(e.dataTransfer.files));});
  $('submitFiles').onclick=action(submitFiles);
  $('manualMonth').value=chosenMonth;$('manualDay').value=chosenDay;
  for(const name of ['manualDay','manualMonth'])$(name).onchange=()=>{
    importIssue='';
    const m=chosenMonth=$('manualMonth').value,d=chosenDay=$('manualDay').value;
    manualDate=m&&d?`1405/${m.padStart(2,'0')}/${d.padStart(2,'0')}`:'';
    showStaged();
  };
  $('pickRestore').onclick=()=>$('restoreFile').click();
  $('restoreFile').onchange=action(async e=>{const file=e.target.files[0];e.target.value='';if(file)await restorePreview(file);});
  $('recentErrors').onclick=()=>openDrawer('سوابق خطاهای ورود',state.log.length?state.log.map(r=>
    `<div class="review-entry"><small class="subtle">${esc(localStamp(r.stamp))}</small><p>${esc(r.message)}</p></div>`).join(''):
    '<p class="inline-note">در حال حاضر خطایی ثبت نشده است.</p>');
  $('archiveFilter').oninput=e=>{archiveFilter=e.target.value;renderArchive();};
  if(!state.initialized){renderInitialConfig();}else if(state.opening){
    const base=state.mainOpening||state.opening;
    document.querySelector('.ingest').insertAdjacentHTML('beforebegin',`<section class="panel archive-tools"><div><h2>مبنای مالی ثبت‌شده</h2><p>تاریخ: ${date(base.date)} · مانده نقد: ${bdi(rial(base.cash))} ریال · شاخص: ${base.index==null?'پس از اولین فایل شاخص تعیین می‌شود':number(base.index,2)+' ('+date(base.index_date)+')'}</p></div>${base.source?'<a class="button" href="#data" data-download="/api/source/0/reference">دریافت فایل مبنا</a>':''}<button id="dataAddBasis" class="button">ثبت یا تغییر مبنای ارزیابی</button></section>`);
    $('dataAddBasis').onclick=()=>openBasisUpload('',state.selected?.day||state.latest);

  }
  if(state.selected?.weighted&&!state.archived){
    document.querySelector('.ingest').insertAdjacentHTML('beforebegin','<section class="panel archive-tools"><div><h2>اصلاحات اختیاری</h2><p>پیش‌فرض‌ها به صورت خودکار اعمال شده‌اند. فقط در صورت مغایرت اصلاح کنید.</p></div><div class="actions"><button id="correctDiv" class="button">اصلاح سود نقدی</button><button id="correctFlow" class="button">اصلاح تخصیص منابع</button></div></section>');
    $('correctDiv').onclick=()=>correctionDrawer('div');$('correctFlow').onclick=()=>correctionDrawer('flow');
  }
  renderArchive();
  showStaged();
  if(target?.pending.length&&state.requested&&!$('drawer').open)review(target);
}
function reportSearch(s){
  const digits='۰۱۲۳۴۵۶۷۸۹';
  return s.trim().replace(/[۰-۹]/g,x=>String(digits.indexOf(x))).replace(/[-.]/g,'/').replace(/\s+/g,' ');
}
function renderArchive(){
  const q=reportSearch(archiveFilter);
  const hits=state.archive.filter(r=>!q||r.day.includes(q)||reportSearch(date(r.day)).includes(q));
  $('archiveRows').innerHTML=hits.map(r=>{
    const active=r.versions.find(v=>v.active);
    return `<tr><td>${date(r.day)}</td><td><span class="tag ${r.pending.length?'warn':''}">${r.pending.length?'در انتظار بررسی':'اعتبارسنجی‌شده'}</span></td>
      <td>${number(active.version)}</td><td>${number(Object.keys(active.files).length)}</td><td><div class="actions">
      ${r.pending.length?`<button class="text-button" data-review="${r.day}">بررسی مغایرت</button>`:`<button class="text-button" data-view="${r.day}">نمای عملکرد</button>`}
      <button class="button small" data-archive="${r.day}">نسخه‌ها و فایل‌ها</button></div></td></tr>`;
  }).join('')||'<tr><td colspan="5">گزارشی برای این تاریخ پیدا نشد.</td></tr>';
  document.querySelectorAll('[data-archive]').forEach(b=>b.onclick=()=>archiveDetails(state.archive.find(r=>r.day===b.dataset.archive)));
  document.querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>review(state.archive.find(r=>r.day===b.dataset.review)));
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=action(async()=>{await load({day:b.dataset.view,basis:evaluationBasis!=='year'&&b.dataset.view<(state.evaluation?.start||evaluationBasis)?'year':evaluationBasis});setPage('performance');}));
}
function localStamp(stamp){
  const parsed=new Date(stamp);
  if(!Number.isFinite(+parsed))return '';
  return new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'}).format(parsed);
}
async function stageFiles(files,expected){
  if(busy||!files.length)return;
  if(files.length>4||files.some(r=>!r.name.toLowerCase().endsWith('.xlsx')||r.size>8*1024*1024)){
    toast('حداکثر چهار فایل XLSX تا ۸ مگابایت برای هر فایل انتخاب کنید.',true);return;
  }
  verifying++;importIssue='';
  if(expected)slotErrors.delete(expected);
  showStaged();
  const data=new FormData();
  files.forEach(file=>data.append('files',file));
  try{
    const checks=await api('/api/inspect',{method:'POST',body:data});
    for(let i=0;i<checks.length;i++){
      const c=checks[i], file=files[i];
      if(c.error||expected&&c.role!==expected){
        const error=c.error||'نوع فایل با این جایگاه مطابقت ندارد.';
        if(expected)slotErrors.set(expected,error);
        importIssue=c.name+' · '+error;toast(importIssue,true);
        continue;
      }
      staged.set(c.role,{file,day:c.day});
      slotErrors.delete(c.role);
    }
  }catch(error){importIssue=error.message;toast(error.message,true);}
  finally{verifying--;showStaged();}
}
function showStaged(){
  if(!$('submitFiles'))return;
  const prev=$('slots');
  prev.innerHTML=dailySlots.map((r,i)=>{
    const chosen=staged.get(r), error=slotErrors.get(r);
    return `<div class="upload-slot ${error?'issue':chosen?'has-file':''}">
      <div class="slot-head"><i>${icon(i===0?'pie':i===1?'layers':'trend')}</i>
        <span class="tag ${error?'warn':chosen?'':'neutral'}">${error?'دارای مغایرت':chosen?'معتبر':verifying?'در حال بررسی':'در انتظار فایل'}</span></div>
      <h3>${fileRoles[r]}</h3><div class="slot-description">${chosen?esc(chosen.file.name):slotHelp[r]}</div>
      ${chosen?.day?`<span class="subtle small">${date(chosen.day)}</span>`:''}
      ${error?`<span class="negative small">${esc(error)}</span>`:''}
      <div class="slot-actions"><button type="button" class="button small" data-pick="${r}" ${busy?'disabled':''}>${chosen?'تعویض فایل':'انتخاب فایل'}</button>
      ${chosen?`<button type="button" data-remove="${r}" class="text-button" ${busy?'disabled':''}>برداشتن</button>`:''}</div></div>`;
  }).join('');
  prev.querySelectorAll('[data-pick]').forEach(n=>n.onclick=()=>{expectedRole=n.dataset.pick;$('upload').click();});
  prev.querySelectorAll('[data-remove]').forEach(n=>n.onclick=()=>{staged.delete(n.dataset.remove);slotErrors.delete(n.dataset.remove);importIssue='';showStaged();});
  const p=staged.get('portfolio'),a=staged.get('ledger');
  const known=[p?.day,a?.day,staged.get('trades')?.day].filter(Boolean);
  if(!manualDate&&known.length&&new Set(known).size===1){manualDate=known[0];chosenMonth=String(+manualDate.slice(5,7));chosenDay=String(+manualDate.slice(8));$('manualMonth').value=chosenMonth;$('manualDay').value=chosenDay;}
  const mismatch=new Set(known).size>1||Boolean(manualDate&&known.some(d=>d!==manualDate));
  const main=state.mainOpening||state.opening;const beforeBase=Boolean(main?.template&&manualDate&&(main.openingDay?manualDate<main.date:manualDate<=main.date));
  const parts=manualDate.split('/').map(Number),m=parts[1],d=parts[2];
  const invalidDate=Boolean(manualDate&&(!m||m>12||!d||d>(m<=6?31:m===12?29:30)));
  $('manualDate').hidden=false;
  $('submitFiles').disabled=busy||verifying>0||staged.size!==4||!manualDate||mismatch||invalidDate||beforeBase||!state.initialized;
  $('pickFiles').disabled=busy;
  $('stepStatus').textContent=number(staged.size)+' از ۴ فایل';
  $('progress').className=mismatch||invalidDate||beforeBase||importIssue?'negative small':'subtle small';
  $('progress').textContent=busy?'در حال محاسبه و ذخیره گزارش…':verifying?'فایل دریافت شد و در حال اعتبارسنجی است…':
    beforeBase?(main.openingDay?'تاریخ گزارش نباید پیش از تاریخ ابتدای دوره باشد.':'تاریخ گزارش باید پس از تاریخ مبنای ثبت‌شده باشد.'):mismatch?'تاریخ انتخابی با تاریخ درج‌شده در فایل‌های پرتفوی و حسابداری مطابقت ندارد.':invalidDate?'روز انتخاب‌شده برای این ماه معتبر نیست.':importIssue||(!manualDate?'تاریخ گزارش را انتخاب کنید.':
    !state.initialized?'برای محاسبه، یک بار مبنای مالی را در بخش زیر ثبت یا پشتیبان را بازیابی کنید. تاریخ انتخابی شما حفظ می‌شود.':staged.size===4?'چهار فایل آماده پردازش هستند. تاریخ گزارش: '+date(manualDate):'فرمت XLSX · حداکثر ۸ مگابایت برای هر فایل');
}
async function submitFiles(){
  if(busy||staged.size!==4||!manualDate||$('submitFiles').disabled)return;
  importIssue='';
  busy=true;
  const data=new FormData();
  staged.forEach(item=>data.append('files',item.file));
  if(manualDate)data.append('day',manualDate);
  showStaged();
  try{
    const out=await api('/api/import',{method:'POST',body:data});
    staged.clear();slotErrors.clear();manualDate='';chosenMonth='';chosenDay='';
    if(out.duplicate){
      await load({basis:'year',day:out.day});
      if(!out.needs_review)setPage('performance');
      toast(out.needs_review?'این گزارش قبلاً ثبت شده و در انتظار بررسی است.':'گزارش موجود باز شد. فایل تکراری ثبت نشد.');
    }else if(out.needs_review){
      await load({basis:'year',day:out.day});
      toast('فایل‌ها بایگانی شدند. گزارش برای بررسی در دسترس است.');
    }else{
      await load({basis:'year',day:out.day});
      setPage('performance');
      toast('گزارش '+date(out.day)+' ثبت شد.');
    }
  }catch(error){
    if(error.info?.role)slotErrors.set(error.info.role,error.message);
    importIssue=(error.info?.file?error.info.file+' · ':'')+error.message;toast(importIssue,true);
  }finally{busy=false;showStaged();}
}
async function restorePreview(file){
  const format=/\.(sqlite3|db)$/i.test(file.name)?'application/vnd.sqlite3':'application/gzip';
  const options={method:'POST',headers:{'Content-Type':format},body:file};
  const found=await api('/api/restore-preview',options);
  openDrawer('بررسی پشتیبان',`<p>این بسته ${number(found.count)} نسخه تازه در ${number(found.days)} تاریخ و ${number(found.files)} فایل منبع دارد. گزارش‌های موجود حفظ می‌شوند.</p>
    ${found.count?'<button id="restoreConfirm" class="primary">افزودن نسخه‌ها به آرشیو</button>':''}`);
  const confirm=$('restoreConfirm');
  if(confirm)confirm.onclick=action(async()=>{
    confirm.disabled=true;
    try{
      await api('/api/restore',options);
      $('drawer').close();await load({basis:'year'});setPage('data');toast('نسخه‌ها به آرشیو اضافه شدند. تاریخ و فایل‌های گزارش روزانه را تکمیل کنید.');
    }finally{confirm.disabled=false;}
  });
}
function archiveDetails(row){
  openDrawer('گزارش '+date(row.day),row.versions.map(v=>`<section class="review-entry"><h3>نسخه ${number(v.version)}
    ${v.active?'<span class="tag neutral">آخرین ورودی</span>':''}</h3>
    <p class="subtle small">زمان ثبت ${esc(localStamp(v.uploaded))}</p>
    <div class="archive-revision">${Object.entries(v.files).map(([role,meta])=>`<a class="button small" href="#data" data-download="/api/source/${v.id}/${role}" title="${esc(meta.name)}">${icon('download')}${fileRoles[role]}</a>`).join('')}</div>
    ${v.calculations.map((c,i)=>`<div class="archive-revision"><span>محاسبه ${number(v.calculations.length-i)} · ${esc(localStamp(c.computed))}</span>
      <button class="text-button" data-revision="${c.id}">مشاهده نتیجه</button></div>`).join('')}
    ${v.calculations.length?'':'<p class="subtle small">محاسبه معتبر برای این نسخه ثبت نشده است.</p>'}
    </section>`).join(''));
  $('drawerBody').querySelectorAll('[data-revision]').forEach(btn=>btn.onclick=action(async()=>{
    await load({revision:btn.dataset.revision,basis:'year'});
    $('drawer').close();setPage('performance');
  }));
}
function review(row){
  const fields={deposit:'سهم واریز سبد منتخب به ریال',withdrawal:'سهم برداشت سبد منتخب به ریال',
    reported_dividend:'مبلغ قابل افزودن به سود مرجع به ریال',dividend:'اثر افزایشی این سند در بررسی آخرین سود مجمع وارد می‌شود',
    ledger_reconciliation:'مبنای دفتر این تاریخ بررسی شد',history_review:'سوابق سود نقدی دوره بررسی شد'};
  const items=row.pending.filter(r=>r.key);
  const dependent=row.pending.some(r=>!r.key);
  openDrawer('بررسی گزارش '+date(row.day),`<p class="inline-note warn">پیش از انتشار، تخصیص وجوه و سود نقدی را با اسناد تطبیق دهید. اگر سود قبلاً شناسایی شده یا در مانده نقدی نشسته است، مبلغ افزایشی را صفر وارد کنید.</p>
    ${row.pending.filter(r=>!r.key).map(r=>`<p class="inline-note warn">${esc(r.label)}</p>`).join('')}
    <form id="reviewForm">
    ${items.some(r=>['deposit','withdrawal'].includes(r.kind))?'<div class="actions"><button type="button" class="button" id="zeroSelected">پیشنهاد صفر برای همه سهم‌های منتخب</button><span class="subtle small">فقط اگر جریان مربوط به کل سبد است؛ موارد منتخب را جداگانه اصلاح کنید.</span></div>':''}
    ${items.map(r=>`<fieldset class="review-entry"><legend>${r.kind==='history_review'?'سوابق سود نقدی جامانده':ledgerKinds[r.kind]}</legend><p>${esc(r.label)}</p>
      ${Number(r.amount)>0?`<p class="subtle small">مبلغ سند ${bdi(rial(r.amount))} ریال</p>`:''}
      ${Number(r.amount)>0?`<label>${fields[r.kind]}<input class="field" dir="ltr" inputmode="numeric" name="amount-${r.key}" required></label>`:
      `<input type="hidden" name="amount-${r.key}" value="0"><p class="small subtle">${fields[r.kind]||''}</p>`}
      ${r.kind==='reported_dividend'?`<label>نوع رویداد<select class="field" name="treatment-${r.key}" required><option value="new">سود جدید</option><option value="ignore">قبلاً شناسایی شده یا در مانده نقد است</option>${r.prior?.length?'<option value="replace">اصلاح رویداد قبلی</option>':''}</select></label>
      ${r.prior?.length?`<label>رویداد قبلی برای اصلاح<select class="field" name="replaces-${r.key}"><option value="">انتخاب رویداد</option>${r.prior.map(x=>`<option value="${x.event}">${date(x.day)} · ${rial(x.amount)} ریال</option>`).join('')}</select></label>`:''}`:''}
      ${r.kind==='history_review'?'<label>سوابق خارج از فایل روزانه (اختیاری؛ هر سطر: نماد | تاریخ شمسی شناسایی | سود گزارش‌شده ریال | مبلغ قابل افزودن ریال)<textarea class="field" id="historyRows" dir="auto" rows="4" placeholder="نماد | 1405/08/01 | مبلغ | مبلغ"></textarea></label><p class="small subtle">اگر سودی خارج از فایل نمانده، این کادر را خالی بگذارید و در بخش دلیل، تأیید بررسی را ثبت کنید.</p>':''}
      <label>دلیل یا شماره سند<textarea class="field" name="note-${r.key}" required minlength="5" maxlength="500"></textarea></label>
    </fieldset>`).join('')}
    ${items.length&&!dependent?'<button class="primary" type="submit">ثبت تأیید و محاسبه</button>':''}</form>`);
  $('zeroSelected')?.addEventListener('click',()=>{
    for(const item of items.filter(r=>['deposit','withdrawal'].includes(r.kind))){
      const form=$('reviewForm');form.elements.namedItem('amount-'+item.key).value='0';
      form.elements.namedItem('note-'+item.key).value='تأیید کاربر: جریان خارج از سبد منتخب';
    }
    toast('مقادیر پیشنهادی در فرم قرار گرفتند؛ پیش از ثبت، موارد منتخب را اصلاح کنید.');
  });
  $('reviewForm').onsubmit=action(async e=>{
    e.preventDefault();
    if(dependent)return;
    const fd=new FormData(e.target);
    const entries=Object.fromEntries(items.map(r=>[r.key,{amount:fd.get('amount-'+r.key),note:fd.get('note-'+r.key),treatment:fd.get('treatment-'+r.key),replaces:fd.get('replaces-'+r.key)}]));
    if(entries['initial-dividend-history']){
      entries['initial-dividend-history'].history=$('historyRows').value.split(/\r?\n/).filter(v=>v.trim()).map(line=>{
        const parts=line.split('|').map(v=>v.trim());if(parts.length!==4)throw Error('هر سطر سود نقدی باید چهار مقدار جداشده با | داشته باشد.');
        const [symbol,day,reported,recognized]=parts;return {symbol,day,reported,recognized};
      });
    }
    const out=await api('/api/approve/'+row.import_id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(entries)});
    $('drawer').close();
    await load({basis:'year',day:out.day});
    if(!out.needs_review)setPage('performance');
    toast('نتیجه بررسی ثبت شد.');
  });
}
function openDrawer(title,body){
  drawerTrigger=document.activeElement;
  $('drawerTitle').textContent=title;
  $('drawerBody').innerHTML=body;
  if(!$('drawer').open)$('drawer').showModal();
  $('drawer').scrollTop=0;
}
function method(){
  const r=state.selected, base=state.opening;
  if(!r||!base)return;
  const notices=[
    ...(evaluationBasis!=='year'?['مبنای ارزیابی ارزش ثبت‌شده پایان روز انتخابی است. جریان‌ها بعد از آن روز منظور می‌شوند. سود نقدی بر اساس تاریخ شناسایی در آرشیو است و الزاماً تاریخ مجمع نیست.']:[]),
    `شاخص پایه ${number(base.index)} از ${date(base.index_date)} است. مبنای ارزش دارایی‌ها ${date(base.date)} است.`,
    ...(state.macro_reference&&Number(state.macro_reference)!==Number(base.index_ref)?[
      `شاخص ${short('1405/09/22')} در اکسل مرجع ${number(base.index_ref)} و در فایل شاخص ${number(state.macro_reference)} است. بازتولید تاریخی از عدد اکسل استفاده می‌کند.`]:[]),
    ...(!base.template?[`واریز و برداشت منتخب در مرجع به‌ترتیب از C17 و H16 گرفته شده‌اند. مقادیر جایگزین D17 و I16 به‌ترتیب ${rial(base.alternate?.[0])} و ${rial(base.alternate?.[1])} ریال‌اند.`,
    'قاعده J57/J58، سود آخرین مجمع نوری، زپارس و توریل را کنار می‌گذارد. ستون P برای بررسی در جزئیات ردیف‌های مرجع محفوظ است.']:[r.weighted?'پیش‌فرض تخصیص تاریخی منتخب: از ۸ آذر ۱۴۰۵ به بعد، واریز و برداشت و انتقال دارایی‌های خارج از منتخب منظور می‌شوند؛ تخصیص در مرکز داده قابل اصلاح است. سود مجمع از آخرین مبلغ اعلام‌شده کارگزاری، با تاریخ مشاهده، خوانده می‌شود.':'جریان‌های نقدی از زمان مبنای ثبت‌شده محاسبه می‌شوند.']),
    'اگر سود نقدی در مانده کارگزاری آمده باشد، افزودن دوباره آن سود را بیش‌برآورد می‌کند. موارد جدید بر اساس اسناد بررسی می‌شوند.',
    ...(r.ledger_reconciliation?['تأیید اختلاف دفتر تجمعی در این تاریخ · '+r.ledger_reconciliation]:[]),
  ];
  openDrawer('روش محاسبه و کنترل‌ها',`<div class="audit">
    <p class="inline-note">سود دوره = ارزش خالص پایان − ارزش خالص ابتدا − واریز + برداشت + سود نقدی شناسایی‌شده.
    ${evaluationMethod==='dietz'?'بازده هر سبد = سود دوره ÷ (NAV مبنا + خالص جریان منابع با وزن روزهای باقیمانده). در روش مرجع قبلی، کل پرتفوی از نصف خالص واریز استفاده می‌کرد.':'فرمول مرجع اکسل: کل با نصف خالص واریز و منتخب با وزن زمانی؛ گزارش‌های قدیمی‌تر طبق روش ثبت‌شده.'}
    مانده کارگزاری در هر دو سبد لحاظ می‌شود.</p>
    <details open><summary>مبانی و مغایرت‌های مرجع</summary><ul class="details-list">${notices.map(n=>`<li>${esc(n)}</li>`).join('')}</ul></details>
    <details><summary>صورت تطبیق کل پرتفوی</summary>${bridgeTable(r.groups[0])}</details>
    <details><summary>صورت تطبیق پرتفوی منتخب</summary>${bridgeTable(r.groups[1])}</details>
    <details><summary>موجودی مبنا · ${date(base.date)}</summary><div class="summary-line"><span>مانده کارگزاری · ریال</span><strong>${bdi(rial(base.cash))}</strong></div>
     ${base.holdings.map(h=>`<div class="summary-line"><span>${esc(h.symbol)} · ${esc(h.company)}</span><strong>${bdi(rial(h.net_market_value))}</strong></div>`).join('')}</details>
    <details><summary>تخصیص جریان‌ها و بررسی سود نقدی</summary><ul class="flow-list">${r.cash_audit.map(i=>`<li><strong>${ledgerKinds[i.kind]} · ${date(i.day)}</strong>
     <p class="small">${esc(i.label)}</p><p class="small subtle">مبلغ سند ${bdi(rial(i.total))} · سهم منتخب ${bdi(rial(i.amount))} ریال · ${esc(i.note)} ${esc(i.source)}</p></li>`).join('')}</ul></details>
    <details><summary>سوابق شناسایی سود نقدی</summary><ul class="flow-list">${r.dividend_audit.map(d=>`<li><strong>${esc(d.symbol)} · ${date(d.day)}</strong>
      <p class="small">گزارش‌شده ${bdi(rial(d.reported))} ریال · شناسایی‌شده ${bdi(rial(d.amount))} ریال · ${esc(d.note)}</p></li>`).join('')}</ul></details>
    <details><summary>گردش حساب · ${number(r.ledger.length)} سند</summary><p class="small subtle">${Object.entries(r.ledger_counts).map(([k,v])=>ledgerKinds[k]+' '+number(v)).join(' · ')}</p>
      <ul class="flow-list">${r.ledger.map(i=>`<li><strong>${date(i.day)} · ${ledgerKinds[i.kind]}</strong>
        <p class="small">${esc(i.text)}</p><p class="small subtle">بدهکار ${bdi(rial(i.debit))} · بستانکار ${bdi(rial(i.credit))} · مانده ${bdi(rial(i.cash))} ریال</p></li>`).join('')}</ul></details>
    </div>`);
}

$('method').onclick=method;
$('closeDrawer').onclick=()=>$('drawer').close();
$('drawer').addEventListener('close',()=>drawerTrigger?.isConnected&&drawerTrigger.focus());
$('drawer').addEventListener('click',ev=>{
  if(ev.target!==$('drawer'))return;
  const box=$('drawer').getBoundingClientRect();
  if(ev.clientX>box.right)$('drawer').close();
});

$('dateSelect').onchange=action(async ev=>{
  if($('drawer').open)$('drawer').close();
  if(ev.target.value==='new'){setPage('data');return;}
  try{await load({day:ev.target.value,basis:evaluationBasis!=='year'&&ev.target.value<(state.evaluation?.start||evaluationBasis)?'year':evaluationBasis});if(page==='data')setPage('performance');}catch(e){ev.target.value=state.selected?.day||state.latest||'new';throw e;}
});

window.addEventListener('hashchange',()=>{if(state)render();});
load().catch(e=>{ $('app').hidden=false; $('content').textContent='خواندن آرشیو ممکن نشد. دسترسی مرورگر به ذخیره‌سازی محلی را بررسی کنید. '+e.message; });

function correctionDrawer(type){
  const report=state.selected;
  const rows=type==='div'?(report.dividend_records||report.dividend_audit).filter(r=>r.event&&!r.superseded):report.cash_audit.filter(r=>['deposit','withdrawal'].includes(r.kind));
  openDrawer(type==='div'?'اصلاح سود نقدی':'اصلاح تخصیص به پرتفوی منتخب',`<p class="inline-note">مبالغ به ریال است. تغییرات همراه توضیح در آرشیو ثبت می‌شوند.</p><form id="correctionForm" class="correction-form">${rows.map((r,i)=>`<div class="review-entry"><b>${esc(r.symbol||r.label)}</b><small>${date(r.day)} · مبلغ اصلی: ${rial(r.reported??r.limit??r.total)}</small><label>مبلغ منظورشده <input class="field" dir="ltr" name="amt${i}" value="${esc(r.amount)}" inputmode="numeric"></label><label>${type==='div'?`تاریخ تحقق (اختیاری) <input class="field" dir="ltr" name="date${i}" value="${esc(r.actualDate||'')}" placeholder="1405/09/08"></label><label>`:''}دلیل اصلاح <input class="field" name="note${i}"  placeholder="در صورت تغییر مبلغ وارد شود"></label></div>`).join('')||'<p>داده قابل اصلاح وجود ندارد.</p>'}<button class="primary" type="submit">ذخیره اصلاحات</button></form>`);
  $('correctionForm').onsubmit=action(async e=>{e.preventDefault();const fd=new FormData(e.target),entries={};
    rows.forEach((r,i)=>{const a=fd.get('amt'+i),note=fd.get('note'+i);const actualDate=type==='div'?fd.get('date'+i):undefined;if(a!==String(r.amount)||note||type==='div'&&actualDate!==(r.actualDate||''))entries[r.event||r.document]={amount:a,note,actualDate};});
    if(!Object.keys(entries).length)return;
    await api('/api/correct/'+report.import_id,{method:'POST',body:JSON.stringify(entries)});$('drawer').close();await load({day:report.day,basis:'year'});toast('اصلاحات ذخیره شد.');
  });
}
let tradeFilter={symbol:'',side:'all',from:'',to:'',bucket:'day',scope:'all'};
function renderTrades(){
 const report=state.selected, all=report.trades;
 if(!all){$('content').innerHTML='<section class="empty"><h2>گزارش معاملات موجود نیست</h2><p>برای مشاهده نبض معاملات، فایل معاملات را همراه سه فایل دیگر بارگذاری کنید.</p><a class="primary" href="#data">مرکز داده</a></section>';return;}
 const start=state.evaluation?.start||state.opening.date, end=report.day;
 const dates=[...new Set(all.map(t=>t.day))].sort();
 const q=tradeFilter;
 if(!q.from||q.from<start||q.from>end)q.from=start;if(!q.to||q.to>end||q.to<start)q.to=end;
 const symbols=[...new Set(all.map(t=>t.symbol))].sort((a,b)=>a.localeCompare(b,'fa'));
 $('content').innerHTML=`<section class="panel trade-filter"><label>از تاریخ<select class="field" id="tfFrom">${[...new Set([start,...dates.filter(d=>d>=start&&d<=end)])].map(d=>`<option value="${d}" ${d===q.from?'selected':''}>${date(d)}</option>`).join('')}</select></label><label>تا تاریخ<select class="field" id="tfTo">${[...new Set([...dates.filter(d=>d>=start&&d<=end),end])].map(d=>`<option value="${d}" ${d===q.to?'selected':''}>${date(d)}</option>`).join('')}</select></label><label>نماد<select class="field" id="tfSymbol"><option value="">همه نمادها</option>${symbols.map(k=>`<option value="${esc(k)}" ${k===q.symbol?'selected':''}>${esc(k)}</option>`).join('')}</select></label><label>نوع معامله<select class="field" id="tfSide"><option value="all">همه</option><option>خرید</option><option>فروش</option></select></label><label>سبد<select class="field" id="tfScope"><option value="all">کل پرتفوی</option><option value="selected">منتخب</option></select></label><button id="tfReset" class="button">پاک کردن فیلتر</button></section>
 <div id="tradeBody"></div>`;
 $('tfSide').value=q.side;$('tfScope').value=q.scope;
 for(const [id,key] of [['tfFrom','from'],['tfTo','to'],['tfSymbol','symbol'],['tfSide','side'],['tfScope','scope']])$(id).onchange=e=>{q[key]=e.target.value;drawTrades();};
 $('tfReset').onclick=()=>{tradeFilter={symbol:'',side:'all',from:start,to:end,bucket:'day',scope:'all'};renderTrades();};
 drawTrades();
 function drawTrades(){
 const t=all.filter(x=>((state.evaluation?.openingDay??(state.evaluation?.basis==='year'&&state.opening.openingDay))||x.day>start)&&x.day>=q.from&&x.day<=q.to&&(!q.symbol||x.symbol===q.symbol)&&(q.side==='all'||x.side===q.side)&&(q.scope==='all'||!isMajor(x.key)));
 const sum=(rows,k)=>rows.reduce((n,r)=>n+Number(r[k]),0);
 const buy=t.filter(x=>x.side==='خرید'),sell=t.filter(x=>x.side==='فروش'),b=sum(buy,'net'),s=sum(sell,'net');
 const by=new Map();for(const x of t){const k=q.bucket==='month'?x.day.slice(0,7)+'/01':q.bucket==='week'?x.day.slice(0,8)+String(Math.floor((+x.day.slice(8)-1)/7)*7+1).padStart(2,'0'):x.day;const r=by.get(k)||[0,0];r[x.side==='خرید'?0:1]+=Number(x.net);by.set(k,r);}
 const vals=[...by].sort(),max=Math.max(1,...vals.flatMap(a=>a[1]));
 const grouped=new Map();for(const x of t){const a=grouped.get(x.symbol)||[];a.push(x);grouped.set(x.symbol,a);}
 const rows=[...grouped].map(([symbol,a])=>{const b=a.filter(x=>x.side==='خرید'),s=a.filter(x=>x.side==='فروش');return {symbol,b,sumB:sum(b,'net'),s,sumS:sum(s,'net')};}).sort((a,b)=>b.sumB+b.sumS-a.sumB-a.sumS);
 $('tradeBody').innerHTML=`<div class="trade-kpis">${[['ارزش خرید',money(b),'positive'],['ارزش فروش',money(s),'negative'],['خالص خرید',money(b-s),b>=s?'positive':'negative'],['تعداد ردیف معاملات',number(t.length),'']].map(([l,v,c],i)=>`<section class="panel trade-kpi"><span>${l}</span><strong class="${c}">${v}</strong><small>${i===3?'ردیف':'میلیارد تومان'}</small></section>`).join('')}</div>
 <section class="panel trade-chart"><div class="panel-heading"><div><h2>جریان خرید و فروش</h2><p>مبلغ خالص معاملات · میلیارد تومان</p></div><select id="tradeBucket" class="field"><option value="day">روزانه</option><option value="week">بازه ۷ روزه ماه</option><option value="month">ماهانه</option></select></div><div class="trade-legend"><span>● خرید</span><span>● فروش</span></div><div class="trade-bars">${vals.map(([d,[b,s]])=>`<button class="trade-bar" data-trade-day="${d}" title="${date(d)}: خرید ${money(b)}، فروش ${money(s)}"><span class="trade-bar-pair"><i style="height:${b/max*100}%"></i><i style="height:${s/max*100}%"></i></span><small>${short(d)}</small></button>`).join('')||'<p>معامله‌ای در بازه انتخابی ثبت نشده است.</p>'}</div></section>
 <section class="panel"><div class="panel-heading"><h2>تحلیل به تفکیک نماد</h2><p>مبالغ خالص: میلیارد تومان · میانگین قیمت: ریال</p></div><div class="tablewrap"><table><thead><tr><th>نماد</th><th>حجم خرید</th><th>ارزش خرید</th><th>میانگین خرید</th><th>حجم فروش</th><th>ارزش فروش</th><th>میانگین فروش</th></tr></thead><tbody>${rows.map(r=>`<tr><td><button class="text-button" data-symbol="${esc(r.symbol)}">${esc(r.symbol)}</button></td><td>${number(sum(r.b,'quantity'))}</td><td class="positive">${money(r.sumB)}</td><td>${sum(r.b,'quantity')?number(sum(r.b,'gross')/sum(r.b,'quantity')):'—'}</td><td>${number(sum(r.s,'quantity'))}</td><td class="negative">${money(r.sumS)}</td><td>${sum(r.s,'quantity')?number(sum(r.s,'gross')/sum(r.s,'quantity')):'—'}</td></tr>`).join('')}</tbody></table></div></section>
 <section class="panel"><div class="panel-heading"><h2>تاریخچه معاملات</h2><p>${number(t.length)} ردیف · کارمزد و مبلغ خالص به ریال</p></div><div class="trade-timeline">${[...new Set(t.map(x=>x.day))].sort().reverse().map(d=>`<div class="trade-date"><h3>${date(d)}</h3>${t.filter(x=>x.day===d).map(x=>`<article class="trade-line"><span class="trade-side ${x.side==='خرید'?'positive':'negative'}">${x.side==='خرید'?'↙':'↗'} ${x.side}</span><b>${esc(x.symbol)}</b><span>${number(x.quantity)} سهم / واحد</span><span>قیمت ${number(x.price)}</span><span>کارمزد ${rial(x.fee)}</span><strong>${rial(x.net)}</strong></article>`).join('')}</div>`).join('')}</div></section>`;
 $('tradeBucket').value=q.bucket;$('tradeBucket').onchange=e=>{q.bucket=e.target.value;drawTrades();};
 document.querySelectorAll('[data-symbol]').forEach(n=>n.onclick=()=>{$('tfSymbol').value=q.symbol=n.dataset.symbol;drawTrades();});
 document.querySelectorAll('[data-trade-day]').forEach(n=>n.onclick=()=>{if(q.bucket==='day'){q.from=q.to=n.dataset.tradeDay;$('tfFrom').value=q.from;$('tfTo').value=q.to;drawTrades();}});
 }
}

function openBasisUpload(wanted,reportDay){
  if(!reportDay)return toast('ابتدا یک گزارش روزانه معتبر ثبت کنید.',true);
  openDrawer('ثبت مبنای مستقل ارزیابی',`<p class="inline-note">این فایل، مبنای اصلی سال و گزارش‌های قبلی را تغییر نمی‌دهد. تاریخ و مانده نقد از اکسل کنترل می‌شود.</p><form id="extraBasisForm"><label>تاریخ موردنظر (اختیاری)<input class="field" dir="ltr" name="basisDate" value="${esc(/^1405\/\d{2}\/\d{2}$/.test(wanted)?wanted:'')}" placeholder="1405/09/08"></label><label>فایل پرتفوی ابتدای دوره<input class="field" name="file" type="file" accept=".xlsx" required></label><button class="primary" type="submit">ثبت و محاسبه</button><p id="extraBasisStatus" role="status"></p></form>`);
  $('extraBasisForm').onsubmit=async ev=>{ev.preventDefault();const form=ev.target,fd=new FormData(form),body=new FormData();body.append('files',fd.get('file'));body.append('reportDay',reportDay);body.append('basisDate',fd.get('basisDate'));const btn=form.querySelector('button');btn.disabled=true;try{const r=await api('/api/evaluation-basis',{method:'POST',body});$('drawer').close();await load({day:reportDay,basis:r.id,method:'dietz'});setPage('performance');toast('مبنای ارزیابی ثبت شد.');}catch(e){$('extraBasisStatus').textContent=e.message;}finally{btn.disabled=false;}};
}
