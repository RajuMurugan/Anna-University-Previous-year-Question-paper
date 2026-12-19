'use strict';
const $=id=>document.getElementById(id);
let papers=[],page=1, available=new Set(), connected=false;
const size=24,keys=['department','semester','year','session'];
const year=p=>p.period.split('-').at(-1),session=p=>p.period.split('-')[0];
const sessionLabel=s=>({AM:'April / May',ND:'November / December'}[s]||s);
function node(tag,value,cls){const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n}
function options(id,values,label){$(id).replaceChildren(new Option('All '+label,''),...values.map(v=>new Option(id==='session'?sessionLabel(v):v,v)))}
function login(p){
 const body=$('modalbody');body.replaceChildren(node('h2','Student login'),node('p','Sign in to your Study2Success account before downloading the original PDF.'));
 const sign=node('button','Sign in');sign.onclick=()=>window.open(PYQ_CONFIG.loginUrl,'_blank','noopener,noreferrer');body.append(sign);
 if(p){body.append(node('p',p.code+' · '+p.name));const download=node('button','Continue to download','outline');download.onclick=()=>window.open(pyqUrl('download',{id:p.id}),'_blank','noopener,noreferrer');body.append(download);}
 if(!$('modal').open)$('modal').showModal();
}
function render(){
 const q=$('search').value.trim().toLowerCase().split(/\s+/);
 let list=papers.filter(p=>(!$('department').value||p.department===$('department').value)&&(!$('semester').value||p.semester===$('semester').value)&&(!$('year').value||year(p)===$('year').value)&&(!$('session').value||session(p)===$('session').value)&&q.every(t=>(p.code+' '+p.name).toLowerCase().includes(t)));
 list.sort((a,b)=>$('sort').value==='name'?a.name.localeCompare(b.name):$('sort').value==='old'?Number(year(a))-Number(year(b)):Number(year(b))-Number(year(a)));
 const pages=Math.max(1,Math.ceil(list.length/size));page=Math.min(page,pages);
 $('count').textContent=list.length.toLocaleString()+' question papers';$('page').textContent='Page '+page+' of '+pages;
 $('prev').disabled=page===1;$('next').disabled=page===pages;$('results').replaceChildren();
 if(!list.length)$('results').append(node('p','No matching question papers. Try resetting the filters.'));
 for(const p of list.slice((page-1)*size,page*size)){
  const card=node('article','','paper');card.append(node('div',p.code,'code'),node('h3',p.name),node('div',p.department+' · Semester '+p.semester,'meta'),node('div',sessionLabel(session(p))+' '+year(p),'meta'));
  const actions=node('div','','actions'),view=node('button','View paper'),download=node('button','Login to download','outline');
  const enabled=connected&&available.has(p.id);
  view.disabled=download.disabled=!enabled;if(!enabled)view.textContent=connected?'PDF not uploaded':'PDF status unavailable';
  view.onclick=()=>{location.href='./viewer.html?id='+encodeURIComponent(p.id)};download.onclick=()=>login(p);actions.append(view,download);card.append(actions);$('results').append(card);
 }
}
function reset(){page=1;render()}
$('login').onclick=()=>login();$('close').onclick=()=>$('modal').close();
$('reset').onclick=()=>{keys.forEach(k=>$(k).value='');$('search').value='';$('sort').value='new';reset()};
$('prev').onclick=()=>{page--;render();$('count').scrollIntoView({block:'start'})};
$('next').onclick=()=>{page++;render();$('count').scrollIntoView({block:'start'})};
keys.concat('sort').forEach(k=>$(k).onchange=reset);$('search').oninput=reset;
async function refresh(){
 $('connection').textContent='Checking private PDF collection…';
 try{
  const data=await (await pyqFetch('available')).json();
  if(!Array.isArray(data.ids))throw Error('Invalid availability response');
  available=new Set(data.ids);connected=true;
  const count=papers.filter(p=>available.has(p.id)).length;
  $('connection').textContent=count.toLocaleString()+(count===1?' PDF available':' PDFs available')+' from the private collection.';
 }catch(e){
  connected=false;$('connection').textContent='PDF service unavailable. '+e.message+' ';
  const retry=node('button','Retry','outline');retry.onclick=refresh;$('connection').append(retry);
 }
 render();
}
(async()=>{
 try{
  const r=await fetch('./papers.json');if(!r.ok)throw Error('Database unavailable');papers=await r.json();
  const unique=(fn,cmp)=>[...new Set(papers.map(fn))].sort(cmp);
  options('department',unique(p=>p.department),'departments');options('semester',unique(p=>p.semester,(a,b)=>Number(a)-Number(b)),'semesters');options('year',unique(year,(a,b)=>Number(b)-Number(a)),'years');options('session',unique(session),'sessions');
  $('stats').textContent=papers.length.toLocaleString()+' papers · '+unique(p=>p.department).length+' departments · '+unique(year).at(0)+'–'+unique(year).at(-1);
  render();await refresh();
 }catch{$('stats').textContent='Database could not load. Open through GitHub Pages or a local HTTP server.';$('connection').textContent='Unable to load the catalog.'}
})();
