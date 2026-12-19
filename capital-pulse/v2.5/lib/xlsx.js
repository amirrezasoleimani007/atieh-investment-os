export const uploadMax = 8*1024*1024;
const utf = new TextDecoder('utf-8', {fatal:true});
const MAX_XML = 48*1024*1024;

export class InputError extends Error {
  constructor(message,status=422,info={}){ super(message); this.status=status; this.info=info; }
}
const xlsxError=()=>new InputError('ساختار فایل اکسل قابل خواندن نیست. خروجی اصلی XLSX را بارگذاری کنید.');

async function workbookBytes(raw){
  if(raw.byteLength>uploadMax) throw new InputError('حجم هر فایل اکسل حداکثر ۸ مگابایت است.');
  const view=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
  const u32=i=>view.getUint32(i,true), u16=i=>view.getUint16(i,true);
  let e=raw.length-22;
  for(;e>=Math.max(0,raw.length-65557);e--) if(u32(e)===0x06054b50 && e+22+u16(e+20)===raw.length)break;
  if(e<Math.max(0,raw.length-65557)||u16(e+4)!==0||u16(e+6)!==0) throw xlsxError();
  const n=u16(e+10);
  if(n>400)throw xlsxError();
  let at=u32(e+16), max=0;
  const entries=new Map();
  for(let i=0;i<n;i++){
    if(u32(at)!==0x02014b50||u16(at+8)&1)throw xlsxError();
    const length=u16(at+28);
    const name=utf.decode(raw.subarray(at+46,at+46+length));
    const size=u32(at+24), zipped=u32(at+20);
    max+=size;
    if(max>MAX_XML||entries.has(name))throw xlsxError();
    entries.set(name,{size,zipped,method:u16(at+10),offset:u32(at+42)});
    at+=46+length+u16(at+30)+u16(at+32);
  }
  async function get(name){
    const row=entries.get(name);
    if(!row)return '';
    const p=row.offset;
    if(u32(p)!==0x04034b50)throw xlsxError();
    const start=p+30+u16(p+26)+u16(p+28);
    if(start+row.zipped>raw.length)throw xlsxError();
    if(row.method===0){
      if(row.size!==row.zipped)throw xlsxError();
      return utf.decode(raw.subarray(start,start+row.zipped));
    }
    if(row.method!==8)throw xlsxError();
    const reader=new Blob([raw.subarray(start,start+row.zipped)]).stream()
      .pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const bytes=new Uint8Array(row.size);
    let used=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      if(used+value.byteLength>row.size){await reader.cancel();throw xlsxError();}
      bytes.set(value,used);used+=value.byteLength;
    }
    if(used!==row.size)throw xlsxError();
    return utf.decode(bytes);
  }
  const rel=await get('xl/_rels/workbook.xml.rels');
  const unprefix=xml=>xml.replace(/<(\/?)(?:x|ss):/g,'<$1');
  const workbook=unprefix(await get('xl/workbook.xml'));
  const sheets=[];
  for(const s of workbook.matchAll(/<sheet\b([^>]*?)\/?\s*>/g)){
    const id=xmlAttr(s[1],'r:id');
    const target=[...rel.matchAll(/<Relationship\b([^>]*?)\/?\s*>/g)].find(r=>xmlAttr(r[1],'Id')===id);
    const name=target?xmlAttr(target[1],'Target'):'';
    const part=name.startsWith('/')?name.slice(1):'xl/'+name;
    if(!/^xl\/worksheets\/[a-zA-Z0-9._-]+\.xml$/.test(part))throw xlsxError();
    sheets.push({part,name:xmlAttr(s[1],'name')});
  }
  if(!sheets.length||sheets.length>12)throw xlsxError();
  const sst=unprefix(await get('xl/sharedStrings.xml'));
  const strings=Array.from(sst.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g),r=>xmlText(r[1]));
  return await Promise.all(sheets.map(async sheet=>{
    const rows=sheetRows(unprefix(await get(sheet.part)),strings);
    Object.defineProperty(rows,'sheetName',{value:sheet.name});
    return rows;
  }));
}
function xmlAttr(attrs,name){
  const m=new RegExp('(?:^|\\s)'+name+'=(?:"([^"]*)"|\'([^\']*)\')').exec(attrs);
  return m?xmlDecode(m[1]??m[2]):'';
}
function xmlDecode(value){
  const basic={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
  return value.replace(/&(#x[\da-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g,(_,n)=>{
    if(!n.startsWith('#'))return basic[n];
    const value=n.startsWith('#x')?parseInt(n.slice(2),16):+n.slice(1);
    return value<=0x10ffff?String.fromCodePoint(value):'';
  });
}
function xmlText(xml){
  return Array.from(xml.matchAll(/<t(?:\s[^>]*?)?>([^<]*)<\/t>/g),m=>xmlDecode(m[1])).join('');
}
function sheetRows(xml,strings){
  const rows=[];
  for(const m of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)){
    const rowIndex=Number(xmlAttr(m[1],'r')||rows.length+1)-1;
    if(!Number.isInteger(rowIndex)||rowIndex<0||rowIndex>=30000)throw xlsxError();
    const cells=[];
    for(const c of (m[2]||'').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
      const address=xmlAttr(c[1],'r');
      const letters=address.match(/^[A-Z]+/)?.[0]||'';
      const index=letters?Array.from(letters).reduce((n,k)=>26*n+k.charCodeAt(0)-64,0)-1:cells.length;
      if(index<0||index>=60)throw xlsxError();
      const type=xmlAttr(c[1],'t'), body=c[2]||'';
      const val=/<v>([^<]*)<\/v>/.exec(body)?.[1];
      while(cells.length<index)cells.push(null);
      if(type==='inlineStr')cells[index]=xmlText(body);
      else if(type==='s'){
        if(!/^\d+$/.test(val||'')||strings[+val]===undefined)throw xlsxError();
        cells[index]=strings[+val];
      }else if(type==='str'||type==='d')cells[index]=val===undefined?null:xmlDecode(val);
      else if(type==='e')throw xlsxError();
      else cells[index]=val===undefined?null:{num:val};
    }
    while(rows.length<rowIndex)rows.push([]);
    rows[rowIndex]=cells;
  }
  return rows;
}
export async function readXlsx(raw){
  try{return await workbookBytes(raw);}
  catch(error){if(error instanceof InputError)throw error;throw xlsxError();}
}
