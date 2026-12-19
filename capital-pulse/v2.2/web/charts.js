export const series=['#315b80','#238372','#778a9e'];
export const allocationColors=['#315b80','#7497b7','#c6a777','#329f8b'];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let observers = [];

export function resetCharts() {
  observers.forEach(ob => ob.dispose());
  observers = [];
}

function canvasFor(canvas, draw) {
  let frame=0, width=0, height=0, dpr=1;
  let start=0, animated=false;
  const duration=reduced.matches?0:510;
  const ctx=canvas.getContext('2d');
  function paint(now){
    if(!canvas.isConnected||!width||!height)return;
    const t=duration&& !animated?Math.min(1,(now-start)/duration):1;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,width,height);
    draw(ctx,width,height,1-(1-t)**3);
    if(t<1)frame=requestAnimationFrame(paint);
    else animated=true;
  }
  function update() {
    const rect=canvas.getBoundingClientRect();
    if(rect.width<=0||rect.height<=0)return;
    if(rect.width!==width||rect.height!==height||dpr!==devicePixelRatio){
      width=rect.width;height=rect.height;dpr=devicePixelRatio||1;
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    }
    cancelAnimationFrame(frame);
    if(!start)start=performance.now();
    frame=requestAnimationFrame(paint);
  }
  observers=observers.filter(item=>{
    if(item.canvas.isConnected)return true;
    item.dispose();
    return false;
  });
  const observer=new ResizeObserver(update);
  observers.push({canvas,dispose(){observer.disconnect();cancelAnimationFrame(frame);}});
  observer.observe(canvas);
  document.fonts.ready.then(()=>{if(canvas.isConnected)update();});
  return update;
}

