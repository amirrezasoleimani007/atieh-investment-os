(()=>{'use strict';
const groupList=[
{id:'finance',title:'مرکز تحلیل عملکرد مالی',desc:'تحلیل وضعیت و روند عملکرد مالی، ارزیابی جایگاه شرکت‌ها و شناسایی زمینه‌های بهبود.',tone:'blue',art:'radar',tools:[
['analysis','دیده‌بان مالی','تشخیص وضعیت مالی و تحلیل مسیر حرکت شرکت‌ها.','radar'],
['performance','رتبه‌نمای عملکرد','ارزیابی و رتبه‌بندی عملکرد نسبی شرکت‌های گروه.','rank'],
['data','داده‌نما','مشاهده، بررسی و استخراج اطلاعات و شاخص‌های مالی.','data'],
['reporting','گزارشگری مالی','دسترسی به گزارش‌های کارشناسی و گزارشگری هوشمند.','document']]},
{id:'capital',title:'راهبری سرمایه و ارزش‌آفرینی',desc:'سنجش اثربخشی سرمایه، ارزیابی بازده اقتصادی و شناسایی ظرفیت‌های ارزش‌آفرینی.',tone:'gold',art:'capital',tools:[
['value','موتور ارزش‌آفرینی','سنجش ارزش اقتصادی ایجادشده و عوامل مؤثر بر آن.','capital'],
['investment','بهره‌وری سرمایه و عملیات','ارزیابی کارایی منابع، دارایی‌ها و فعالیت‌های عملیاتی.','efficiency'],
['pulse','مقایسه بازده سرمایه','تحلیل تطبیقی بازده سرمایه شرکت‌های گروه.','return']]},
{id:'benchmark',title:'مقایسه مالی با رقبا',desc:'سنجش جایگاه مالی در صنعت و شناسایی شکاف‌های عملکردی.',tone:'steel',art:'benchmark',tools:[]},
{id:'risk',title:'ارزیابی ریسک مالی',desc:'سنجش آسیب‌پذیری، توان ایفای تعهدات و پایداری مالی شرکت‌ها.',tone:'copper',art:'risk',tools:[]},
{id:'profit',title:'مدیریت چرخه سود',desc:'تحلیل عوامل شکل‌گیری سود و راهبری تخصیص و توزیع آن.',tone:'green',art:'profit',tools:[
['profit-structure','تحلیل ساختار سود','شناسایی سهم عوامل مؤثر بر تغییرات سود شرکت.','waterfall'],
['profit-policy','راهبری توزیع سود','ارزیابی ظرفیت نگهداشت و توزیع سود.','distribution',true]]}
];
const routes={analysis:'دیده‌بان مالی',performance:'رتبه‌نمای عملکرد',benchmark:'مقایسه با رقبا',value:'موتور ارزش‌آفرینی',investment:'بهره‌وری سرمایه و عملیات',pulse:'مقایسه بازده سرمایه',data:'داده‌های مالی',report:'گزارش هوشمند عملکرد','report-library':'گزارش‌های کارشناسی شرکت‌ها',outputs:'گزارش‌ها و خروجی‌ها',upload:'بارگذاری اطلاعات',reports:'مدیریت گزارش‌های کارشناسی',quality:'کنترل کیفیت داده‌ها',settings:'تنظیمات مدل',overview:'نمای مدیریتی'};
const reportRoutes=['report','report-library','outputs'];
const tools=groupList.flatMap(g=>g.tools);
const support=['upload','reports','quality','settings'];
const virtual=k=>['home','finance','capital','profit','risk','profit-structure'].includes(k);
const groupFor=k=>groupList.find(g=>g.id===k||g.tools.some(t=>t[0]===k))||(reportRoutes.includes(k)?groupList[0]:null);
const titleFor=k=>k==='home'?'صفحه اصلی':reportRoutes.includes(k)?'گزارشگری مالی':groupList.find(g=>g.id===k)?.title||tools.find(t=>t[0]===k)?.[1]||routes[k]||'';
const descrFor=k=>groupList.find(g=>g.id===k)?.desc||tools.find(t=>t[0]===k)?.[2]||(reportRoutes.includes(k)?'گزارشگری و مستندسازی تحلیل‌های مالی شرکت‌ها.':'');
const icon=(name,size=19)=>{const paths={home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',database:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 4 16 4 16 0V5M4 12v7c0 4 16 4 16 0v-7"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/><circle cx="12" cy="12" r="8"/>',back:'<path d="m10 5 7 7-7 7M17 12H3"/>',chevron:'<path d="m15 6-6 6 6 6"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',file:'<path d="M5 3h10l4 4v14H5zM14 3v6h5M8 13h8m-8 4h6"/>',upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',check:'<path d="m5 12 4 4 10-10"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'};return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+(paths[name]||paths.grid)+'</svg>'};
let unique=0;
function art(kind){
const id='a61'+(++unique), href=x=>'url(#'+id+x+')';
const defs='<defs><linearGradient id="'+id+'metal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".93"/><stop offset=".23" stop-color="currentColor" stop-opacity=".84"/><stop offset=".52" stop-color="currentColor" stop-opacity=".32"/><stop offset="1" stop-color="#04101f" stop-opacity=".88"/></linearGradient><linearGradient id="'+id+'face" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".68"/><stop offset="1" stop-color="currentColor" stop-opacity=".04"/></linearGradient><linearGradient id="'+id+'beam"><stop stop-color="currentColor" stop-opacity=".03"/><stop offset="1" stop-color="currentColor" stop-opacity=".64"/></linearGradient><radialGradient id="'+id+'glow"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient><filter id="'+id+'soft"><feGaussianBlur stdDeviation="3"/></filter><filter id="'+id+'shadow" x="-35%" y="-35%" width="170%" height="180%"><feDropShadow dx="0" dy="10" stdDeviation="8" flood-color="#020a14" flood-opacity=".6"/></filter></defs>';
const circle=(x,y,r,extra='')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" '+extra+'/>';
const path=(d,extra='')=>'<path d="'+d+'" '+extra+'/>';
let pic='<ellipse cx="180" cy="115" rx="155" ry="103" fill="'+href('glow')+'"/><g fill="none" stroke="currentColor" stroke-opacity=".09">'+[27,54,81,108,135,162,189,216,243,270,297,324].map(x=>path('M'+x+' 0V220')).join('')+[30,60,90,120,150,180,210].map(y=>path('M0 '+y+'H360')).join('')+'</g>';
if(kind==='radar'){
 pic+='<g transform="translate(180 108)" fill="none" stroke="currentColor"><circle r="89" stroke-opacity=".13" stroke-width="9"/><circle r="86" stroke-opacity=".64"/><circle r="70" stroke-opacity=".42" stroke-dasharray="2 7"/><circle r="51" stroke-opacity=".35"/><circle r="30" stroke-opacity=".33"/><path d="M-89 0H89M0 -89V89M-63 -63L63 63M-63 63L63 -63" stroke-opacity=".22"/>'+Array.from({length:48},(_,i)=>'<path d="M0 -87V-'+(i%4===0?78:83)+'" transform="rotate('+i*7.5+')" stroke-opacity="'+(i%4===0?.8:.26)+'"/>').join('')+'<g class="a61-rotate">'+path('M0 0V-86A86 86 0 0 1 86 0Z','fill="'+href('beam')+'" stroke="none"')+path('M0 0V-86','stroke-width="1.8" stroke-opacity=".9"')+'</g><circle r="4" fill="currentColor" stroke="#fff"/><path d="M-60 39L-31 13L-14 28L21 -17L48 -39" stroke-width="1.5" stroke-dasharray="3 4" stroke-opacity=".8"/>'+[[-60,39],[-31,13],[-14,28],[21,-17],[48,-39]].map(([x,y],i)=>'<g class="a61-signal" style="--delay:'+i*.25+'s">'+circle(x,y,8,'fill="currentColor" opacity=".14" stroke-opacity=".5"')+circle(x,y,3,'fill="currentColor" stroke="#d7efff"')+'</g>').join('')+'</g><path d="M35 62H77L105 89M255 152L283 176H332" fill="none" stroke="currentColor" stroke-opacity=".4"/><g fill="currentColor" opacity=".6"><rect x="31" y="54" width="22" height="3" rx="1.5"/><rect x="31" y="62" width="34" height="2" rx="1"/><rect x="290" y="182" width="34" height="2" rx="1"/></g>';
 }else if(['capital','efficiency','return'].includes(kind)){
 const cubes=kind==='capital'?[[87,123,38,38],[180,99,48,74],[271,130,35,30]]:kind==='efficiency'?[[96,124,36,49],[180,125,36,75],[264,124,36,98]]:[[93,130,32,37],[180,130,32,72],[267,130,32,98]];
 pic+='<g fill="none" stroke="currentColor" opacity=".27"><ellipse cx="180" cy="174" rx="149" ry="28"/><ellipse cx="180" cy="174" rx="117" ry="20"/><path d="M39 174L180 92L321 174L180 214Z"/></g><g filter="'+href('shadow')+'">';
 cubes.forEach(([x,y,w,h],i)=>{const a=x-w,b=x+w,top=y-h;pic+='<g class="a61-float" style="--delay:'+i*.45+'s">'+path('M'+a+' '+top+'L'+x+' '+(top-19)+'L'+b+' '+top+'L'+x+' '+(top+19)+'Z','fill="'+href('metal')+'" stroke="currentColor" stroke-opacity=".85"')+path('M'+a+' '+top+'L'+x+' '+(top+19)+'V'+(y+19)+'L'+a+' '+y+'Z','fill="'+href('face')+'" stroke="currentColor" stroke-opacity=".5"')+path('M'+x+' '+(top+19)+'L'+b+' '+top+'V'+y+'L'+x+' '+(y+19)+'Z','fill="currentColor" fill-opacity=".29" stroke="currentColor" stroke-opacity=".66"')+path('M'+a+' '+top+'L'+x+' '+(top+19)+'L'+b+' '+top,'stroke="#fff" stroke-opacity=".56" fill="none"')+'</g>'});pic+='</g><path class="a61-dash" d="M37 145L87 164L180 191L271 164L324 143" stroke="currentColor" stroke-width="2.4" stroke-dasharray="4 10" fill="none"/>';
 if(kind==='capital')pic+='<g transform="translate(180 32)" class="a61-signal">'+circle(0,0,24,'fill="none" stroke="currentColor" stroke-opacity=".25"')+circle(0,0,17,'fill="'+href('metal')+'" stroke="currentColor"')+path('M-7 0H7M0 -7V7','stroke="#fff" stroke-width="1.6"')+'</g>';
 }else if(['rank','benchmark'].includes(kind)){
 const heights=kind==='rank'?[58,96,132,79,49]:[65,113,84,143,105];
 pic+='<g stroke="currentColor" stroke-opacity=".21" fill="none">'+[44,78,112,146,180].map(y=>path('M30 '+y+'H324')).join('')+path('M30 26V180H324','stroke-opacity=".6"')+'</g><g filter="'+href('shadow')+'">';
 heights.forEach((h,i)=>{const x=53+i*53,y=180-h;pic+='<g class="a61-column" style="--delay:'+i*.13+'s" opacity="'+(i===2?1:.76)+'"><rect x="'+x+'" y="'+y+'" width="25" height="'+h+'" rx="2" fill="'+href('face')+'" stroke="currentColor" stroke-opacity=".75"/>'+path('M'+x+' '+y+'l10 -7h25l-10 7z','fill="'+href('metal')+'" stroke="currentColor" stroke-opacity=".5"')+path('M'+(x+25)+' '+y+'l10 -7v'+h+'l-10 7z','fill="currentColor" opacity=".2"')+'</g>'});pic+='</g><path d="M35 100H323" stroke="currentColor" stroke-opacity=".65" stroke-dasharray="4 6"/><path class="a61-trace" d="M68 113L121 67L174 96L227 37L280 75" stroke="#e9f8ff" stroke-width="1.8" fill="none" stroke-dasharray="300" stroke-linecap="round"/>'+circle(227,37,5,'fill="#fff" class="a61-signal"')+path('M284 60H325','stroke="currentColor" stroke-opacity=".6"');
 }else if(kind==='risk'){
 pic+='<g transform="translate(180 106)" fill="none" stroke="currentColor"><circle r="83" stroke-opacity=".18"/><circle r="68" stroke-opacity=".2" stroke-dasharray="3 6"/><circle r="94" stroke-opacity=".23" stroke-dasharray="1 9"/><g class="a61-rotate">'+circle(0,-83,3,'fill="currentColor"')+path('M0 -83A83 83 0 0 1 72 -41','stroke-width="2" stroke-opacity=".85"')+'</g></g><g class="a61-float" filter="'+href('shadow')+'">'+path('M180 32L238 55V112Q227 158 180 190Q133 158 122 112V55Z','fill="'+href('face')+'" stroke="currentColor" stroke-width="2"')+path('M180 44L226 62V111Q217 148 180 176Q143 148 134 111V62Z','fill="'+href('metal')+'" fill-opacity=".38" stroke="currentColor" stroke-opacity=".65"')+path('M163 106L176 119L199 90','stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="4" fill="none"')+'</g>'+path('M27 109H99L122 86M238 119L265 141H332','stroke="currentColor" opacity=".5" fill="none"')+circle(27,109,3,'fill="currentColor"')+circle(332,141,3,'fill="currentColor"');
 }else if(['profit','waterfall','distribution'].includes(kind)){
 if(kind!=='distribution'){let bars=[[39,148,32,38],[88,108,32,40],[137,76,32,32],[186,76,34,72]];pic+='<g fill="none" stroke="currentColor" stroke-opacity=".22"><path d="M22 186H335M22 145H335M22 105H335M22 65H335"/></g>';bars.forEach(([x,y,w,h],i)=>{pic+='<g class="a61-column" style="--delay:'+i*.13+'s"><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="3" fill="'+href('face')+'" stroke="currentColor" stroke-opacity=".8"/><path d="M'+x+' '+y+'h'+w+'" stroke="currentColor" stroke-width="2.4"/></g>';if(i<2)pic+=path('M'+(x+w)+' '+y+'H'+(x+49),'stroke="currentColor" stroke-opacity=".5" stroke-dasharray="3 4"');});pic+=path('M220 112H248Q264 112 264 96V57H325M248 112Q264 112 264 128V169H325','stroke="currentColor" stroke-opacity=".43" fill="none" stroke-width="10" stroke-linecap="round"')+path('M220 112H248Q264 112 264 96V57H325M248 112Q264 112 264 128V169H325','class="a61-dash" stroke="#e8fff4" stroke-width="2" stroke-dasharray="4 9" fill="none"')+circle(325,57,9,'fill="'+href('metal')+'" stroke="currentColor"')+circle(325,169,9,'fill="'+href('metal')+'" stroke="currentColor"');}
 else {pic+='<g stroke="currentColor" fill="none"><path d="M77 110H154Q180 110 194 82L216 48H300M154 110Q180 110 194 138L216 172H300" stroke-width="24" opacity=".15" stroke-linecap="round"/><path class="a61-dash" d="M77 110H154Q180 110 194 82L216 48H300M154 110Q180 110 194 138L216 172H300" stroke-width="2.6" stroke-dasharray="4 10"/><circle cx="77" cy="110" r="32" fill="'+href('metal')+'" stroke-opacity=".8"/><circle cx="300" cy="48" r="23" fill="'+href('face')+'"/><circle cx="300" cy="172" r="23" fill="'+href('face')+'"/></g>';}
 }else if(kind==='document'){
 pic+='<g filter="'+href('shadow')+'" class="a61-float"><rect x="106" y="24" width="157" height="172" rx="13" fill="'+href('face')+'" stroke="currentColor" stroke-opacity=".33" transform="rotate(8 184 110)"/><path d="M92 25H205L244 64V194H92Z" fill="'+href('metal')+'" fill-opacity=".51" stroke="currentColor" stroke-width="1.5"/><path d="M205 25V64H244" fill="none" stroke="currentColor" stroke-opacity=".8"/><rect x="110" y="46" width="73" height="7" rx="3" fill="currentColor" opacity=".8"/><rect x="110" y="67" width="111" height="3" rx="1.5" fill="currentColor" opacity=".5"/><g fill="none" stroke="currentColor" stroke-opacity=".45"><path d="M112 149V83H222M112 105H222M112 128H222"/></g><g fill="'+href('face')+'" stroke="currentColor" stroke-opacity=".8"><rect class="a61-column" x="125" y="125" width="18" height="24" rx="2"/><rect class="a61-column" x="159" y="109" width="18" height="40" rx="2" style="--delay:.15s"/><rect class="a61-column" x="193" y="91" width="18" height="58" rx="2" style="--delay:.3s"/></g><path class="a61-trace" d="M133 121L168 103L202 85" fill="none" stroke="#fff" stroke-dasharray="300" stroke-width="1.7"/><path d="M110 164H220M110 176H186" stroke="currentColor" stroke-opacity=".65" stroke-width="2" stroke-linecap="round"/></g><g transform="translate(253 158)" class="a61-signal"><circle r="26" fill="#163551" stroke="currentColor" stroke-width="1.4"/><path d="M-11 0L-3 8L12 -9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>';
 }else{
 pic+='<g filter="'+href('shadow')+'" class="a61-float" transform="rotate(-8 180 110)">'+[3,2,1,0].map((i)=>'<rect x="'+(91+i*11)+'" y="'+(26+i*10)+'" width="149" height="142" rx="11" fill="'+href('metal')+'" fill-opacity="'+(i===0?.52:.2)+'" stroke="currentColor" stroke-opacity=".55"/>').join('')+'<rect x="105" y="42" width="120" height="25" rx="4" fill="currentColor" opacity=".16"/><g stroke="currentColor" stroke-opacity=".63" stroke-width="1">'+[78,94,110,126,142].map(y=>path('M105 '+y+'H225')).join('')+(kind==='data'?path('M142 78V154M184 78V154'):'')+'</g></g><g transform="translate(254 130)"><circle r="30" fill="#172f48" stroke="currentColor" stroke-width="2" fill-opacity=".78"/><circle r="21" stroke="currentColor" fill="'+href('glow')+'"/><path d="M21 21l27 27" stroke="currentColor" stroke-width="7" stroke-linecap="round"/></g>';
 }
 return '<svg class="a61-art-svg" aria-hidden="true" viewBox="0 0 360 220" preserveAspectRatio="xMidYMid meet">'+defs+pic+'</svg>';
}
let app,workspace,header,nav,brand,actions,host,drawer,current='home',lastPage='',pending=null,routeTimer=null,previousSupport='home',toolHost=null,markupCache=new Map();
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const actualButton=k=>[...app.querySelectorAll('.manager-sidebar nav button')].find(b=>b.getAttribute('aria-label')===(k==='launcher'?'درگاه ابزارها':routes[k]));
const content=()=>app.querySelector('.manager-content');
const visibleKey=k=>reportRoutes.includes(k)?'reporting':k;
function parent(k){if(support.includes(k))return previousSupport===k?'home':previousSupport; if(reportRoutes.includes(k))return 'finance';const g=groupFor(k);return g&&g.id!==k?g.id:'home'}
function card(g,t=null){const key=t?.[0]||g.id,title=t?.[1]||g.title,desc=t?.[2]||g.desc,kind=t?.[3]||g.art,disabled=!!t?.[4],planned=!!(g.planned||t?.[4]);return '<button type="button" class="a61-card tone-'+g.tone+(t?' a61-child':'')+(planned?' a61-planned':'')+'" data-key="'+key+'"'+(disabled?' disabled aria-disabled="true"':' data-go="'+key+'"')+'><div class="a61-card-art">'+art(kind)+'</div><div class="a61-card-copy"><div class="a61-card-top">'+(planned?'<span class="a61-status">'+icon('lock',13)+' در دست توسعه</span>':'')+'</div><h2>'+title+'</h2><p>'+desc+'</p><div class="a61-card-bottom"><span>'+ (disabled?'در نسخه‌های آتی فعال خواهد شد':t?'ورود به ابزار تخصصی':g.tools.length?g.tools.length.toLocaleString('fa-IR')+' ابزار تخصصی':'ورود مستقیم')+'</span>'+(disabled?'': '<span class="a61-card-enter">'+icon('chevron',20)+'</span>')+'</div></div></button>'}
function brandMarkup(){return '<button class="a61-brand" data-go="home" aria-label="صفحه اصلی"><span class="a61-mark"><svg viewBox="0 0 40 40" width="35" height="35" aria-hidden="true"><path d="M20 3 35 12v15L20 36 5 27V12Z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="m8 25 12-17 12 17M13 25h14M16 20h8" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" fill="none"/></svg></span><span><b>آتیه فولاد</b><small>تحلیل مالی و راهبری سرمایه</small></span></button>'}
function renderNav(){const g=groupFor(current);if(!brand.firstChild)brand.innerHTML=brandMarkup();nav.innerHTML=current==='home'?'':'<button data-go="home" aria-label="صفحه اصلی">'+icon('home',17)+'</button><span class="a61-slash">/</span>'+(g&&g.id!==current&&g.id!=='benchmark'?'<button data-go="'+g.id+'">'+g.title+'</button><span class="a61-slash">/</span>':'')+'<span aria-current="page">'+titleFor(current)+'</span>'; if(!actions.firstChild)actions.innerHTML='<button data-go="settings" title="تنظیمات سامانه" aria-label="تنظیمات سامانه" class="a61-square">'+icon('settings')+'</button><button data-drawer class="a61-information">'+icon('database')+'<span>مدیریت اطلاعات</span></button>'}
function groupBanner(g){return '<div class="a61-group-banner tone-'+g.tone+'" data-key="'+g.id+'"><div class="a61-banner-copy"><button type="button" class="a61-return" data-go="home">'+icon('back',17)+' بازگشت به صفحه اصلی</button><h1>'+g.title+'</h1><p>'+g.desc+'</p></div><div class="a61-banner-art">'+art(g.art)+'</div></div>'}
function cached(key,make){if(!markupCache.has(key))markupCache.set(key,make());return markupCache.get(key)}
function render(){
if(!app)return;const virt=virtual(current),g=groupFor(current),c=content();app.classList.toggle('a61-virtual',virt);host.hidden=!virt;toolHost.hidden=virt;
if(c)c.hidden=virt||c.dataset.page!==current;
renderNav();
if(virt){
toolHost.replaceChildren();
if(host.dataset.view===current&&host.firstChild)return;
host.dataset.view=current;
if(current==='profit-structure'){host.innerHTML='<p role="status">در حال آماده‌سازی تحلیل ساختار سود…</p>';import('./profit-ui.mjs?v=66').then(m=>{if(current==='profit-structure')m.mount(host)}).catch(()=>{if(current==='profit-structure')host.innerHTML='<p>بارگذاری ابزار انجام نشد.</p><button data-go="profit">بازگشت</button>'});return}
if(current==='risk'){host.innerHTML='<p role="status">در حال آماده‌سازی ارزیابی ریسک مالی…</p>';import('./risk-ui.mjs?v=64').then(m=>{if(current==='risk')m.mount(host)}).catch(()=>{if(current==='risk')host.innerHTML='<p>بارگذاری ماژول انجام نشد.</p><button data-go="home">بازگشت به صفحه اصلی</button>'});return}
host.innerHTML=cached(current,()=>current==='home'?'<section class="a61-home-head"><div class="a61-heading"><h1>سامانه تحلیل مالی و راهبری سرمایه آتیه</h1><p>حوزه تخصصی موردنظر را انتخاب کنید.</p></div><span class="a61-version">نسخه ۶۶</span></section><div class="a61-grid a61-home-grid">'+groupList.map(g=>card(g)).join('')+'</div>':groupBanner(g)+'<div class="a61-grid a61-sub-grid a61-count-'+g.tools.length+'">'+g.tools.map(t=>card(g,t)).join('')+'</div>');
}else{
host.replaceChildren();delete host.dataset.view;
if(toolHost.dataset.view!==current||!toolHost.firstChild){
toolHost.dataset.view=current;
const tool=tools.find(t=>t[0]===visibleKey(current));const tone=g?.tone||'steel',kind=tool?.[3]||g?.art||(support.includes(current)?'data':'document');
const wrap=document.createElement('section');wrap.className='a61-tool-header tone-'+tone;wrap.dataset.key=visibleKey(current);
wrap.innerHTML='<div class="a61-tool-copy"><div><button class="a61-return" data-back>'+icon('back',17)+' بازگشت</button></div><h1>'+titleFor(current)+'</h1>'+(descrFor(current)?'<p>'+descrFor(current)+'</p>':'')+'</div><div class="a61-tool-art">'+art(kind)+'</div>';
if(reportRoutes.includes(current)){let tabs=document.createElement('nav');tabs.className='a61-report-tabs';tabs.setAttribute('aria-label','ابزارهای گزارشگری');tabs.innerHTML=reportRoutes.map(k=>'<button type="button" data-go="'+k+'" '+(current===k?'aria-current="page"':'')+'>'+routes[k]+'</button>').join('');wrap.append(tabs)}
toolHost.replaceChildren(wrap);
}
const loading=toolHost.querySelector('.a62-loading');
if(c?.dataset.page===current){loading?.remove();toolHost.removeAttribute('aria-busy')}else if(!loading){const status=document.createElement('div');status.className='a62-loading';status.setAttribute('role','status');status.textContent='در حال آماده‌سازی ابزار…';toolHost.append(status);toolHost.setAttribute('aria-busy','true')}
}
}
const engineTarget=()=>virtual(current)?'launcher':current;
function requestEngine(target){
const before=pending;
clearTimeout(routeTimer);
if(content()?.dataset.page===target&&!before){pending=null;return true}
const button=actualButton(target);if(!button)return false;
pending=target;button.click();
routeTimer=setTimeout(()=>{
if(pending!==target)return;
pending=null;
const page=content()?.dataset.page;
if(page===target){render();return}
if(virtual(current)){render();return}
const status=toolHost.querySelector('.a62-loading');
if(status){status.textContent='آماده‌سازی ابزار کامل نشد. دوباره تلاش کنید یا به منوی اصلی بازگردید.';const retry=document.createElement('button');retry.type='button';retry.className='a61-return a62-retry';retry.textContent='تلاش مجدد';retry.setAttribute('data-retry','');status.append(retry)}
toolHost.removeAttribute('aria-busy');
},2500);
return true
}
function go(key,push=true){
if(key==='reporting')key='report';
if(!key||key==='profit-policy'||(!virtual(key)&&!routes[key]))return;
if(key===current){if(content()?.dataset.page!==engineTarget())requestEngine(engineTarget());return}
const old=current;if(support.includes(key)&&!support.includes(old))previousSupport=old;
current=key;render();
if(!requestEngine(engineTarget())){current=old;render();return}
if(push)try{history.pushState({atieh61:key},'')}catch{}
window.scrollTo(0,0);
}
function setupDrawer(){drawer=document.createElement('dialog');drawer.className='a61-drawer';drawer.innerHTML='<header><div><h2>مدیریت اطلاعات</h2><p>ورود، کنترل و نگهداری اطلاعات سامانه</p></div><button type="button" data-close aria-label="بستن">'+icon('close')+'</button></header><div class="a61-drawer-list">'+[
['upload','بارگذاری و نگهداری اطلاعات','ورود فایل‌های مالی؛ ذخیره کامل و بازیابی پرونده','upload'],
['reports','مدیریت گزارش‌های کارشناسی','بارگذاری و ساماندهی گزارش‌های کارشناسی شرکت‌ها','file'],
['quality','کنترل کیفیت اطلاعات','بررسی کامل بودن، اعتبار و کیفیت اطلاعات مالی','check'],
['settings','تنظیمات سامانه','مدیریت تنظیمات و مفروضات مدل','settings']].map(([k,t,d,i])=>'<button type="button" data-go="'+k+'"><span class="a61-drawer-icon">'+icon(i,23)+'</span><span><b>'+t+'</b><small>'+d+'</small></span>'+icon('chevron',18)+'</button>').join('')+'</div>';document.body.append(drawer);drawer.addEventListener('click',e=>{if(e.target===drawer)drawer.close()})}
function init(){app=document.querySelector('.manager-shell');if(!app)return false;header=app.querySelector('.manager-topbar');workspace=app.querySelector('.manager-workspace');if(!header||!workspace)return false;
app.classList.add('atieh-v61');brand=document.createElement('div');brand.className='a61-brand-wrap';header.prepend(brand);nav=document.createElement('nav');nav.className='a61-breadcrumb';nav.setAttribute('aria-label','مسیر پیمایش');brand.after(nav);actions=document.createElement('div');actions.className='a61-actions';header.append(actions);host=document.createElement('main');host.className='a61-host';workspace.insertBefore(host,content());toolHost=document.createElement('div');toolHost.className='a62-tool-host';workspace.insertBefore(toolHost,content());setupDrawer();
document.addEventListener('click',e=>{const b=e.target.closest('[data-go],[data-back],[data-drawer],[data-close],[data-retry]');if(!b)return;if(b.hasAttribute('data-retry')){toolHost.querySelector('.a62-loading')?.remove();render();requestEngine(engineTarget());return}if(b.hasAttribute('data-drawer')){drawer.showModal();return}if(b.hasAttribute('data-close')){drawer.close();return}if(b.hasAttribute('data-back')){go(parent(current),true,b);return}if(drawer.open)drawer.close();go(b.dataset.go,true,b)});
window.addEventListener('popstate',e=>{const key=e.state?.atieh61||'home';go(key,false)});
try{history.replaceState({atieh61:'home'},'')}catch{};lastPage=content()?.dataset.page||'';render();
new MutationObserver(()=>{const p=content()?.dataset.page;if(!p)return;
if(pending===p){pending=null;clearTimeout(routeTimer);lastPage=p;if(!virtual(current))render();return}
if(p===lastPage)return;lastPage=p;
if(pending)return;
if(p==='launcher'){if(!virtual(current)){current='home';render()}return}
if(p==='strategy'||p==='budget'||p==='overview'){go('home',true);return}
if(routes[p]&&p!==current){current=p;render();try{history.pushState({atieh61:p},'')}catch{}}
}).observe(app,{subtree:true,attributes:true,attributeFilter:['data-page']});return true}
const interval=setInterval(()=>{if(init())clearInterval(interval)},45);
})();
