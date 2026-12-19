// Optional Node-only fallback for hosting plans without Poppler.
// Requires the pdfjs-dist and @napi-rs/canvas packages in the app.
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
export async function renderPdf(mode,file,n,maxPages){
 const req=createRequire(path.join(process.cwd(),'package.json'));
 const base=path.dirname(req.resolve('pdfjs-dist/package.json'));
 const native=await import('@napi-rs/canvas');
 globalThis.DOMMatrix ??= native.DOMMatrix;
 globalThis.ImageData ??= native.ImageData;
 globalThis.Path2D ??= native.Path2D;
 const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
 const task=getDocument({
  data:new Uint8Array(await readFile(file)),
  cMapUrl:path.join(base,'cmaps')+path.sep,cMapPacked:true,
  standardFontDataUrl:path.join(base,'standard_fonts')+path.sep,
  wasmUrl:path.join(base,'wasm')+path.sep,
  isEvalSupported:false,enableScripting:false,disableFontFace:true,
  maxImageSize:16000000
 });
 try{
  const doc=await task.promise;
  if(doc.numPages<1||doc.numPages>maxPages)throw Error('Unsupported page count');
  if(mode==='info'){
   const pages=[];
   for(let i=1;i<=doc.numPages;i++){
    const page=await doc.getPage(i),v=page.getViewport({scale:1});
    pages.push({width:v.width,height:v.height});page.cleanup();
   }
   return {pages};
  }
  const page=await doc.getPage(n),baseView=page.getViewport({scale:1}),viewport=page.getViewport({scale:1800/Math.max(baseView.width,baseView.height)});
  const canvas=native.createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height)),ctx=canvas.getContext('2d');
  await page.render({canvas,canvasContext:ctx,viewport,background:'white'}).promise;
  const buf=canvas.toBuffer('image/jpeg');
  page.cleanup();return buf;
 }finally{await task.destroy();}
}
