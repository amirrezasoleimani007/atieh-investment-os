const headersDefault={
  'Cache-Control':'private, no-store',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'; font-src 'self'; img-src 'self' data:; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Frame-Options':'DENY',
};
const answer=(body,status=200)=>new Response(serialized(body),{status,headers:{
  ...headersDefault,'Content-Type':'application/json; charset=utf-8',
}});
const media={xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',woff2:'font/woff2',txt:'text/plain; charset=utf-8'};
const siteSignIn='/signin-with-chatgpt?returnTo=%2F';

async function filesFrom(req,count){
  const max=(count||3)*uploadMax+300000;
  const instruction='فایل گزارش را در قالب XLSX و با حجم حداکثر ۸ مگابایت انتخاب کنید.';
  if(Number(req.headers.get('content-length'))>max)throw new InputError('حجم درخواست بیش از حد مجاز است.',413);
  let data;
  try{data=await req.formData();}catch{throw new InputError(instruction);}
  const files=data.getAll('files');
  if(!files.length||files.length>3||(count&&files.length!==count)||files.some(f=>!(f instanceof File)||f.size>uploadMax))
    throw new InputError(instruction);
  return {files:await Promise.all(files.map(async f=>({name:f.name.split(/[\\/]/).at(-1),bytes:new Uint8Array(await f.arrayBuffer())}))),manual:data.get('day')};
}
async function bootPayload(req){
  const length=Number(req.headers.get('content-length'));
  if(length>180*1024*1024)throw new InputError('حجم پشتیبان بیش از حد است.',413);
  if(req.headers.get('Content-Type')?.startsWith('application/gzip')){
    return await new Response(req.body.pipeThrough(new DecompressionStream('gzip'))).json();
  }
  return await req.json();
}

export default {
  async fetch(req,env){
    const {pathname,searchParams,origin}=new URL(req.url);
    const user=req.headers.get('oai-authenticated-user-id');
    if(req.method==='GET'){
      const asset=pathname==='/'?'index.html':pathname.startsWith('/assets/')?pathname.slice(8):null;
      if(asset&&Object.hasOwn(assets,asset)){
        if(asset==='index.html'&&!user)return new Response(null,{status:302,headers:{Location:siteSignIn,...headersDefault}});
        const ext=asset.split('.').at(-1);
        return new Response(fromB64(assets[asset]),{headers:{...headersDefault,'Content-Type':media[ext]}});
      }
    }
    try{
      // The Sites dispatch authenticates the owner and private service requests.
      // Only a private service request can initialize this fresh Site.
      const service=!user&&req.headers.get('x-capital-pulse-service')==='1';
      if(pathname==='/api/health'&&service&&req.method==='GET'){
        const {state}=await readCatalog(env.BUCKET);
        const s=stateView(state);
        return answer({ready:Boolean(s.latest),reports:s.archive.length,latest:s.latest,groups:s.selected?.groups.map(({profit,rate})=>({profit,rate}))});
      }
      if(req.method==='POST'&&(req.headers.get('x-capital-pulse')!=='1'||
              (req.headers.has('origin')&&req.headers.get('origin')!==origin)))
        return answer({detail:'درخواست معتبر نیست.'},403);
      if(pathname==='/api/bootstrap'&&req.method==='POST'&&service)
        return answer(await initializeCatalog(env.BUCKET,await bootPayload(req)),201);
      if(!user)return answer({detail:'برای مشاهده اطلاعات با حساب ChatGPT وارد شوید.'},401);
      let {state,etag}=await readCatalog(env.BUCKET);
      // The private bucket may contain the administrator's opening workbook.
      // Never ship it with the Worker or return it as a static asset.
      if(!state && pathname==='/api/state' && req.method==='GET'){
        const seed=await env.BUCKET.get('private/opening.xlsx');
        if(seed){
          try{
            await registerReference(env.BUCKET,{name:'opening.xlsx',bytes:new Uint8Array(await seed.arrayBuffer())});
          }catch(error){if(error.status!==409)throw error;}
          ({state,etag}=await readCatalog(env.BUCKET));
        }
      }
      if(pathname==='/api/state'&&req.method==='GET')
        return answer(evaluationView(state,searchParams.get('day'),Number(searchParams.get('revision'))||null,searchParams.get('basis')));
      if(pathname==='/api/reference'&&req.method==='POST'){
        if(state)return answer({detail:'مبنای مالی پیش‌تر ثبت شده است.'},409);
        const {files:[file]}=await filesFrom(req,1);
        return answer(await registerReference(env.BUCKET,file),201);
      }
      if(pathname==='/api/inspect'&&req.method==='POST'){
        const {files}=await filesFrom(req);
        const info=await Promise.all(files.map(async f=>{
          try{const read=await inspectFile(f);return {role:read.role,name:read.name,day:read.date};}
          catch(e){if(e instanceof InputError)return {name:f.name,error:e.message};throw e;}
        }));
        return answer(info);
      }
      if(['/api/restore-preview','/api/restore'].includes(pathname)&&req.method==='POST'){
        const payload=await bootPayload(req);
        if(!state){
          if(payload?.state?.schema!==1||!(payload.state.baseline?.template?payload.state.baseline.source:payload.state.days?.[anchorDay])||!payload.originals)
            throw new InputError('پشتیبان نبض سرمایه معتبر نیست.');
          if(pathname.endsWith('preview'))return answer({days:Object.keys(payload.state.days).length,
            count:Object.values(payload.state.days).reduce((sum,d)=>sum+d.versions.length,0)+(payload.state.baseline?.template?1:0),files:Object.keys(payload.originals).length});
          return answer(await initializeCatalog(env.BUCKET,payload));
        }
        const summary=pathname.endsWith('preview')?backupPreview(payload,state):await mergeArchive(env.BUCKET,state,etag,payload);
        return answer(summary);
      }
      if(!state)return answer({detail:'ابتدا در مرکز داده، فایل اکسل مرجع ۲۲ آذر ۱۴۰۵ را ثبت کنید.'},409);
      if(pathname==='/api/import'&&req.method==='POST'){
        const {files,manual}=await filesFrom(req,3);
        return answer(await importDocuments(env.BUCKET,state,etag,files,manual));
      }
      if(pathname==='/api/market'&&req.method==='GET'){
        return answer(rebaseMarket(await marketSeries(env.BUCKET,state,searchParams.get('day'),Number(searchParams.get('revision'))||null),evaluationView(state,searchParams.get('day'),Number(searchParams.get('revision'))||null,searchParams.get('basis')),state.baseline.index));
      }
      const approve=/^\/api\/approve\/(\d+)$/.exec(pathname);
      if(approve&&req.method==='POST')
        return answer(await approvals(env.BUCKET,state,etag,Number(approve[1]),await req.json()));
      const source=/^\/api\/source\/(\d+)\/(portfolio|ledger|index|reference)$/.exec(pathname);
      if(source&&req.method==='GET'){
        const f=getFileMeta(state,Number(source[1]),source[2]);
        const data=f?await env.BUCKET.get(srcPath(f.sha256)):null;
        if(!data)return answer({detail:'فایل منبع یافت نشد.'},404);
        return new Response(data.body,{headers:{...headersDefault,
          'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(f.name),
        }});
      }
      if(pathname==='/api/backup'&&req.method==='GET'){
        return new Response(backupStream(env.BUCKET,state),{headers:{...headersDefault,
          'Content-Type':'application/gzip','Content-Disposition':'attachment; filename="CapitalPulse-Backup.json.gz"',
        }});
      }
      return answer({detail:'درخواست پیدا نشد.'},404);
    }catch(error){
      if(error instanceof InputError)return answer({detail:error.message,...error.info},error.status);
      console.error('Capital Pulse service failure',error?.name||'Error',pathname);
      return answer({detail:'ثبت یا بازخوانی کامل نشد. چند لحظه دیگر دوباره تلاش کنید.'},500);
    }
  },
};
