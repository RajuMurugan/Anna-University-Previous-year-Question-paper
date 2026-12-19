import { constants, createReadStream } from 'node:fs';
import { access, lstat, readdir, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Readable } from 'node:stream';
const run=promisify(execFile);
const MAX_PAGES=100, MAX_BYTES=35*1024*1024;
const cache=new Map();let cacheBytes=0, active=0;
class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
const fail=(s,m)=>{throw new HttpError(s,m)};
function integer(value,max=9999999){if(!/^[1-9]\d{0,6}$/.test(value||''))fail(400,'Invalid numeric identifier.');const n=Number(value);if(n>max)fail(400,'Identifier outside supported range.');return n;}
const nameFor=id=>'paper_'+String(id).padStart(4,'0')+'.pdf';
async function pdfDirectory(){
 const configured=process.env.PYQ_PDF_DIR;
 if(configured){
  if(!path.isAbsolute(configured))fail(503,'PDF directory configuration must be absolute.');
  try{const root=await realpath(configured);if(!(await stat(root)).isDirectory())throw Error();await access(root,constants.R_OK);return root;}catch{fail(503,'Private PDF folder is unavailable.');}
 }
 let dir=process.cwd();
 // The deployment working directory can move between release folders.
 // Search ancestors for the exact private directory name; never search public_html.
 for(let i=0;i<12;i++){
  const candidate=path.join(dir,'Private_Folder','anna-university-pyqs');
  try{const root=await realpath(candidate);if((await stat(root)).isDirectory()){await access(root,constants.R_OK);return root;}}catch{}
  const parent=path.dirname(dir);if(parent===dir)break;dir=parent;
 }
 fail(503,'Private PDF folder is unavailable. Configure PYQ_PDF_DIR on the server.');
}
async function locate(id){
 const root=await pdfDirectory(),file=path.join(root,nameFor(id));
 try{
  const info=await lstat(file);
  if(!info.isFile()||info.isSymbolicLink())fail(404,'Paper not available.');
  if(await realpath(file)!==file)fail(404,'Paper not available.');
  if(info.size>MAX_BYTES)fail(413,'Paper exceeds the preview limit.');
  return {file,info,key:file+':'+info.mtimeMs+':'+info.size};
 }catch(e){if(e instanceof HttpError)throw e;fail(404,'Paper not available.');}
}
function cached(key){const entry=cache.get(key);if(entry){cache.delete(key);cache.set(key,entry);return entry.value;}}
function put(key,value){
 const size=Buffer.isBuffer(value)?value.length:JSON.stringify(value).length;
 if(size>8*1024*1024)return value;
 if(cache.has(key)){cacheBytes-=cache.get(key).size;cache.delete(key);}
 cache.set(key,{value,size});cacheBytes+=size;
 while(cacheBytes>48*1024*1024||cache.size>250){const k=cache.keys().next().value;cacheBytes-=cache.get(k).size;cache.delete(k);}
 return value;
}
async function limited(fn){if(active>=4)fail(503,'Preview server is busy. Retry in a moment.');active++;try{return await fn()}finally{active--;}}
async function popplerInfo(file){
 const opts={timeout:15000,maxBuffer:256*1024,env:{...process.env,LC_ALL:'C'}};
 const {stdout:first}=await run(process.env.PYQ_PDFINFO_BIN||'pdfinfo',[file],opts);
 const count=Number(first.match(/^Pages:\s+(\d+)/m)?.[1]);
 if(!Number.isInteger(count)||count<1||count>MAX_PAGES)fail(422,'Unsupported number of PDF pages.');
 const {stdout}=await run(process.env.PYQ_PDFINFO_BIN||'pdfinfo',['-f','1','-l',String(count),file],opts);
 const pages=[];
 for(const m of stdout.matchAll(/^Page\s+(\d+)\s+size:\s+([\d.]+)\s+x\s+([\d.]+)\s+pts/gm))pages[Number(m[1])-1]={width:Number(m[2]),height:Number(m[3])};
 const rotations=new Map([...stdout.matchAll(/^Page\s+(\d+)\s+rot:\s+(-?\d+)/gm)].map(m=>[Number(m[1])-1,Number(m[2])]));
 const defaultSize=first.match(/^Page size:\s+([\d.]+)\s+x\s+([\d.]+)\s+pts/m);
 for(let i=0;i<count;i++){
  if(!pages[i])pages[i]={width:Number(defaultSize?.[1])||595,height:Number(defaultSize?.[2])||842};
  if(Math.abs(rotations.get(i)||0)%180===90)pages[i]={width:pages[i].height,height:pages[i].width};
 }
 return {pages};
}
async function popplerPage(file,page){
 const {stdout}=await run(process.env.PYQ_PDFTOPPM_BIN||'pdftoppm',['-f',String(page),'-l',String(page),'-scale-to','1800','-singlefile','-jpeg','-jpegopt','quality=85',file],{encoding:'buffer',maxBuffer:8*1024*1024,timeout:25000,env:{...process.env,LC_ALL:'C'}});
 if(stdout.length<4||stdout[0]!==255||stdout[1]!==216)throw Error('Invalid image');
 return stdout;
}
async function withEngine(mode,file,page){
 const engine=process.env.PYQ_RENDERER||'auto';
 if(!['auto','poppler','pdfjs'].includes(engine))fail(503,'Invalid preview engine setting.');
 if(engine!=='pdfjs'){
  try{return mode==='info'?await popplerInfo(file):await popplerPage(file,page);}
  catch(e){if(e.code!=='ENOENT'||engine==='poppler')throw e;}
 }
 // Optional npm-only renderer for managed Node hosting without Poppler.
 try{const {renderPdf}=await import('./pdfjs-renderer.mjs');return await renderPdf(mode,file,page,MAX_PAGES);}
 catch(e){if(e instanceof HttpError)throw e;console.error('[PYQ renderer]',e.code||e.name);fail(503,'Preview renderer unavailable or unable to read this paper. Contact the site administrator.');}
}
async function getInfo(f){
 const key=f.key+':info';const hit=cached(key);if(hit)return hit;
 try{return put(key,await limited(()=>withEngine('info',f.file)));}catch(e){if(e instanceof HttpError)throw e;if(e.code==='ENOENT')fail(503,'PDF preview renderer is not installed.');fail(422,'This PDF could not be read.');}
}
async function getPage(f,n){
 const data=await getInfo(f);if(n>data.pages.length)fail(404,'Page not found.');
 const key=f.key+':page:'+n;const hit=cached(key);if(hit)return hit;
 try{return put(key,await limited(()=>withEngine('page',f.file,n)));}catch(e){if(e instanceof HttpError)throw e;fail(422,'This page could not be rendered.');}
}
function cors(request){
 const origin=request.headers.get('origin');
 const allowed=(process.env.PYQ_ALLOWED_ORIGINS||'https://rajumurugan.github.io,https://study2success.com,https://www.study2success.com').split(',').map(x=>x.trim());
 const headers={'Vary':'Origin','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'};
 if(origin&&(allowed.includes(origin)||origin===new URL(request.url).origin)){headers['Access-Control-Allow-Origin']=origin;headers['Access-Control-Allow-Methods']='GET, OPTIONS';headers['Access-Control-Allow-Headers']='Content-Type';}
 return headers;
}
// Auth must return strict true only after verifying a real account session.
// No cookie existence check, client-side flags, query tokens or demo bypass.
export async function handlePyqRequest(request,{isAuthenticated=async()=>false}={}){
 const headers=cors(request),url=new URL(request.url),action=url.pathname.split('/').filter(Boolean).at(-1);
 const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
 try{
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='GET')return json({error:'Method not allowed.'},405);
  if(action==='available'){
   const root=await pdfDirectory();const files=await readdir(root,{withFileTypes:true});
   const ids=files.filter(f=>f.isFile()&&!f.isSymbolicLink()&&/^paper_\d{4,7}\.pdf$/.test(f.name)).flatMap(f=>{const id=Number(f.name.match(/\d+/)[0]);return id>0&&f.name===nameFor(id)?[id]:[];});
   return json({ids:[...new Set(ids)].sort((a,b)=>a-b)});
  }
  if(!['info','page','download'].includes(action))return json({error:'Not found.'},404);
  // Cross-site frontend uses image previews only. Original bytes are same-site
  // navigations to the authenticated download route, never a CORS endpoint.
  if(action==='download'){
   if(await isAuthenticated(request)!==true)return json({error:'Sign in to your Study2Success account first. If already signed in, contact the site administrator.'},401);
   delete headers['Access-Control-Allow-Origin'];
   delete headers['Access-Control-Allow-Methods'];
   delete headers['Access-Control-Allow-Headers'];
  }
  const id=integer(url.searchParams.get('id')),f=await locate(id);
  if(action==='info')return json(await getInfo(f));
  if(action==='page'){
   const n=integer(url.searchParams.get('page'),MAX_PAGES),image=await getPage(f,n);
   return new Response(new Uint8Array(image),{headers:{...headers,'Content-Type':'image/jpeg','Content-Length':String(image.length),'Cache-Control':'public, max-age=300'}});
  }
  return new Response(Readable.toWeb(createReadStream(f.file)),{headers:{...headers,'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="'+nameFor(id)+'"','Content-Length':String(f.info.size)}});
 }catch(e){if(e instanceof HttpError)return json({error:e.message},e.status);console.error('[PYQ API]',e.code||e.name);return json({error:'The PDF service encountered an error.'},500);}
}