function text(ctx,value,x,y,options={}){
  const {color='#50637b',align='center',size=12,weight=460}=options;
  ctx.fillStyle=color;
  ctx.font=`${weight} ${size}px Pulse, sans-serif`;
  ctx.textAlign=align;
  ctx.direction=/^[+−-]?[۰-۹][۰-۹٬٫٪]*$/.test(value)?'ltr':'rtl';
  ctx.textBaseline='middle';
  ctx.fillText(value,x,y);
}
function line(ctx,color,x1,y1,x2,y2,dash=[],thick=1){
  ctx.strokeStyle=color;
  ctx.lineWidth=thick;
  ctx.setLineDash(dash);
  ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.setLineDash([]);
}
function niceStep(value){
  const power=10**Math.floor(Math.log10(Math.max(.0000001,value)));
  const base=value/power;
  return ([1,2,2.5,5,10].find(n=>n>=base)||10)*power;
}
function scale(values,width,height,fmt,labels=0){
  const low=Math.min(0,...values),high=Math.max(0,...values);
  const step=niceStep((high-low||1)/4);
  const min=Math.floor(low/step)*step,max=Math.ceil(high/step)*step||step;
  const x=width<500?48:63,right=width-(labels||14),top=26,bottom=height-34;
  const y=value=>bottom-(value-min)/(max-min)*(bottom-top);
  return {x,right,top,bottom,y,min,max,step,fmt};
}
function grid(ctx,g){
  for(let i=0;i<9;i++){
    const v=g.min+g.step*i;
    if(v>g.max+g.step*.001)break;
    const at=g.y(v);
    line(ctx,Math.abs(v)<g.step*.0001?'#bdc9d7':'#e4ebf3',g.x,at,g.right,at);
    text(ctx,g.fmt(v),g.x-10,at,{align:'right',size:11});
  }
}
function ordinal(day){
  const [year,month,date]=day.split('/').map(Number);
  return year*365+(month<=7?(month-1)*31:186+(month-7)*30)+date;
}
function createEl(name,content,className){
  const el=document.createElement(name);
  el.textContent=content;
  if(className)el.className=className;
  return el;
}
function showTip(el,date,rows){
  const list=rows.map(({label,value,color})=>{
    const row=createEl('div','','tip-row');
    const key=createEl('span',label);
    const dot=createEl('i','','dot');
    dot.style.setProperty('--series',color);
    key.prepend(dot);
    const amount=createEl('bdi',value);
    amount.dir='ltr';
    row.append(key,amount);return row;
  });
  el.replaceChildren(createEl('strong',date),...list);
  el.hidden=false;
}
const names=['کل پرتفوی','منتخب','شاخص کل'];
export function timeline(canvas,tip,reports,mode,f,market=[],hidden=new Set()){
  const rate=mode==='rate', factor=rate?100:1e-10;
  const formatted=v=>f.number(v,2)+(rate?'٪':'');
  const streams=[0,1].map(i=>reports.map(r=>({day:r.day,raw:r.groups[i][mode],value:Number(r.groups[i][mode])*factor})));
  streams.push(rate?market.map(m=>({day:m.day,raw:m.market,value:m.market*100})):[]);
  const active=streams.map((stream,i)=>hidden.has(i)?[]:stream);
  const values=active.flat().map(p=>p.value);
  const rows=new Map();
  active.forEach((s,i)=>s.forEach(p=>{
    if(!rows.has(p.day))rows.set(p.day,[]);
    rows.get(p.day).push({...p,series:i});
  }));
  const days=[...rows.keys()].sort();
  const low=days.length?ordinal(days[0]):0, high=days.length?ordinal(days.at(-1)):0;
  let hover=-1,lastLayout,requestRepaint;
  function show(index){
    hover=index;
    if(!days[index])tip.hidden=true;
    else showTip(tip,f.date(days[index]),rows.get(days[index]).map(p=>({label:names[p.series],color:series[p.series],
      value:rate?f.number(Number(p.raw)*100,6)+'٪':f.rial(p.raw)+' ریال'})));
    requestRepaint?.();
  }
  canvas.addEventListener('pointermove',ev=>{
    if(!days.length||!lastLayout)return;
    const x=ev.offsetX;
    let lo=0,hi=days.length-1;
    while(lo<hi){const mid=(lo+hi)>>1;if(lastLayout.x(days[mid])<x)lo=mid+1;else hi=mid;}
    const i=lo&&Math.abs(lastLayout.x(days[lo-1])-x)<Math.abs(lastLayout.x(days[lo])-x)?lo-1:lo;
    if(hover!==i)show(i);
  });
  canvas.addEventListener('pointerleave',()=>show(-1));
  canvas.addEventListener('focus',()=>show(days.length-1));
  canvas.addEventListener('blur',()=>show(-1));
  canvas.addEventListener('keydown',ev=>{
    if(!['ArrowLeft','ArrowRight','Escape'].includes(ev.key))return;
    if(ev.key==='Escape'){show(-1);return;}
    ev.preventDefault();show(Math.max(0,Math.min(days.length-1,hover+(ev.key==='ArrowRight'?1:-1))));
  });
  canvas.setAttribute('aria-label',days.length?'نمودار مسیر سرمایه. با کلیدهای جهت، مقدار تاریخ‌های ثبت‌شده را بخوانید.':'سری قابل نمایش انتخاب نشده است.');
  requestRepaint=canvasFor(canvas,(ctx,w,h,t)=>{
    const labelRoom=w>=675?86:0;
    const g=scale(values,w,h,v=>f.number(v,0)+(rate?'٪':''),labelRoom);
    grid(ctx,g);
    if(!days.length){text(ctx,'سری قابل نمایش انتخاب نشده است.',w/2,h/2,{size:14});return;}
    const from=g.x+7,to=g.right-8;
    const x=day=>low===high?(from+to)/2:from+(ordinal(day)-low)/(high-low)*(to-from);
    lastLayout={x};
    const labels=[days[0]], maxTicks=w<530?3:6;
    if(days.length>1){
      for(let i=1;i<maxTicks-1;i++){
        const target=low+(high-low)*i/(maxTicks-1);
        const near=days.reduce((a,b)=>Math.abs(ordinal(a)-target)<Math.abs(ordinal(b)-target)?a:b);
        if(near!==labels.at(-1)&&near!==days.at(-1)&&x(near)-x(labels.at(-1))>=60&&x(days.at(-1))-x(near)>=60)labels.push(near);
      }
      if(x(days.at(-1))-x(labels.at(-1))<55)labels.pop();
      labels.push(days.at(-1));
    }
    for(const d of labels)text(ctx,f.short(d),x(d),h-12,{size:11});
    ctx.save();ctx.beginPath();
    ctx.rect(g.x,0,(g.right-g.x)*t+4,h);ctx.clip();
    for(let i=2;i>=0;i--){
      const points=active[i];
      if(!points.length)continue;
      ctx.beginPath();ctx.strokeStyle=series[i];ctx.lineWidth=i===2?2.45:3.1;ctx.lineJoin='round';ctx.lineCap='round';
      ctx.setLineDash(i===2?[5,4]:[]);
      points.forEach((p,k)=>{
        const px=x(p.day),py=g.y(p.value);
        if(!k||ordinal(p.day)-ordinal(points[k-1].day)>(i===2?4:1))ctx.moveTo(px,py);
        else ctx.lineTo(px,py);
      });
      ctx.stroke();ctx.setLineDash([]);
      points.forEach((p,k)=>{
        const discontinuity=!k||ordinal(p.day)-ordinal(points[k-1].day)>4||k===points.length-1;
        if(i===2&&!discontinuity)return;
        ctx.beginPath();ctx.arc(x(p.day),g.y(p.value),i===2?2.6:4.7,0,Math.PI*2);
        ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle=series[i];ctx.lineWidth=i===2?1.9:2.45;ctx.stroke();
      });
    }
    ctx.restore();
    if(labelRoom&&t>.91){
      const endpoints=active.map((s,i)=>s.length?{...s.at(-1),i}:null).filter(Boolean).map(p=>({...p,py:g.y(p.value)})).sort((a,b)=>a.py-b.py);
      endpoints.forEach((p,i)=>{p.ly=Math.max(p.py,i?endpoints[i-1].ly+22:g.top+3);});
      const cutoff=endpoints.at(-1)?.ly-(g.bottom-2);
      if(cutoff>0)endpoints.forEach(p=>p.ly-=cutoff);
      endpoints.forEach(p=>{
        line(ctx,series[p.i],g.right+2,p.py,g.right+9,p.ly,[],1.4);
        text(ctx,formatted(p.value),g.right+13,p.ly,{align:'left',size:12,color:series[p.i],weight:590});
      });
    }
    if(hover>=0&&days[hover]){
      const day=days[hover], at=x(day);
      line(ctx,'#748aa5',at,g.top,at,g.bottom,[4,4]);
      for(const row of rows.get(day)){
        ctx.beginPath();ctx.arc(at,g.y(row.value),5.4,0,Math.PI*2);ctx.fillStyle=series[row.series];ctx.fill();
        ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.stroke();
      }
    }
  });
}
export function bridgeParts(g){
  return [
    {label:'ابتدای دوره',amount:BigInt(g.nav0),kind:'balance'},
    {label:'واریز منابع',amount:BigInt(g.deposits),kind:'increase'},
    {label:'برداشت منابع',amount:-BigInt(g.withdrawals),kind:'decrease'},
    {label:'سود دوره',amount:BigInt(g.profit),kind:BigInt(g.profit)<0n?'decrease':'increase'},
    {label:'تعدیل سود نقدی',amount:-BigInt(g.dividends),kind:'adjustment'},
    {label:'پایان دوره',amount:BigInt(g.nav),kind:'balance'},
  ];
}
const bridgeColors={balance:'#315b80',increase:'#328777',decrease:'#ad5a55',adjustment:'#a58451'};
export function bridge(canvas,tip,data,f,select){
  const parts=bridgeParts(data);
  let current=0n, layout;
  const bars=parts.map((p,i)=>{
    const from=i===0||i===parts.length-1?0n:current;
    const to=from+p.amount;
    current=to;
    return {...p,from:Number(from)/1e10,to:Number(to)/1e10,color:bridgeColors[p.kind]};
  });
  function index(ev){return layout?Math.floor((ev.offsetX-layout.x)/layout.gap):-1;}
  canvas.addEventListener('pointermove',ev=>{
    const p=bars[index(ev)];
    if(!p){tip.hidden=true;return;}
    showTip(tip,p.label,[{label:'مبلغ دقیق',value:f.rial(p.amount)+' ریال',color:p.color}]);
  });
  canvas.addEventListener('pointerleave',()=>{tip.hidden=true;});
  canvas.addEventListener('click',ev=>{const i=index(ev);if(bars[i])select?.(i);});
  canvas.setAttribute('aria-label',bars.map(p=>p.label+' '+f.rial(p.amount)+' ریال').join('، '));
  canvasFor(canvas,(ctx,w,h,t)=>{
    const g=scale(bars.flatMap(p=>[p.from,p.to]),w,h,v=>f.number(v),12);grid(ctx,g);
    const gap=(g.right-g.x)/bars.length,width=Math.min(100,gap*.56);
    layout={x:g.x,gap};
    bars.forEach((p,i)=>{
      const progress=Math.max(0,Math.min(1,t*1.35-i*.055));
      if(!progress)return;
      const x=g.x+gap*(i+.5),end=p.from+(p.to-p.from)*progress;
      const top=Math.min(g.y(p.from),g.y(end)),height=Math.abs(g.y(end)-g.y(p.from));
      if(p.amount===0n)line(ctx,'#8194a8',x-width/2,g.y(p.to),x+width/2,g.y(p.to),[],1.5);
      else {
        ctx.fillStyle=p.color;ctx.beginPath();ctx.roundRect(x-width/2,top,width,height,Math.min(5,height/2));ctx.fill();
      }
      if(i<bars.length-1&&progress>.94)line(ctx,'#93a2b3',x+width/2,g.y(p.to),x+gap-width/2,g.y(p.to),[4,3]);
      if(w>650&&progress>.9){
        const label=f.money(p.amount), signed=p.kind!=='balance'&&p.amount>0n?'+'+label:label;
        text(ctx,signed,x,top-12,{size:13,weight:570,color:p.color});
      }
    });
  });
}
export function donut(canvas,groups,filter,f,onSelect){
  const total=groups.reduce((sum,g)=>sum+Number(g.value),0);
  let hover=null,repaint,geometry;
  const target=ev=>{
    if(!geometry||!total)return null;
    const {r,cx,cy,stroke}=geometry,x=ev.offsetX-cx,y=ev.offsetY-cy;
    if(Math.abs(Math.hypot(x,y)-r)>stroke/2+5)return null;
    const fraction=((Math.atan2(y,x)+Math.PI/2+Math.PI*2)%(Math.PI*2))/(Math.PI*2);
    let cumulative=0;
    const index=groups.findIndex(g=>(cumulative+=Number(g.value)/total)>fraction);
    return index<0?null:index;
  };
  canvas.addEventListener('click',ev=>{const i=target(ev);if(i!==null)onSelect?.(i);});
  canvas.addEventListener('pointermove',ev=>{const i=target(ev);if(i!==hover){hover=i;repaint?.();}});
  canvas.addEventListener('pointerleave',()=>{hover=null;repaint?.();});
  canvas.setAttribute('aria-label',groups.map(r=>r.label+' '+f.number(total?100*Number(r.value)/total:0,1)+'٪').join('، '));
  repaint=canvasFor(canvas,(ctx,w,h,t)=>{
    const r=Math.min(w,h)*.38,cx=w/2,cy=h/2,stroke=Math.min(34,r*.28);
    geometry={r,cx,cy,stroke};
    ctx.lineWidth=stroke;ctx.strokeStyle='#e7edf4';ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.stroke();
    let angle=-Math.PI/2;
    const emphasized=hover??filter;
    groups.forEach((row,i)=>{
      const arc=total?Number(row.value)/total*Math.PI*2*t:0;
      if(arc<=0)return;
      const inset=Math.min(.012,arc*.12);
      ctx.strokeStyle=emphasized!==null&&emphasized!==i?allocationColors[i]+'48':allocationColors[i];
      ctx.lineWidth=hover===i?stroke+6:stroke;
      ctx.beginPath();ctx.arc(cx,cy,r,angle+inset,angle+arc-inset);ctx.stroke();
      angle+=arc;
    });
  });
}
