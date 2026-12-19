const $=id=>document.getElementById(id);
const id=Number(new URLSearchParams(location.search).get('id')), viewport=$('viewport');
let sheets=[],page=1,zoom=1, observer, ready=false, frame=0;
$('login').onclick=()=>$('dialog').showModal();
$('signIn').onclick=()=>window.open(PYQ_CONFIG.loginUrl,'_blank','noopener,noreferrer');
$('download').onclick=()=>window.open(pyqUrl('download',{id}),'_blank','noopener,noreferrer');
$('cancel').onclick=()=>$('dialog').close();
function top(s){return s.el.getBoundingClientRect().top-viewport.getBoundingClientRect().top+viewport.scrollTop;}
function controls(){
 if(document.activeElement!==$('page'))$('page').value=page;
 $('total').textContent='/ '+sheets.length;$('zoom').textContent=Math.round(zoom*100)+'%';
 $('prev').disabled=page===1;$('next').disabled=page===sheets.length;
}
function go(n){if(!ready)return;page=Math.max(1,Math.min(sheets.length,Math.round(n)||1));viewport.scrollTop=top(sheets[page-1])-8;$('page').value=page;controls();}
function layout(){
 if(!ready)return;
 const anchor=sheets[page-1], fraction=Math.max(0,(viewport.scrollTop-top(anchor))/anchor.el.offsetHeight);
 const css=getComputedStyle(viewport),width=Math.max(100,viewport.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)-4);
 for(const s of sheets){const w=Math.round(Math.min(width,900)*zoom);s.el.style.width=w+'px';s.placeholder.style.aspectRatio=s.width+' / '+s.height;}
 viewport.scrollTop=top(anchor)+fraction*anchor.el.offsetHeight-8;controls();
}
function scroll(){if(frame||!ready)return;frame=requestAnimationFrame(()=>{frame=0;const y=viewport.scrollTop+Math.min(100,viewport.clientHeight/3);page=1;for(const s of sheets){if(top(s)<=y)page=s.n;else break;}controls();});}
function load(s){
 if(s.loading||s.loaded)return;s.loading=true;
 const img=new Image();img.alt='Question paper page '+s.n;img.decoding='async';
 img.onload=()=>{s.loading=false;s.loaded=true;s.placeholder.replaceChildren(img);};
 img.onerror=()=>{s.loading=false;const b=document.createElement('button');b.textContent='Retry page '+s.n;b.onclick=()=>{s.placeholder.textContent='Loading page…';load(s);};s.placeholder.replaceChildren(b);};
 img.src=pyqUrl('page',{id,page:s.n});
}
async function init(){
 if(!Number.isSafeInteger(id)||id<1)throw Error('Invalid paper ID.');
 $('login').disabled=true;
 const r=await fetch('./papers.json');if(!r.ok)throw Error('Database unavailable');
 const papers=await r.json(),p=papers.find(x=>x.id===id);if(!p)throw Error('Paper not in the catalog.');
 $('title').textContent=p.code+' — '+p.name;$('status').textContent='Loading private PDF preview…';
 const data=await (await pyqFetch('info',{id})).json();
 if(!Array.isArray(data.pages)||!data.pages.length)throw Error('Invalid page information.');
 for(const [i,dim] of data.pages.entries()){
  const n=i+1,el=document.createElement('article'),placeholder=document.createElement('div'),footer=document.createElement('div');
  el.className='pdf-sheet';placeholder.className='page-placeholder';placeholder.textContent='Loading page '+n+'…';
  footer.className='paper-footer';footer.innerHTML='<strong>Study2Success.com</strong><small>Provided for educational reference</small><div class="page-label">Page '+n+' of '+data.pages.length+'</div>';
  el.append(placeholder,footer);viewport.append(el);sheets.push({n,el,placeholder,width:dim.width,height:dim.height,loading:false,loaded:false});
 }
 $('status').textContent=p.period+' · '+p.department+' · Semester '+p.semester;
 $('reader').hidden=false;$('page').max=sheets.length;$('login').disabled=false;ready=true;
 layout();
 observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){const s=sheets.find(x=>x.el===e.target);if(s)load(s);}}, {root:viewport,rootMargin:'500px 0px'});
 sheets.forEach(s=>observer.observe(s.el));
 $('prev').onclick=()=>go(page-1);$('next').onclick=()=>go(page+1);$('page').onchange=()=>go(Number($('page').value));
 $('minus').onclick=()=>{zoom=Math.max(.5,zoom-.25);layout()};$('plus').onclick=()=>{zoom=Math.min(3,zoom+.25);layout()};$('fit').onclick=()=>{zoom=1;layout()};
 $('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('reader').requestFullscreen()}catch{$('status').textContent='Full screen unavailable on this device.'}};
 viewport.addEventListener('scroll',scroll,{passive:true});let timer;const resize=()=>{clearTimeout(timer);timer=setTimeout(layout,120)};window.addEventListener('resize',resize);document.addEventListener('fullscreenchange',resize);
}
init().catch(e=>{$('status').textContent=e.message+' Please try again later.';$('login').disabled=true;});
