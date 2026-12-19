import http from 'node:http';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Readable} from 'node:stream';
import {handlePyqRequest} from './backend/pyq-api.mjs';
import {isAuthenticated} from './backend/auth.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const assets=new Set(['index.html','style.css','script.js','config.js','papers.json','available.json','viewer.html','viewer.css','viewer.js']);
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/api/pyqs/')){
   const request=new Request(url,{method:req.method,headers:req.headers});
   const response=await handlePyqRequest(request,{isAuthenticated});res.writeHead(response.status,Object.fromEntries(response.headers));
   if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end();return;
  }
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
  const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(!assets.has(file)){res.writeHead(404).end('Not found');return;}
  const target=path.join(root,file),info=await stat(target);
  res.writeHead(200,{'Content-Type':types[path.extname(file)],'Content-Length':info.size,'X-Content-Type-Options':'nosniff'});
  if(req.method==='HEAD')res.end();else createReadStream(target).pipe(res);
 }catch{if(!res.headersSent)res.writeHead(500);res.end('Server error');}
});
const port=Number(process.env.PORT||8080);
server.listen(port,process.env.HOST||'0.0.0.0',()=>console.log('PYQ preview server listening on port '+port));
