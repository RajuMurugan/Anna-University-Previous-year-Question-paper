import { test } from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,mkdir,symlink,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {handlePyqRequest} from '../backend/pyq-api.mjs';
// Generate a tiny original test PDF; this is not a question paper.
function samplePdf(){
 const content='BT /F1 24 Tf 40 150 Td (Preview API test) Tj ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 2 /Kids [3 0 R 6 0 R] >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 300] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>'];
 let file='%PDF-1.4\n';const offsets=[0];
 objects.forEach((o,i)=>{offsets.push(Buffer.byteLength(file));file+=(i+1)+' 0 obj\n'+o+'\nendobj\n'});
 const xref=Buffer.byteLength(file);file+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Buffer.from(file);
}
test('private collection, actual availability, two-page raster preview, CORS and fail-closed download',async()=>{
 const temp=await mkdtemp(path.join(os.tmpdir(),'pyq-test-'));
 const old=process.env.PYQ_PDF_DIR;process.env.PYQ_PDF_DIR=temp;
 const bytes=samplePdf();await writeFile(path.join(temp,'paper_0001.pdf'),bytes);
 await writeFile(path.join(temp,'secrets.txt'),'not public');
 await symlink(path.join(temp,'paper_0001.pdf'),path.join(temp,'paper_0002.pdf'));
 await mkdir(path.join(temp,'paper_0003.pdf'));
 const request=(action,query='',origin='https://rajumurugan.github.io',options={})=>handlePyqRequest(new Request('https://study2success.com/api/pyqs/'+action+query,{headers:{origin}}),options);
 try{
  const available=await request('available');assert.equal(available.status,200);assert.deepEqual(await available.json(),{ids:[1]});assert.equal(available.headers.get('access-control-allow-origin'),'https://rajumurugan.github.io');
  assert.equal((await request('available','','https://untrusted.example')).headers.get('access-control-allow-origin'),null);
  assert.equal((await request('info','?id=../../secrets.txt')).status,400);
  assert.equal((await request('info','?id=2')).status,404);
  assert.equal((await request('info','?id=99')).status,404);
  const info=await request('info','?id=1');assert.equal(info.status,200,await info.clone().text());assert.deepEqual((await info.json()).pages,[{width:300,height:400},{width:400,height:300}]);
  for(const p of [1,2]){
   const image=await request('page','?id=1&page='+p);assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/jpeg');const jpg=Buffer.from(await image.arrayBuffer());assert.equal(jpg[0],255);assert.equal(jpg[1],216);assert.ok(jpg.length>1000);assert.notDeepEqual(jpg,bytes);
  }
  assert.equal((await request('page','?id=1&page=3')).status,404);
  assert.equal((await request('download','?id=1')).status,401);
  assert.equal((await request('download','?id=1&loggedIn=true')).status,401);
  const permitted=await request('download','?id=1','https://study2success.com',{isAuthenticated:async()=>true});
  assert.equal(permitted.status,200);assert.match(permitted.headers.get('content-disposition'),/attachment/);assert.equal(permitted.headers.get('access-control-allow-origin'),null);assert.deepEqual(Buffer.from(await permitted.arrayBuffer()),bytes);
  process.env.PYQ_PDF_DIR=path.join(temp,'missing');assert.equal((await request('available')).status,503);
 }finally{if(old===undefined)delete process.env.PYQ_PDF_DIR;else process.env.PYQ_PDF_DIR=old;await rm(temp,{recursive:true,force:true});}
});
