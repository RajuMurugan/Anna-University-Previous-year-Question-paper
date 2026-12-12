const $ = id => document.getElementById(id);
const viewport = $('viewport');
let pdf, page = 1, zoom = 1, sheets = [], generation = 0;
let running = false, ready = false, frame = 0;
$('login').onclick = () => $('dialog').showModal();

function controls() {
  if (document.activeElement !== $('page')) $('page').value = page;
  $('total').textContent = '/ ' + pdf.numPages;
  $('zoom').textContent = Math.round(zoom * 100) + '%';
  $('prev').disabled = page === 1;
  $('next').disabled = page === pdf.numPages;
}
function topOf(s) {
  return s.el.getBoundingClientRect().top - viewport.getBoundingClientRect().top + viewport.scrollTop;
}
function currentPage() {
  const y = viewport.scrollTop + Math.min(100, viewport.clientHeight / 3);
  let n = 1;
  for (const s of sheets) { if (topOf(s) <= y) n = s.n; else break; }
  return n;
}
function go(n) {
  if (!ready) return;
  page = Math.max(1, Math.min(pdf.numPages, Math.round(n) || 1));
  viewport.scrollTop = topOf(sheets[page - 1]) - 8;
  $('page').value = page;
  controls(); schedule();
}
function schedule() {
  if (!ready || frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0; page = currentPage(); controls(); renderNearby();
  });
}
function layout() {
  const anchor = sheets[page - 1];
  const fraction = anchor ? Math.max(0, (viewport.scrollTop - topOf(anchor)) / anchor.el.offsetHeight) : 0;
  generation++;
  const css = getComputedStyle(viewport);
  const width = viewport.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - 2;
  for (const s of sheets) {
    if (s.task) s.task.cancel();
    s.rendered = -1; s.failed = -1;
    s.scale = Math.max(.2, Math.min(1.5, width / s.base.width)) * zoom;
    const v = s.pdfPage.getViewport({scale:s.scale});
    s.placeholder.style.width = Math.ceil(v.width) + 'px';
    s.placeholder.style.height = Math.ceil(v.height) + 'px';
    s.placeholder.textContent = 'Loading page ' + s.n + '…';
    s.el.style.width = Math.ceil(v.width) + 'px';
  }
  if (anchor) viewport.scrollTop = topOf(anchor) + fraction * anchor.el.offsetHeight - 8;
  controls(); schedule();
}
// Render only visible pages and nearby pages, one at a time.
async function renderNearby() {
  if (running || !ready) return;
  running = true;
  try {
    while (true) {
      const start = viewport.scrollTop, end = start + viewport.clientHeight;
      const nearby = sheets.filter(s => topOf(s) < end + 700 && topOf(s) + s.el.offsetHeight > start - 700);
      const s = nearby.filter(s => s.rendered !== generation && s.failed !== generation)
        .sort((a,b) => Math.abs(a.n-page)-Math.abs(b.n-page))[0];
      if (!s) break;
      const token = generation;
      const v = s.pdfPage.getViewport({scale:s.scale});
      const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(8000000 / (v.width*v.height)));
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(v.width*ratio); canvas.height = Math.ceil(v.height*ratio);
      canvas.style.width = '100%'; canvas.style.height = '100%';
      canvas.setAttribute('aria-label', 'Question paper page ' + s.n);
      try {
        s.task = s.pdfPage.render({canvasContext:canvas.getContext('2d'),viewport:v,transform:[ratio,0,0,ratio,0,0]});
        await s.task.promise;
        if (token === generation) { s.placeholder.replaceChildren(canvas); s.rendered = token; }
      } catch(e) {
        if (token === generation && e.name !== 'RenderingCancelledException') {
          s.failed = token; s.placeholder.textContent = 'Unable to render page ' + s.n + '. Change zoom to retry.';
        }
      } finally { s.task = null; }
    }
  } finally { running = false; }
}
async function init() {
  const id = Number(new URLSearchParams(location.search).get('id'));
  const [papers, ids] = await Promise.all(['papers.json','available.json'].map(async x => {
    const r = await fetch(x); if (!r.ok) throw Error('Database unavailable'); return r.json();
  }));
  const p = papers.find(x => x.id === id);
  if (!p || !ids.includes(id)) throw Error('This paper is not available in the test collection.');
  $('title').textContent = p.code + ' — ' + p.name;
  $('status').textContent = p.period + ' · ' + p.department + ' · Semester ' + p.semester;
  const lib = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
  pdf = await lib.getDocument({url:'./pdfs/paper_'+String(id).padStart(4,'0')+'.pdf',isEvalSupported:false}).promise;
  for (let n=1; n<=pdf.numPages; n++) {
    const pdfPage = await pdf.getPage(n);
    const el = document.createElement('article'); el.className = 'pdf-sheet';
    const placeholder = document.createElement('div'); placeholder.className = 'page-placeholder';
    const footer = document.createElement('div'); footer.className = 'paper-footer';
    footer.innerHTML = '<strong>Study2Success.com</strong><small>Provided for educational reference</small><div class="page-label">Page '+n+' of '+pdf.numPages+'</div>';
    el.append(placeholder,footer); viewport.append(el);
    sheets.push({n,el,placeholder,pdfPage,base:pdfPage.getViewport({scale:1}),rendered:-1,failed:-1});
  }
  $('reader').hidden = false; $('page').max = pdf.numPages; ready = true;
  $('prev').onclick = () => go(page-1); $('next').onclick = () => go(page+1);
  $('page').onchange = () => go(Number($('page').value));
  $('minus').onclick = () => {zoom=Math.max(.5,zoom-.25);layout();};
  $('plus').onclick = () => {zoom=Math.min(3,zoom+.25);layout();};
  $('fit').onclick = () => {zoom=1;layout();};
  $('full').onclick = async () => {try {if(document.fullscreenElement) await document.exitFullscreen(); else await $('reader').requestFullscreen();} catch { $('status').textContent='Full screen unavailable on this device.'; }};
  viewport.addEventListener('scroll',schedule,{passive:true});
  let timer; const resize=()=>{clearTimeout(timer);timer=setTimeout(layout,150);};
  window.addEventListener('resize',resize); document.addEventListener('fullscreenchange',resize);
  layout();
}
init().catch(e => {$('status').textContent=e.message+' Check the PDF files and internet connection.';});
