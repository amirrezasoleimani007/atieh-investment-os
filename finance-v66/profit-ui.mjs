import {blank,row,num,product,baseCalc,calculate,sensitivity,initialize,labels,variables,solve} from './profit-core.mjs?v=66'
let state=blank(),root,bound=false,error='',storageOK=true,history=[],sourceName='Profit.xlsx',files=[],dirty=false
const key='profit66',api=()=>window.AtiehProfit66||{},unit=()=>state.currency==='USD'?'دلار':'میلیون ریال'
try{let x=JSON.parse(localStorage.getItem(key));if(x){state=x.state;files=x.files;state.step=1} }catch{}
function save(){try{localStorage.setItem(key,JSON.stringify({state,files}));storageOK=true}catch{storageOK=false}}
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f=(x,d=1)=>Number.isFinite(x)?x.toLocaleString('fa-IR',{maximumFractionDigits:d}):'—';
const pct=x=>x==null?'—':f(x*100,2)+'٪';
const money=x=>f(x,2);
const sign=x=>Number.isFinite(x)?(x>0?'+':'')+money(x):'—';
const year=x=>String(x??'').replace(/[0-9]/g,c=>'۰۱۲۳۴۵۶۷۸۹'[+c]);
const icon=n=>'<span class="p65-icon" aria-hidden="true">'+({base:'▤',target:'≋',result:'▥',plus:'＋'}[n]||'◇')+'</span>';
const input=(path,value,label,type='text',ph='')=>'<input '+(type==='number'?'inputmode="decimal"':'')+' type="text" data-p65-field="'+esc(path)+'" value="'+esc(value)+'" aria-label="'+esc(label)+'" placeholder="'+esc(ph)+'" autocomplete="off">';
const field=(path,value,label,hint='',type='number')=>'<label class="p65-field"><span>'+label+'</span>'+input(path,value,label,type)+(hint?'<small>'+hint+'</small>':'')+'</label>';
const action=(txt,act,cl='secondary',extra='')=>'<button type="button" class="p65-'+cl+'" data-p65-action="'+act+'" '+extra+'>'+txt+'</button>';
const baseFields=[['opex','هزینه‌های عمومی، اداری و فروش','مبلغ هزینه را مثبت وارد کنید.'],['otherOp','سایر درآمدها و هزینه‌های عملیاتی','درآمد مثبت، هزینه منفی'],['finance','هزینه‌های مالی','مبلغ هزینه را مثبت وارد کنید.'],['otherNonOp','سایر درآمدها و هزینه‌های غیرعملیاتی','درآمد مثبت، هزینه منفی'],['tax','هزینه مالیات','هزینه مثبت؛ برگشت مالیات منفی']];
const names=[['revenue','درآمد عملیاتی'],['cogs','بهای تمام‌شده'],['gross','سود ناخالص'],['opex','هزینه اداری و فروش'],['otherOp','سایر اقلام عملیاتی'],['op','سود عملیاتی'],['finance','هزینه مالی'],['otherNonOp','سایر اقلام غیرعملیاتی'],['pbt','سود قبل از مالیات'],['tax','مالیات'],['net','سود خالص'],['gm','حاشیه سود ناخالص'],['om','حاشیه سود عملیاتی'],['nm','حاشیه سود خالص']];
const amount=(r,k)=>['gm','om','nm'].includes(k)?pct(r?.[k]):money(r?.[k]);
function pnlTable(b,t=null){return '<div class="p65-table-wrap"><table class="p65-financial"><thead><tr><th>شرح</th><th>'+year(b?.year||state.year)+'</th>'+(t?'<th>'+year(t.year)+'</th><th>تغییر</th>':'')+'</tr></thead><tbody>'+names.map(([k,l])=>'<tr class="'+(['gross','op','pbt','net'].includes(k)?'subtotal':'')+'"><th>'+l+'</th><td>'+amount(b,k)+'</td>'+(t?'<td>'+amount(t,k)+'</td><td dir="ltr">'+(['gm','om','nm'].includes(k)?(b[k]!=null&&t[k]!=null?f((t[k]-b[k])*100,2)+' واحد درصد':'—'):sign(t[k]-b[k]))+'</td>':'')+'</tr>').join('')+'</tbody></table></div>'}
function kpis(b,t){let items=[['درآمد عملیاتی','revenue'],['سود ناخالص','gross'],['سود عملیاتی','op'],['سود خالص','net']];return '<div class="p65-kpis">'+items.map(([l,k])=>'<div class="p65-kpi"><span>'+l+'</span><strong dir="ltr">'+money(t?.[k]??b?.[k])+'</strong>'+(t?'<small class="'+(t[k]>=b[k]?'good':'bad')+'">تغییر: '+sign(t[k]-b[k])+(b[k]>0?' · '+f(100*(t[k]-b[k])/b[k],1)+'٪':'')+'</small>':'<small>میلیون ریال</small>')+'</div>').join('')+'</div>'}
function waterfall(start,values,labs,caption){let running=start,series=[{l:'سال پایه',a:0,b:start,total:true}];values.forEach((v,i)=>{series.push({l:labs[i],a:running,b:running+v,v});running+=v});series.push({l:'سال هدف',a:0,b:running,total:true});let low=Math.min(0,...series.flatMap(x=>[x.a,x.b])),high=Math.max(0,...series.flatMap(x=>[x.a,x.b])),range=high-low||1;return '<div class="p65-water-scroll"><div class="p65-water" style="--n:'+series.length+'">'+series.map(x=>{let bottom=(Math.min(x.a,x.b)-low)/range*100,height=Math.abs(x.a-x.b)/range*100;return '<div class="p65-water-col"><div class="p65-water-plot"><i class="p65-zero" style="bottom:'+(-low/range*100)+'%"></i><div class="p65-bar '+(x.total?'total':x.v>=0?'up':'down')+'" style="bottom:'+bottom+'%;height:'+Math.max(height,.8)+'%"><span>'+ (x.total?money(x.b):sign(x.v))+'</span></div></div><strong>'+x.l+'</strong></div>'}).join('')+'</div></div><p class="p65-sub">'+caption+'</p>'}
const clean=x=>String(x??'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[‌\s]+/g,' ').trim()
const norm=x=>clean(api().normalize?.(clean(x))??x).replace(/ نقش جهان قشم$/,' نقش جهان').replace('چهارمحال و بختیاری','چهارمحال بختیاری')
const model=()=>api().models?.[state.group]
const mid=x=>norm(x)
const val=(x,d=5)=>x==null?'':String(+x.toFixed(d))
const pick=(path,value,opts)=>'<select aria-label="'+esc(path)+'" data-pick="'+path+'">'+Object.entries(opts).map(([v,l])=>'<option value="'+esc(v)+'" '+(String(value)===v?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select>'
const btn=(title,act,value='',cl='secondary')=>action(title,act,cl,'data-v="'+esc(value)+'"')
const groupNames={atieh:'آتیه فولاد',metil:'فولاد متیل',manual:'ورود دستی'}
function records(raw){
 const headers=['شرکت','سال','واحد','محصول','ظرفیت تولید','مقدار فروش','قیمت فروش','درآمد عملیاتی','بهای تمام شده درآمد عملیاتی','سود ناخالص','حاشیه سود ناخالص','سود عملیاتی','حاشیه سود عملیاتی','سود خالص','حاشیه سود خالص','گروه']
 return raw.map(r=>Array.isArray(r)?r:headers.map(h=>r[Object.keys(r).find(k=>clean(k).split(' (')[0]===h)])).filter(r=>r[0]&&r[3]).map(r=>{let y=clean(r[1]).replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c));return {c:clean(r[0]),y:+y.match(/1[34]\d\d/)?.[0],budget:/بودجه|budget/i.test(y),name:clean(r[3]),usd:clean(r[2])==='دلار',currency:clean(r[2]),group:/آتیه/.test(r[15])?'atieh':/متیل/.test(r[15])?'metil':'',v:r.map(num)}}).filter(r=>r.y)
}
const selected=()=>history.filter(r=>state.group!=='manual'&&norm(r.c)===norm(state.company)&&(!r.group||r.group===state.group))
function companies(){
 let m=model(),list=m?.companies?.length?m.companies:[...new Set(history.filter(r=>r.group?r.group===state.group:membership[norm(r.c)]===state.group).map(r=>r.c))]
 return [...list].sort((a,b)=>a.localeCompare(b,'fa'))
}
let membership={}
function financial(y){
 let m=model(),o={};if(!m||m.missingColumns?.length||m.duplicateCount&&!api().confirmed?.[state.group])return o
 let names=m.companies.filter(c=>norm(c)===norm(state.company));if(names.length!==1)return o
 for(let r of m.records)if(r.company===names[0]&&+r.year===y&&r.unit==='میلیون ریال'&&Number.isFinite(r.value))o[r.code]=r.code in o?null:r.value
 return o
}
function reference(y,budget=false){
 let list=selected().filter(r=>r.y===y&&r.budget===budget&&r.name==='جمع'),t=list.length===1?list[0]:null,v=t?.v||[],d=budget||state.currency==='USD'?{}:financial(y)
 let same=t&&t.usd===(state.currency==='USD'),get=(k,i)=>d[k]??(same?v[i]:null),rev=get(111,7),gross=get(113,9),op=get(118,11),net=get(124,13)
 return {revenue:rev,gross,op,net,gm:rev&&gross!=null?gross/rev:null,om:rev&&op!=null?op/rev:null,nm:rev&&net!=null?net/rev:null,opex:d[115]==null?null:Math.abs(d[115]),finance:d[120]==null?null:Math.abs(d[120]),otherOp:d[117],otherNonOp:d[121],tax:d[123]==null?null:d[122]!=null&&d[124]!=null?d[122]-d[124]:Math.abs(d[123]),pbt:d[122]}
}
function pull(){
 if(!state.company)throw Error('شرکت را انتخاب کنید.')
 let y=num(state.year),all=selected().filter(r=>r.y===y&&!r.budget),items=all.filter(r=>r.name!=='جمع')
 if(new Set(all.map(r=>r.c)).size>1||new Set(all.map(r=>r.name)).size!==all.length)throw Error('تطبیق شرکت یا محصول مبهم است. فایل را بررسی کنید.')
 if(all.some(r=>!['دلار','میلیون ریال'].includes(r.currency))||new Set(all.map(r=>r.currency)).size>1)throw Error('واحد پول نامعتبر یا چندگانه است.')
 if(!all.length&&!Object.keys(financial(y)).length)throw Error('برای این شرکت و سال داده‌ای یافت نشد.')
 if(!confirm('اطلاعات پایه و مفروضات این پرونده با داده‌های سال منتخب جایگزین شوند؟'))return
 state={...blank(),company:state.company,year:state.year,group:state.group,currency:all[0]?.usd?'USD':'IRR'}
 let ref=reference(y),notes=[]
 if(items.length)state.rows=items.map(r=>{
 let v=r.v,d=!(v[5]>0&&v[6]>0),g=v[9]??(v[7]!=null&&v[8]!=null?v[7]-Math.abs(v[8]):null)
 if(v[9]==null||v[8]!=null&&Math.abs(v[7]-Math.abs(v[8])-v[9])>1||!d&&Math.abs(v[5]*v[6]/(r.usd?1:1e6)-v[7])>1)notes.push(r.name)
 return {...row(),name:r.name,unit:d?'مبلغ':'تن',direct:d,qty:v[5]??'',price:v[6]??'',amount:v[7]??'',margin:v[7]&&g!=null?g/v[7]*100:v[10]!=null?v[10]*100:''}
 })
 else if(ref.revenue!=null)state.rows=[{...row(),name:'کل فعالیت شرکت',unit:'مبلغ',direct:true,amount:ref.revenue,margin:ref.gm==null?'':ref.gm*100}]
 for(let [k] of baseFields)state.base[k]=ref[k]??''
 state.base.actualRevenue=ref.revenue??'';state.base.actualNet=ref.net??''
 let total=all.find(x=>x.name==='جمع')?.v
 if(total&&total[7]!=null&&total[8]!=null&&total[9]!=null&&Math.abs(total[7]-Math.abs(total[8])-total[9])>1)notes.push('مغایرت سود ناخالص ردیف جمع');if(total&&items.length){for(let [j,l] of [[7,'درآمد'],[9,'سود ناخالص']])if(total[j]!=null&&items.every(x=>x.v[j]!=null)&&Math.abs(items.reduce((a,x)=>a+x.v[j],0)-total[j])>1)notes.push('مغایرت جمع '+l)}
 state.note=(notes.length?'کنترل سود یا مبلغ فروش لازم است • '+notes.join('، ')+' • ':'')+'اقلام خالی را از صورت مالی تکمیل کنید. برای اقلام فاقد مقدار و نرخ، درآمد مستقیم منظور شده است.'
}
function identity(){
 let list=companies()
 return '<section class="p65-panel"><div class="p65-panelhead"><h2>مشخصات پرونده</h2><div class="p65-actions">'+btn('نمونه فرضی','demo')+btn('پرونده جدید','reset')+'</div></div><div class="identity66"><label>گروه مالی'+pick('group',state.group,groupNames)+'</label>'+(state.group==='manual'?field('company',state.company,'نام شرکت','','text'):'<label>شرکت'+pick('company',state.company,{'':'انتخاب شرکت',...Object.fromEntries([...list,...(state.company?[state.company]:[])].map(c=>[c,c]))})+'</label>')+field('year',state.year,'سال پایه')+'<label>واحد مبالغ'+pick('currency',state.currency,{IRR:'میلیون ریال',USD:'دلار'})+'</label>'+(state.group==='manual'?'':btn('فراخوانی سال پایه','pull','','primary'))+'</div><div class="ref66">'+(state.group==='manual'?'اطلاعات این پرونده به‌صورت دستی وارد می‌شود.':esc(sourceName)+' • '+(model()?.companies?.length?'فهرست گروه از سامانه':'فهرست اولیه از فایل محصولات')+' • '+(Object.keys(financial(num(state.year))).length?'داده مالی سال منتخب در دسترس است':'داده مالی تأییدشده برای سال منتخب در دسترس نیست')+' '+btn('سوابق شرکت','trend','company')+'<label class="upload66">انتخاب فایل محصولات<input type="file" hidden accept=".xlsx,.xls" data-file="history"></label>')+'</div>'+(state.note?'<p class="p65-empty">'+esc(state.note)+'</p>':'')+'</section>'
}
const pathGet=path=>path.split('.').reduce((a,k)=>a?.[k],state)
function assign(path,v){let a=path.split('.'),k=a.pop();a.reduce((o,i)=>o[i],state)[k]=v}
function table(type){
 let list=state[type],p=state.currency==='USD'?'دلار':'ریال'
 return '<div class="p65-table-wrap"><table class="p65-table"><thead><tr><th>محصول یا خدمت</th><th>روش فروش</th><th>واحد</th><th>مقدار</th><th>نرخ ('+p+') / مبلغ مستقیم</th><th>حاشیه ناخالص ٪</th><th>درآمد</th><th>سود ناخالص</th><th></th></tr></thead><tbody>'+list.map((r,i)=>{
 let pre=type+'.'+i+'.',inp=(k,l,t='number')=>input(pre+k,r[k],l+' '+(i+1),t,l)
 return '<tr><td>'+inp('name','نام محصول','text')+'</td><td>'+pick(pre+'direct',!!r.direct,{false:'مقداری',true:'مبلغ مستقیم'})+'</td><td>'+(r.direct?unit():inp('unit','واحد','text'))+'</td><td>'+(r.direct?'—':inp('qty','مقدار'))+'</td><td>'+(r.direct?inp('amount','درآمد'):inp('price','نرخ'))+'</td><td>'+inp('margin','حاشیه')+'</td><td data-rev="'+type+i+'"></td><td data-gp="'+type+i+'"></td><td>'+(type==='rows'&&state.group!=='manual'&&r.name?btn('روند','trend',i):'')+btn('حذف','del',type+'.'+i)+'</td></tr>'
 }).join('')+'</tbody><tfoot><tr><th colspan="6">جمع</th><th data-rev="'+type+'"></th><th data-gp="'+type+'"></th><th></th></tr></tfoot></table></div>'
}
function pair(path,base,title,pp=false,negative=false){
 let v=num(pathGet(path)),delta=v==null||base==null?null:pp?v-base:base>0&&(!negative||v>=0)?(v/base-1)*100:null
 return '<div class="pair66"><div><b>'+title+'</b><small>پایه '+money(base)+(pp?'٪':'')+'</small></div>'+input(path,pathGet(path),title+' هدف','number','هدف')+(base!=null&&(base>0||pp)?'<input type="text" inputmode="decimal" aria-label="تغییر '+title+'" data-delta="'+path+'" data-base="'+esc(base)+'" data-pp="'+(+pp)+'" data-signed="'+(+negative)+'" placeholder="'+(pp?'واحد درصد':'رشد ٪')+'" value="'+val(delta)+'">':'<small>بدون نرخ رشد</small>')+'</div>'
}
function targets(){
 let b=baseCalc(state)
 return state.rows.map((r,i)=>{let a=b.rows[i],pre='rows.'+i+'.'
 return '<article class="target66"><div class="p65-panelhead"><h3>'+esc(r.name)+' <small>'+esc(r.direct?unit():r.unit)+'</small></h3><div class="p65-actions">'+(r.direct?'':pick(pre+'cost',!!r.cost,{false:'حاشیه سود',true:'بهای واحد'}))+btn('روند عملکرد','trend',i)+'</div></div><div class="pair66 legend66"><span>شاخص و پایه</span><span>سال هدف</span><span>تغییر</span></div>'+(r.direct?pair(pre+'ta',a.rev,'درآمد'):pair(pre+'tq',a.q,'مقدار فروش')+pair(pre+'tp',a.price,'نرخ فروش'))+(r.cost&&!r.direct?pair(pre+'tc',a.price*(1-a.m),'بهای واحد'):pair(pre+'tm',a.m*100,'حاشیه ٪',true))+'<div class="subtotal66" data-sum="'+i+'"></div></article>'
 }).join('')
}
function finances(){
 let b=baseCalc(state),t=state.target
 return ['opex','finance','tax'].map((k,i)=>{let l=['اداری و فروش','مالی','مالیات'][i],m=k[0]+'mode',tax=i===2,rate=tax?'taxRate':k
 return '<div class="fin66"><div class="p65-panelhead"><b>'+l+'</b>'+pick('target.'+m,t[m],{ratio:tax?'نرخ مؤثر':'درصد از فروش',fixed:'مبلغ مستقل',...(!tax?{mixed:'ثابت + متغیر'}:{})})+'</div>'+(t[m]!=='ratio'?pair('target.'+(tax?'tax':k[0]+'fixed'),b[k],'مبلغ',false,tax):'')+(t[m]!=='fixed'?pair('target.'+rate,(tax?b.pbt:b.revenue)>0?100*b[k]/(tax?b.pbt:b.revenue):null,tax?'نرخ مالیات ٪':'نسبت متغیر ٪',true):'')+'</div>'
 }).join('')+pair('target.otherOp',b.otherOp,'سایر عملیاتی',false,true)+pair('target.otherNonOp',b.otherNonOp,'سایر غیرعملیاتی',false,true)+(state.currency==='USD'?'':field('target.fx',t.fx,'نرخ ارز سال هدف (ریال به دلار، اختیاری)'))
}
function basePage(){return identity()+'<section class="p65-panel"><div class="p65-panelhead"><div><h2>محصولات و خدمات سال پایه</h2><p>مبلغ مستقیم بر حسب واحد پرونده است. حاشیه سود را به درصد وارد کنید. برای درج از اکسل، پنج ستون نام، واحد، مقدار، نرخ و حاشیه را در نام محصول بچسبانید.</p></div>'+action('افزودن محصول یا خدمت','add-base','primary')+'</div>'+table('rows')+'</section><div class="p65-split"><section class="p65-panel"><h2>اطلاعات تکمیلی مالی</h2><p class="p65-sub">مقادیر ناموجود را خالی بگذارید؛ برای نبود واقعی یک قلم، صفر وارد کنید.</p><div class="p65-formgrid">'+baseFields.map(([k,l,h])=>field('base.'+k,state.base[k],l,h)).join('')+(state.currency==='USD'?'':field('base.fx',state.base.fx,'متوسط نرخ ارز سال پایه (اختیاری)','ریال به ازای یک دلار'))+'</div><details class="p65-optional"><summary>کنترل با صورت مالی واقعی (اختیاری)</summary>'+field('base.actualRevenue',state.base.actualRevenue,'درآمد عملیاتی گزارش‌شده')+field('base.actualNet',state.base.actualNet,'سود خالص گزارش‌شده')+'</details><div id="p65-base-check"></div></section><section class="p65-panel"><h2>صورت سود و زیان سال پایه</h2><p class="p65-sub">' +unit()+ ' · محاسبه خودکار</p><div id="p65-base-pnl"></div></section></div><div class="p65-bottom"><span>تغییر سال پایه مستلزم بازبینی مفروضات است.</span>'+action('ادامه: مفروضات سال هدف','next','primary')+'</div>'}
function targetPage(){let b;try{b=baseCalc(state)}catch{};return '<section class="p65-panel"><div class="p65-panelhead"><div><h2>مفروضات فروش و سود ناخالص</h2><p>مقدار هدف یا درصد تغییر را وارد کنید. تغییر حاشیه و نسبت‌ها بر حسب واحد درصد است.</p></div>'+action('بازنشانی مفروضات','reset-target')+'</div>'+'<div class="grid66">'+targets()+'</div>'+'</section><section class="p65-panel"><div class="p65-panelhead"><div><h2>توسعه سبد محصولات و خدمات</h2><p>اطلاعات مطلق فعالیت جدید در سال هدف؛ درآمد و سود آن از صفر اضافه می‌شود.</p></div>'+action('افزودن محصول جدید','add-new','primary')+'</div>'+(state.newRows.length?table('newRows'):'')+'</section><div class="p65-split"><section class="p65-panel"><h2>مفروضات مالی سال هدف</h2><p class="p65-sub">نسبت‌های هزینه از سال پایه قابل بازنشانی‌اند. در روش نرخ مؤثر، مالیات فقط بر سود مثبت اعمال می‌شود.</p>'+finances()+'</section><section class="p65-panel"><h2>پیش‌نمایش صورت سود و زیان</h2><p class="p65-sub">' +unit()+ ' · محاسبه زنده</p><div id="p65-target-pnl"></div></section></div><div class="p65-bottom">'+action('بازگشت به سال پایه','back')+action('مشاهده نتایج و حساسیت','next','primary')+'</div>'}
function sensitivityView(){try{let a=sensitivity(state),cmds=a.factors,all=cmds.flatMap(x=>[x.low,x.high]).filter(Number.isFinite).map(v=>Math.abs(v-a.center)),max=Math.max(1,...all);return controls(a)+'<div class="p65-sens-grid"><section><h3>حساسیت تک‌متغیره سود خالص</h3><div class="p65-sens-legend"><span>اثر کاهش مفروضه</span><span>اثر افزایش مفروضه</span></div>'+cmds.map(x=>{let vals=[x.low,x.high].map(v=>v==null?null:v-a.center);return '<div class="p65-sens-row"><b>'+x.label+' <small>±'+f(x.delta*100,1)+(x.kind==='pct'?'٪':' واحد درصد')+'</small></b><div class="p65-senspair">'+vals.map((v,i)=>'<div><div class="p65-sens-track"><i class="'+(v==null?'missing':v>=0?'goodbar':'badbar')+'" style="width:'+(v==null?0:Math.abs(v)/max*100)+'%"></i></div><strong dir="ltr">'+sign(v)+'</strong></div>').join('')+'</div></div>'}).join('')+'<p class="p65-sub">تغییر نسبت‌ها بر حسب واحد درصد و سایر تغییرات نسبی است. اثر هزینه‌ها در سطح شرکت محاسبه می‌شود.</p></section><section><h3>حساسیت هم‌زمان</h3><div class="p65-table-wrap"><table class="p65-matrix"><thead><tr><th>'+variables[a.y]+' / '+variables[a.x]+'</th>'+a.levels.map(v=>'<th dir="ltr">'+f(v*100,1)+'٪</th>').join('')+'</tr></thead><tbody>'+a.matrix.map((rr,i)=>'<tr><th dir="ltr">'+f(a.vertical[i]*100,1)+'٪</th>'+rr.map((v,j)=>'<td class="'+(v==null?'na':i===2&&j===2?'center':v>=a.center?'positive':'negative')+'">'+money(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div><p class="p65-sub">سود خالص نهایی به ' +unit()+ '؛ خانه میانی برابر مفروضات جاری است. — یعنی مفروضه نامعتبر.</p></section></div>'}catch(e){return '<p class="p65-error">'+esc(e.message)+'</p>'}}
function resultPage(){let r;try{r=calculate(state)}catch(e){return '<section class="p65-panel"><p class="p65-error">'+esc(e.message)+'</p>'+action('بازگشت','back')+'</section>'}const b=r.base,t=r.target,baseFx=num(state.base.fx),targetFx=num(state.target.fx);return '<div class="p65-result-banner"><div><span>برآورد مبتنی بر مفروضات دستی</span><h2>'+esc(state.company)+' | '+year(b.year)+' تا '+year(t.year)+'</h2><p>تمام نتایج مشروط به صحت اطلاعات و تحقق مفروضات‌اند.</p></div><div class="p65-actions">'+action('خروجی اکسل','csv')+action('چاپ / PDF','print')+'</div></div>'+kpis(b,t)+summary(r)+'<section class="p65-panel"><div class="p65-panelhead"><div><h2>پل تغییرات سود ناخالص</h2><p>' +unit()+ ' · آثار به ترتیب مقدار، نرخ، حاشیه سود، درآمد مستقیم و توسعه سبد تخصیص یافته‌اند.</p></div></div>'+waterfall(b.gross,r.grossEffects,labels.slice(0,5),'جمع آثار برابر تغییر سود ناخالص است.')+'</section><section class="p65-panel"><h2>پل تغییرات سود خالص</h2>'+waterfall(b.net,r.netEffects,labels,'هزینه‌ها و سایر اقلام به‌صورت اثر افزایشی یا کاهشی بر سود نمایش داده می‌شوند.')+'</section><div class="p65-split"><section class="p65-panel"><h2>مقایسه صورت سود و زیان</h2><p class="p65-sub">' +unit()+ '</p>'+pnlTable(b,t)+(state.currency==='USD'?'':baseFx>0&&targetFx>0?'<div class="p65-fx"><b>سود خالص دلاری (دلار)</b><span>'+money(b.net*1e6/baseFx)+' ← '+money(t.net*1e6/targetFx)+'</span></div>':'<p class="p65-sub">برای مقایسه دلاری، نرخ ارز معتبر هر دو سال لازم است.</p>')+'</section><section class="p65-panel"><h2>سهم محصولات از سود ناخالص</h2><p class="p65-sub">سال هدف · ' +unit()+ '؛ در صورت سود کل صفر، سهم محاسبه نمی‌شود.</p><div class="p65-product-list">'+[...t.rows].sort((a,b)=>Math.abs(b.gp)-Math.abs(a.gp)).map(x=>'<div><b>'+esc(x.name)+(x.new?' · جدید':'')+'</b><span>'+money(x.gp)+'</span><div class="p65-productbar"><i class="'+(x.gp>=0?'goodbar':'badbar')+'" style="width:'+Math.abs(x.gp)/Math.max(1,...t.rows.map(z=>Math.abs(z.gp)))*100+'%"></i></div><small>سهم: '+(t.gross!==0?pct(x.gp/t.gross):'—')+' · درآمد '+money(x.rev)+'</small></div>').join('')+'</div></section></div><section class="p65-panel"><div class="p65-panelhead"><div><h2>تحلیل حساسیت</h2><p>دامنه آزمون را تنظیم کنید تا اثر تغییر فرض‌ها بر سود خالص مشخص شود.</p></div></div><div class="p65-sens-controls">'+field('sens.pct',state.sens.pct,'تغییر نسبی فروش، مقدار و نرخ (٪)')+field('sens.pp',state.sens.pp,'دامنه تغییر حاشیه و نسبت‌ها (واحد درصد)')+'</div><div id="p65-sensitivity">'+sensitivityView()+'</div></section><div class="p65-bottom">'+action('بازگشت به مفروضات','back')+action('دریافت فایل اکسل','csv','primary')+'</div>'}
function format66(el){if(!el||!el.matches('input[inputmode]')||el.dataset.p65Field==='year')return;let n=num(el.value);if(n!=null)el.value=n.toLocaleString('fa-IR',{maximumFractionDigits:6}).replace(/‎/g,'')}
function render(){if(!root?.isConnected||root.dataset.view!=='profit-structure')return;root.innerHTML='<div class="p65" dir="rtl"><header class="p65-hero"><div class="p65-hero-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div><h1>تحلیل ساختار سود</h1><p>از عملکرد سال پایه تا برآورد سود سال هدف</p></div><button class="p65-back" data-go="profit">مدیریت چرخه سود</button></header><nav class="p65-steps" aria-label="مراحل تحلیل">'+[['base','ساختار سود سال پایه'],['target','مفروضات سال هدف'],['result','تحلیل نتایج و حساسیت']].map(([ic,t],i)=>'<button data-p65-action="step" data-step="'+(i+1)+'" '+(state.step===i+1?'aria-current="step"':'')+' class="'+(state.step===i+1?'active':state.step>i+1?'done':'')+'">'+icon(ic)+'<span>'+t+'</span></button>').join('')+'</nav><div class="p65-status"><span>مبالغ به '+unit()+' • '+esc(state.company||'پرونده جدید')+'</span><span id="p65-saved">'+(storageOK?'ذخیره محلی در مرورگر':'ذخیره محلی ممکن نیست')+'</span></div><div id="p65-message" role="status">'+(error?'<p class="p65-error">'+esc(error)+'</p>':'')+'</div>'+toolbar()+(state.step===1?basePage():state.step===2?targetPage():resultPage())+'</div>';root.querySelectorAll('input[inputmode]').forEach(format66);refresh()}
function demo(){let a=blank();a.company='شرکت نمونه (فرضی)';a.rows=[{...row(),name:'محصول الف',unit:'تن',qty:'10000',price:'500000000',margin:'20',dv:'10',dp:'20',dm:'2'},{...row(),name:'خدمت ب',unit:'سفارش',qty:'1000',price:'300000000',margin:'15',dv:'5',dp:'15',dm:'0'}];a.base={opex:'200000',otherOp:'10000',finance:'120000',otherNonOp:'20000',tax:'125000',fx:'',actualRevenue:'',actualNet:''};state=a;state.group='manual';initialize(state);Object.assign(state.rows[0],{tq:11000,tp:600000000,tm:22});Object.assign(state.rows[1],{tq:1050,tp:345000000})}
function toolbar(){
 return '<div class="tools66">'+field('scenario',state.scenario,'نام سناریو','','text')+(state.step===2&&state.group!=='manual'?btn('سوابق شرکت','trend','company'):'')+btn('ذخیره نسخه','store')+btn('پرونده‌ها ('+f(files.length)+')','files')+btn('انتقال پرونده','export')+'<label class="upload66">بازیابی<input hidden type="file" accept=".json" data-file="case"></label></div><dialog class="drawer66"></dialog>'
}
function grid(head,rows){return '<div class="p65-table-wrap"><table class="p65-financial"><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function summary(r){
 let t=r.target,b=r.base,d=t.gross-b.gross,ref=reference(t.year,true),i=r.netEffects.reduce((ii,v,j)=>Math.abs(v)>Math.abs(r.netEffects[ii])?j:ii,0)
 let options=files.filter(x=>x.group===state.group&&x.company===state.company&&num(x.year)===b.year&&x.currency===state.currency).flatMap(x=>{try{let a=calculate(x).target;return [[x.scenario,money(a.revenue),money(a.gross),money(a.net)]]}catch{return []}})
 return (state.note?.includes('مغایرت')||state.note?.includes('کنترل سود')?'<p class="p65-empty">'+esc(state.note)+'</p>':'')+'<section class="p65-panel"><div class="p65-panelhead"><h2>جمع‌بندی مدیریتی</h2>'+btn('روند شرکت و بودجه','trend','company')+'</div><p>سود خالص نسبت به سال پایه '+(Math.abs(t.net-b.net)<1e-7?'بدون تغییر است':money(Math.abs(t.net-b.net))+' '+unit()+(t.net>b.net?' افزایش':' کاهش')+' یافته است')+' . '+(Math.abs(r.netEffects[i])>1e-7?'بیشترین اثر مربوط به «'+labels[i]+'» با تغییر '+sign(r.netEffects[i])+' '+unit()+' است.':'')+'</p>'+grid(['مبنای مقایسه','درآمد','سود ناخالص','سود خالص'],[['عملکرد پایه',money(b.revenue),money(b.gross),money(b.net)],...(ref.revenue!=null?[['بودجه '+year(t.year),money(ref.revenue),money(ref.gross),money(ref.net)]]:[]),[state.scenario+' • جاری',money(t.revenue),money(t.gross),money(t.net)],...options])+'<details><summary>جزئیات تغییر سود محصولات</summary>'+grid(['محصول','مقدار هدف','نرخ هدف','حاشیه','تغییر سود','سهم از تغییر'],t.rows.map((x,j)=>[x.name,money(x.q),money(x.price),pct(x.m),sign(x.gp-(b.rows[j]?.gp??0)),Math.abs(d)>1e-7?pct((x.gp-(b.rows[j]?.gp??0))/d):'—']))+'<p>با وجود آثار مخالف، سهم یک محصول می‌تواند منفی یا بیش از ۱۰۰٪ باشد.</p></details></section>'
}
function controls(a){
 let opts=Object.fromEntries(a.keys.map(k=>[k,variables[k]])),rows=calculate(state).target.rows
 let drivers=Object.fromEntries(a.keys.filter(k=>!['finance','opex'].includes(k)).map(k=>[k,variables[k]])),k=drivers[state.sens.driver]?state.sens.driver:Object.keys(drivers)[0],v=solve(state,k,num(state.sens.goal))
 return '<div class="identity66"><label>دامنه اثر'+pick('sens.scope',state.sens.scope,{'':'کل سبد',...Object.fromEntries(rows.map(r=>[r.id,r.name]))})+'</label><label>ستون'+pick('sens.x',a.x,opts)+'</label><label>سطر'+pick('sens.y',a.y,opts)+'</label></div><div class="goal66"><label>متغیر دستیابی به سود'+pick('sens.driver',k,drivers)+'</label>'+field('sens.goal',state.sens.goal,'سود خالص هدف (صفر برای سربه‌سر)')+'<b>'+(v==null?'پاسخ یکتا در دامنه آزمون یافت نشد':variables[k]+' • '+sign(v*100)+(k==='margin'?' واحد درصد':'٪')+' نسبت به پیش‌بینی')+'</b></div>'
}
function dialog(title,html){
 let el=root.querySelector('dialog');el.innerHTML='<div class="p65-panelhead"><h2>'+esc(title)+'</h2>'+btn('بستن','close')+'</div>'+html
 if(!el.open)el.showModal()
}
let choices=[]
function trend(id){
 let r=state.rows[id],items=selected().filter(x=>x.name===(r?clean(r.name):'جمع')&&x.usd===(state.currency==='USD')&&['دلار','میلیون ریال'].includes(x.currency))
 let periods=[...new Set([...items.map(x=>x.y+(x.budget?'b':'a')),...(r?[]:(model()?.years||[]).filter(y=>+y>=1300&&+y<1500).map(y=>y+'a'))])].sort()
 choices=[]
 let data=periods.map(k=>{let y=+k.slice(0,4),budget=k.endsWith('b'),matches=items.filter(x=>x.y===y&&x.budget===budget),v=matches.length===1?matches[0].v:[],ref=reference(y,budget)
 return {y,budget,label:(budget?'بودجه ':'عملکرد ')+year(y),values:r?[v[5],v[6],v[7],v[10]!=null?v[10]*100:v[7]&&v[9]!=null?v[9]/v[7]*100:null]:[ref.revenue,...['gm','om','nm'].map(k=>ref[k]==null?null:ref[k]*100),...['opex','finance'].map(k=>ref.revenue&&ref[k]!=null?100*ref[k]/ref.revenue:null),ref.pbt>0&&ref.tax!=null?100*ref.tax/ref.pbt:null]}}).filter(x=>x.values.some(Number.isFinite))
 let titles=r?['مقدار فروش','نرخ فروش','درآمد','حاشیه ناخالص ٪']:['درآمد','حاشیه ناخالص ٪','حاشیه عملیاتی ٪','حاشیه خالص ٪','اداری به فروش ٪','مالی به فروش ٪','نرخ مؤثر مالیات ٪']
 let html=titles.map((l,i)=>{let points=data.filter(x=>Number.isFinite(x.values[i]));if(!points.length)return ''
 let max=Math.max(...points.map(x=>Math.abs(x.values[i])),1e-10)
 return '<section><h3>'+l+'</h3>'+points.map(x=>{
 let k=r?(r.direct?[null,null,'ta','tm']:['tq','tp',null,r.cost?null:'tm'])[i]:[null,null,null,null,'opex','finance','taxRate'][i],v=x.values[i],path=r?'rows.'+id+'.'+k:'target.'+k
 let apply=k&&state.step===2&&(r||state.target[k[0]+'mode']==='ratio')?btn('اعمال','apply',choices.push([path,v])-1):''
 return '<div class="hist66 '+(x.budget?'budget':'')+'"><small>'+x.label+'</small><div><i style="width:'+Math.abs(v)/max*100+'%"></i></div><b dir="ltr">'+money(v)+'</b>'+apply+'</div>'
 }).join('')+'</section>'
 }).join('')
 dialog(r?r.name:state.company||'سوابق شرکت','<p>'+unit()+' • '+esc(r?sourceName:'داده مالی سالانه و ردیف جمع محصولات')+'</p>'+(html||'<p>سابقه قابل تطبیق در دسترس نیست.</p>'))
}
function refresh(){
 let query=x=>root.querySelector(x)
 for(let type of ['rows','newRows']){
 let total=0,gross=0,ok=true
 state[type].forEach((r,i)=>{let a;try{a=product(r,state.currency==='USD'?1:1e6);total+=a.rev;gross+=a.gp}catch{ok=false}
 for(let k of ['rev','gp']){let el=query('[data-'+k+'="'+type+i+'"]');if(el)el.textContent=money(a?.[k])}})
 for(let k of ['rev','gp']){let el=query('[data-'+k+'="'+type+'"]');if(el)el.textContent=ok?money(k==='rev'?total:gross):'—'}
 }
 let el=query('#p65-base-pnl')||query('#p65-target-pnl');if(!el)return
 let check=query('#p65-base-check');if(check)check.innerHTML=''
 try{
 let b=baseCalc(state)
 if(check){
 let ref=reference(b.year),ds=[['درآمد',num(state.base.actualRevenue),b.revenue],['سود ناخالص',ref.gross,b.gross],['سود عملیاتی',ref.op,b.op],['سود خالص',num(state.base.actualNet),b.net]].filter(x=>x[1]!=null)
 check.innerHTML=ds.length?'<div class="p65-check">اختلاف با ارقام مرجع'+ds.map(([l,x,y])=>'<b class="'+(Math.abs(x-y)>1?'bad':'good')+'">'+l+' '+sign(y-x)+'</b>').join('')+'</div>':''
 el.innerHTML=kpis(b,null).replaceAll('میلیون ریال',unit())+pnlTable(b)
 }else{let t=calculate(state).target;el.innerHTML=kpis(t,null).replaceAll('میلیون ریال',unit())+pnlTable(b,t);state.rows.forEach((r,i)=>{let x=t.rows[i];query('[data-sum="'+i+'"]').textContent='فروش '+money(x.rev)+' • سود ناخالص '+money(x.gp)+' • حاشیه '+pct(x.m)})}
 }catch(e){el.innerHTML='<p class="p65-empty">'+esc(e.message)+'</p>';root.querySelectorAll('[data-sum]').forEach(x=>x.textContent='—')}
}
function excel(){
 let z=calculate(state),a=sensitivity(state),u=api().utils,w=u.book_new()
 function sheet(name,rows){let sh=u.aoa_to_sheet(rows);sh['!cols']=Array.from({length:12},()=>({wch:24}));u.book_append_sheet(w,sh,name)}
 for(let [name,o] of [['سال پایه',z.base],['سال هدف',z.target]])sheet(name,[[state.company,o.year,unit(),state.scenario],['محصول','واحد','مقدار','نرخ واحد','درآمد','حاشیه (نسبت)','سود ناخالص'],...o.rows.map(x=>[x.name,x.unit,x.q,x.price,x.rev,x.m,x.gp])])
 sheet('صورت سود و زیان',[['شرح',z.base.year,z.target.year],...names.map(([k,l])=>[l,z.base[k],z.target[k]])])
 sheet('پل سود',[['عامل','اثر بر سود'],...labels.map((l,i)=>[l,z.netEffects[i]]),[],['محصول',...labels.slice(0,5)],...z.target.rows.map(r=>[r.name,...r.effects])])
 sheet('حساسیت',[[variables[a.y]+' / '+variables[a.x],...a.levels.map(v=>v*100)],...a.matrix.map((r,i)=>[a.vertical[i]*100,...r]),[],['عامل','کاهش','افزایش','سود مبنا'],...a.factors.map(v=>[v.label,v.low,v.high,a.center])])
 sheet('مفروضات',[['سال هدف','مقدار'],...Object.entries(state.target).map(([k,v])=>[({opex:'نسبت اداری',finance:'نسبت مالی',otherOp:'سایر عملیاتی',otherNonOp:'سایر غیرعملیاتی',taxRate:'نرخ مالیات',fx:'ارز',ofixed:'اداری ثابت',ffixed:'مالی ثابت',omode:'روش اداری',fmode:'روش مالی',tmode:'روش مالیات',tax:'مالیات'})[k]||k,num(v)??v]),...state.rows.map(r=>[r.name,r.cost?'بهای واحد':'حاشیه سود',r.cost?num(r.tc):num(r.tm)])])
 api().save(w,'Atieh-'+z.target.year+'.xlsx')
}
function go(n){
 if(n>=2){baseCalc(state);if(state.auto){initialize(state);state.review=false}else if(state.review){if(confirm('سال پایه تغییر کرده است. مفروضات هدف از نو محاسبه شوند؟ با لغو، مقادیر هدف قبلی حفظ می‌شوند.'))initialize(state);else for(let r of state.rows)if(r.tq===undefined){Object.assign(r,{tq:r.qty,tp:r.price,tm:r.margin,ta:r.amount,tc:''})}state.review=false}}
 if(n===3)calculate(state)
 state.step=n;error='';save();render();window.scrollTo(0,0)
}
function notice(e){error=e.message;let msg=root.querySelector('#p65-message');if(msg){msg.innerHTML='<p class="p65-error">'+esc(error)+'</p>';msg.scrollIntoView({block:'center'})}}
function update(e){
 let el=e.target,d=el.dataset,p=d.p65Field||d.delta;if(!p)return
 let v=el.value,n=num(v),other
 if(d.delta){let b=+d.base;v=n==null?'':+d.pp?b+n:b*(1+n/100);other=root.querySelector('[data-p65-field="'+p+'"]');other.value=val(v,9)}
 else if(other=root.querySelector('[data-delta="'+p+'"]')){let b=+other.dataset.base;other.value=n==null||(+other.dataset.signed&&n<0)?'':val(+other.dataset.pp?n-b:(n/b-1)*100)}
 assign(p,v);if(state.step===1&&!state.auto&&p!=='scenario')state.review=true
 format66(other);save();root.querySelector('#p65-message').innerHTML='';error=''
 if(p.startsWith('sens.')){let box=root.querySelector('#p65-sensitivity');if(p==='sens.goal'){let div=document.createElement('div');div.innerHTML=sensitivityView();let a=box.querySelector('.goal66 b'),b=div.querySelector('.goal66 b');if(a&&b)a.textContent=b.textContent}else box.innerHTML=sensitivityView()}else refresh()
}
function choose(el){
 let p=el.dataset.pick,v=el.value
 if(['company','group','currency'].includes(p)){
 if((state.rows.some(r=>r.name)||state.newRows.length)&&!confirm('اطلاعات جاری پاک و پرونده تازه ایجاد شود؟'))return render()
 let old=state;state={...blank(),year:old.year,group:old.group,company:p==='currency'?old.company:''}
 }
 if(/\.direct$|\.cost$/.test(p))v=v==='true'
 if(p.endsWith('direct')){let r=pathGet(p.slice(0,-7));r.unit=v?'مبلغ':'تن';if(!state.auto&&state.step===1){state.review=true;r.ta=r.amount;r.tq=r.qty;r.tp=r.price;r.cost=false}}
 if(p.endsWith('.cost')){let r=pathGet(p.slice(0,-5));if(v&&num(r.tp)!=null&&num(r.tm)!=null)r.tc=num(r.tp)*(1-num(r.tm)/100);if(!v&&num(r.tp)>0&&num(r.tc)!=null)r.tm=100*(1-num(r.tc)/num(r.tp))}
 if(p==='sens.x'&&v===state.sens.y)state.sens.y=state.sens.x
 if(p==='sens.y'&&v===state.sens.x)state.sens.x=state.sens.y
 assign(p,v);save();render()
}
function click(e){
 let el=e.target.closest('[data-p65-action]');if(!el)return
 let a=el.dataset.p65Action,v=el.dataset.v,i=+v
 if(a==='step')return go(+el.dataset.step)
 if(a==='next'||a==='back')return go(state.step+(a==='next'?1:-1))
 if(a==='close')return root.querySelector('dialog').close()
 if(a==='trend')return trend(v)
 if(a==='apply'){let [p,n]=choices[i];assign(p,n)}
 if(a==='csv')return excel()
 if(a==='print')return window.print()
 if(a==='pull')pull()
 if(a==='demo'||a==='reset'){if(!confirm('پرونده جاری جایگزین شود؟ نسخه‌های ذخیره‌شده حفظ می‌شوند.'))return;state=blank();if(a==='demo')demo()}
 if(a==='reset-target'){if(!confirm('مفروضات از سال پایه بازیابی شوند؟ محصولات جدید حفظ می‌شوند.'))return;initialize(state)}
 if(a==='add-base'){state.rows.push(row());if(!state.auto)state.review=true}
 if(a==='add-new')state.newRows.push(row())
 if(a==='del'){let [k,j]=v.split('.');state[k].splice(+j,1);if(!state.rows.length)state.rows.push(row());state.sens.scope='';if(k==='rows'&&!state.auto)state.review=true}
 if(a==='store'){if(!state.company)throw Error('نام شرکت را مشخص کنید.');files.unshift(structuredClone({...state,date:new Date().toLocaleString('fa-IR')}));save();if(!storageOK){files.shift();throw Error('فضای ذخیره‌سازی کافی نیست. خروجی پرونده بگیرید.')}return dialog('ذخیره شد','نسخه مستقل این سناریو در مرورگر ذخیره شد.')}
 if(a==='files')return dialog('پرونده‌های ذخیره‌شده',files.map((s,i)=>'<section><b>'+esc(s.company)+' • '+esc(s.scenario)+' • '+esc(s.year)+'</b><p>'+esc(s.date)+'</p>'+btn('باز کردن نسخه مستقل','load',i)+btn('حذف','erase',i)+'</section>').join('')||'هنوز پرونده‌ای ذخیره نشده است.')
 if(a==='load'){if(!confirm('پرونده جاری جایگزین شود؟'))return;state=structuredClone(files[i]);state.step=1}
 if(a==='erase'){if(!confirm('این نسخه حذف شود؟'))return;files.splice(i,1)}
 if(a==='export'){let link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify({version:66,state})],{type:'application/json'}));link.download='Atieh-66.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);return}
 error='';save();render()
}
async function upload(el){
 let file=el.files[0];if(!file)return
 if(el.dataset.file==='history'){let x=records(api().read(await file.arrayBuffer()));if(!x.length)throw Error('ساختار فایل محصولات معتبر نیست.');history=x;sourceName=file.name;state.note='سوابق به‌روز شد. برای جایگزینی مقادیر، فراخوانی سال پایه را انتخاب کنید.'}
 else{let x=JSON.parse(await file.text());if(x.version!==66||!['atieh','metil','manual'].includes(x.state?.group)||!['IRR','USD'].includes(x.state?.currency)||typeof x.state?.company!=='string'||!Array.isArray(x.state?.rows)||!Array.isArray(x.state.newRows)||!x.state.base||!x.state.target||!x.state.sens||![...x.state.rows,...x.state.newRows].every(r=>typeof r?.id==='string'&&/^[a-z0-9]+$/i.test(r.id)))throw Error('پرونده معتبر نسخه ۶۶ انتخاب کنید.');if(!confirm('پرونده جاری جایگزین شود؟'))return;state=x.state;state.step=1}
 save();render()
}
export async function mount(host){
 root=host
 if(!bound){
 document.addEventListener('paste',e=>{
 let p=e.target.dataset?.p65Field,txt=e.clipboardData?.getData('text/plain')
 if(!p||!txt?.includes('\t')||!root.contains(e.target)||!p.endsWith('.name'))return
 let [k,j]=p.split('.'),lines=txt.trim().split(/\r?\n/).map(x=>x.split('\t'))
 if(!['rows','newRows'].includes(k)||!lines.every(x=>x.length===5))return
 e.preventDefault();if(!confirm('درج '+f(lines.length)+' ردیف به ترتیب نام، واحد، مقدار، نرخ و حاشیه سود؟'))return
 lines.forEach(([name,unit,qty,price,margin],i)=>state[k][+j+i]={...row(),name,unit,qty,price,margin:margin.replace(/[٪%]/g,'')})
 if(k==='rows'&&!state.auto)state.review=true;save();render()
 })

 bound=true
 for(let type of ['click','input','change','focusin','focusout'])document.addEventListener(type,e=>{if(root.dataset.view!=='profit-structure'||!root.contains(e.target))return;try{if(type==='focusout')format66(e.target);else if(type==='focusin'){let el=e.target;if(el.matches('input[inputmode]')&&num(el.value)!=null)el.value=String(num(el.value))}else if(type==='click')click(e);else if(type==='input')update(e);else if(e.target.dataset.pick)choose(e.target);else if(e.target.dataset.file)upload(e.target).catch(notice)}catch(err){notice(err)}})
 }
 if(!history.length){try{let initial=records(await (await fetch('./history66.json')).json());[...new Set(initial.map(r=>r.c))].forEach(c=>membership[norm(c)]=/^(آتیه |پولای |نورد لوله کوثر|ورق خودرو|فولاد متیل$|صنایع برش|توکا رنگ|کارگزاری مبین)/.test(c)?'atieh':'metil');history=initial}catch{sourceName='فایل محصولات بارگذاری نشده است'}}
 if(api().history?.raw66){history=records(api().history.raw66);sourceName=api().history.fileName}
 render()
}
