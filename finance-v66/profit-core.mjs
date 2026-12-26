export const num=v=>{if(v===null||v===undefined||String(v).trim()==='')return null;const t=String(v).trim().replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[٬,]/g,'').replace(/٫/g,'.').replace(/[−–]/g,'-');if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(t)||(/[٬,]/.test(String(v))&&!/^[+-]?[0-9۰-۹٠-٩]{1,3}([٬,][0-9۰-۹٠-٩]{3})+([٫.][0-9۰-۹٠-٩]+)?$/.test(String(v).trim())))return null;let n=Number(t);return Number.isFinite(n)?n:null};
export const row=(id=Date.now().toString(36)+Math.random().toString(36).slice(2,7))=>({id,name:'',unit:'تن',qty:'',price:'',margin:'',dv:'0',dp:'0',dm:'0'});
export const blank=()=>({group:'atieh',currency:'IRR',scenario:'مبنا',company:'',year:'1404',rows:[row()],newRows:[],base:{opex:'',otherOp:'',finance:'',otherNonOp:'',tax:'',fx:'',actualRevenue:'',actualNet:''},target:{opex:'',finance:'',otherOp:'',otherNonOp:'',taxRate:'',fx:''},auto:true,sens:{pct:'10',pp:'2',x:'price',y:'q',scope:'',goal:'0',driver:'q'},step:1});
const n=(v,label)=>{let x=num(v);if(x===null)throw Error(label+' را وارد کنید.');return x};
const nonneg=(v,label)=>{let x=n(v,label);if(x<0)throw Error(label+' نمی‌تواند منفی باشد.');return x};
const p=(v,label)=>{let x=n(v,label);if(x>100)throw Error(label+' نمی‌تواند بیش از ۱۰۰٪ باشد.');return x/100};
const positive=(v,label)=>{let x=n(v,label);if(x<=0)throw Error(label+' باید مثبت باشد.');return x};
const check=(x)=>{if(!Number.isFinite(x)||Math.abs(x)>1e18)throw Error('مبلغ خارج از دامنه معتبر محاسبه است.');return x};
export function product(r,scale=1e6){let name=String(r.name||'').trim();if(!name)throw Error('نام محصول یا خدمت را وارد کنید.');if(!String(r.unit||'').trim())throw Error('واحد '+name+' را وارد کنید.');if(r.direct){let rev=nonneg(r.amount,'درآمد '+name),m=p(r.margin,'حاشیه سود '+name);return {id:r.id,name,unit:r.unit,direct:true,q:null,price:null,m,rev,gp:check(rev*m),cogs:rev*(1-m)}}let q=nonneg(r.qty,'مقدار '+name),price=nonneg(r.price,'نرخ '+name),m=p(r.margin,'حاشیه سود '+name),rev=check(q*price/scale),gp=check(rev*m);return{id:r.id,name,unit:r.unit,q,price,m,rev,gp,cogs:rev-gp}}
const sums=rows=>({revenue:rows.reduce((s,r)=>s+r.rev,0),gross:rows.reduce((s,r)=>s+r.gp,0)});
const ratio=(a,b)=>b!==0?a/b:null;
function pnl(rows,opex,otherOp,finance,otherNonOp,taxFn){let {revenue,gross}=sums(rows);let op=gross-opex+otherOp,pbt=op-finance+otherNonOp,tax=taxFn(pbt),net=pbt-tax;for(const x of [revenue,gross,op,pbt,tax,net,opex,finance,otherOp,otherNonOp])check(x);return {revenue,cogs:revenue-gross,gross,opex,otherOp,op,finance,otherNonOp,pbt,tax,net,gm:ratio(gross,revenue),om:ratio(op,revenue),nm:ratio(net,revenue)}}
export function baseCalc(s){let y=n(s.year,'سال پایه');if(!Number.isInteger(y)||y<1300||y>1499)throw Error('سال پایه شمسی معتبر وارد کنید.');if(!s.company.trim())throw Error('نام شرکت را وارد کنید.');if(!s.rows.length)throw Error('حداقل یک محصول یا خدمت لازم است.');let rows=s.rows.map(r=>product(r,s.currency==="USD"?1:1e6));let b=s.base;let out=pnl(rows,nonneg(b.opex,'هزینه عمومی، اداری و فروش'),n(b.otherOp,'سایر اقلام عملیاتی'),nonneg(b.finance,'هزینه مالی'),n(b.otherNonOp,'سایر اقلام غیرعملیاتی'),()=>n(b.tax,'هزینه مالیات'));return {rows,...out,year:y}}
export function defaultTarget(s){let b=baseCalc(s);return{opex:b.revenue>0?String(b.opex/b.revenue*100):'',finance:b.revenue>0?String(b.finance/b.revenue*100):'',otherOp:String(b.otherOp),otherNonOp:String(b.otherNonOp),taxRate:b.pbt>0&&b.tax>=0&&b.tax<=b.pbt?String(b.tax/b.pbt*100):'',fx:''}}
export const variables={q:'مقدار فروش',price:'نرخ فروش',margin:'حاشیه سود',opex:'نسبت هزینه اداری',finance:'نسبت هزینه مالی',amount:'درآمد مستقیم'}
export const labels=['مقدار فروش','نرخ فروش','حاشیه سود','درآمد مستقیم','محصول جدید','هزینه اداری و فروش','سایر عملیاتی','هزینه مالی','سایر غیرعملیاتی','مالیات']
export function initialize(s){
 let b=baseCalc(s)
 s.target={...defaultTarget(s),omode:'ratio',fmode:'ratio',tmode:'ratio',ofixed:String(b.opex),ffixed:String(b.finance),tax:String(b.tax)}
 s.rows.forEach((r,i)=>{let a=b.rows[i];Object.assign(r,{tq:r.qty,tp:r.price,tm:r.margin,ta:r.amount,tc:a.price==null?'':String(a.price*(1-a.m)),cost:false})})
 s.auto=false
}
export function calculate(s,shock={}){
 const b=baseCalc(s),t=s.target,scale=s.currency==='USD'?1:1e6
 const rows=[...s.rows,...s.newRows].map((r,i)=>{
 let fresh=i>=b.rows.length,a=fresh?product(r,scale):b.rows[i],d=a.direct,h=!s.sens.scope||s.sens.scope===a.id?shock:{}
 let q=d?null:(fresh?a.q:nonneg(r.tq,'مقدار '+a.name))*(1+(h.q||0)),price=d?null:(fresh?a.price:nonneg(r.tp,'نرخ '+a.name))*(1+(h.price||0))
 let rev=check(d?(fresh?a.rev:nonneg(r.ta,'درآمد '+a.name))*(1+(h.amount||0)):q*price/scale)
 let cost=!fresh&&!d&&r.cost,unitCost=cost?nonneg(r.tc,'بهای واحد'):0
 if(cost&&price===0&&q>0)throw Error('برای روش بهای واحد، نرخ فروش باید مثبت باشد.')
 let m=(cost?(price?1-unitCost/price:0):fresh?a.m:p(r.tm,'حاشیه '+a.name))+(h.margin||0)
 if(m>1||rev<0||q<0||price<0)throw Error('مفروضات '+a.name+' خارج از دامنه معتبر است.')
 let gp=check(rev*m),effects=fresh?[0,0,0,0,gp]:d?[0,0,(m-a.m)*rev,(rev-a.rev)*a.m,0]:[(q-a.q)*a.price*a.m/scale,(price-a.price)*q*a.m/scale,(m-a.m)*rev,0,0]
 return {...a,new:fresh,q,price,m,rev,gp,cogs:rev-gp,effects}
 })
 let rev=sums(rows).revenue
 function expense(k){let c=k[0],mode=t[c+'mode'],fixed=mode==='ratio'?0:nonneg(t[c+'fixed'],'مبلغ ثابت هزینه'),rate=mode==='fixed'?0:nonneg(t[k],'نسبت هزینه')/100+(shock[k]||0);if(rate<0)throw Error('نسبت هزینه منفی است.');return fixed+rev*rate}
 let tax=t.tmode==='fixed'?n(t.tax,'مبلغ مالیات'):nonneg(t.taxRate,'نرخ مالیات')/100
 if(t.tmode!=='fixed'&&tax>1)throw Error('نرخ مالیات بیش از ۱۰۰ درصد است.')
 let out=pnl(rows,expense('opex'),n(t.otherOp,'سایر عملیاتی'),expense('finance'),n(t.otherNonOp,'سایر غیرعملیاتی'),v=>t.tmode==='fixed'?tax:Math.max(0,v)*tax)
 let grossEffects=labels.slice(0,5).map((_,i)=>rows.reduce((v,r)=>v+r.effects[i],0)),netEffects=[...grossEffects,b.opex-out.opex,out.otherOp-b.otherOp,b.finance-out.finance,out.otherNonOp-b.otherNonOp,b.tax-out.tax]
 let residual=out.net-b.net-netEffects.reduce((v,x)=>v+x,0)
 if(Math.abs(residual)>Math.max(.000001,Math.abs(out.net)*1e-10,Math.abs(b.net)*1e-10))throw Error('مغایرت در تطبیق پل سود')
 return {base:b,target:{...out,rows,year:b.year+1},grossEffects,netEffects,residual}
}
export function sensitivity(s){
 let z=calculate(s),a=s.sens,pct=nonneg(a.pct,'دامنه نسبی')/100,pp=nonneg(a.pp,'واحد درصد')/100
 if(pct>1||pp>1)throw Error('دامنه حساسیت از صفر تا صد است.')
 let safe=h=>{try{return calculate(s,h).target.net}catch{return null}},rel=k=>['q','price','amount'].includes(k),delta=k=>rel(k)?pct:pp
 let keys=Object.keys(variables).filter(k=>k==='finance'||k==='opex'?s.target[k[0]+'mode']!=='fixed':z.target.rows.some(r=>(!a.scope||a.scope===r.id)&&(k==='margin'||(k==='amount'?r.direct:!r.direct))))
 let x=keys.includes(a.x)?a.x:keys[0],y=keys.includes(a.y)&&a.y!==x?a.y:keys.find(k=>k!==x)
 let levels=k=>[-1,-.5,0,.5,1].map(f=>f*delta(k))
 let center=z.target.net,factors=keys.map(k=>({label:variables[k],key:k,kind:rel(k)?'pct':'pp',delta:delta(k),low:safe({[k]:-delta(k)}),high:safe({[k]:delta(k)})})).sort((a,b)=>Math.max(...[b.low,b.high].map(v=>Math.abs((v??center)-center)))-Math.max(...[a.low,a.high].map(v=>Math.abs((v??center)-center))))
 return {center,keys,x,y,levels:levels(x),vertical:levels(y),factors,matrix:levels(y).map(v=>levels(x).map(u=>safe({[x]:u,[y]:v})))}
}
export function solve(s,k,goal){
 if(goal==null)return null
 let lo=-.999999999,hi=10
 if(k==='margin'){lo=-1;hi=Math.min(...calculate(s).target.rows.filter(r=>!s.sens.scope||s.sens.scope===r.id).map(r=>1-r.m))}
 const fn=v=>calculate(s,{[k]:v}).target.net-goal
 try{let a=fn(lo),b=fn(hi);if(a===b||a*b>0)return null
 for(let i=0;i<80;i++){let mid=(lo+hi)/2;if(fn(mid)*a>0)lo=mid;else hi=mid}
 let ans=(lo+hi)/2
 if(Math.abs(fn(ans))>1e-5||Math.abs(fn(ans+1e-6))<1e-9||Math.abs(fn(ans-1e-6))<1e-9)return null
 return ans
 }catch{return null}
}
