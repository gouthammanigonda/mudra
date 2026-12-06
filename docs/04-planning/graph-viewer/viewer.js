'use strict';
const $ = id => document.getElementById(id);
const colors={plan:'#e2e8f0',phase:'#93c5fd',work_package:'#67e8f9',document:'#a5b4fc',feature:'#86efac',requirement:'#fde68a',screen:'#d8b4fe',flow:'#5eead4',decision:'#cbd5e1',task:'#f9a8d4',test:'#bef264'};
const edgeColors={contains:'#64748b',depends_on:'#fbbf24',specifies:'#86efac',relates_to:'#475569',implements:'#93c5fd',verifies:'#d8b4fe',governs:'#f9a8d4'};
let statusById={},focusMode=false,groupMode=false,graph,cy,byId,selected=null,expanded=new Set(['PLAN-000']),revision='main';
function el(tag,text){const e=document.createElement(tag);e.textContent=text;return e;}
function addOptions(id,values){for(const v of values){const o=el('option',v);o.value=v;$(id).append(o);}}
function neighborhood(ids,edges,depth){const seen=new Set(ids);for(let i=0;i<depth;i++){const previous=new Set(seen);for(const e of edges){if(previous.has(e.from))seen.add(e.to);if(previous.has(e.to))seen.add(e.from);}}return seen;}
function projection(){
 const view=$('view').value,type=$('type').value,edge=$('edge').value;
 let ids=new Set(),edges=graph.edges;
 if(view==='overview'||view==='contains'){
  edges=edges.filter(e=>e.type==='contains');ids.add('PLAN-000');
  let change=true;while(change){let size=ids.size;for(const e of edges)if(ids.has(e.from)&&expanded.has(e.from))ids.add(e.to);change=size!==ids.size;}
 }else if(view==='depends_on'){
  ids=new Set(graph.nodes.filter(n=>['phase','work_package'].includes(n.type)).map(n=>n.id));
  if(selected){ids=neighborhood([selected],edges.filter(e=>e.type==='depends_on'),Number($('depth').value));}
  edges=edges.filter(e=>e.type==='depends_on');
 }else if(view==='impact'){
  edges=edges.filter(e=>edge==='all'||e.type===edge);
  ids=neighborhood([selected||'PLAN-000'],edges,Number($('depth').value));
 }else if(view==='product'){
  ids=new Set(graph.nodes.filter(n=>['requirement','feature','screen','flow'].includes(n.type)).map(n=>n.id));
  if(selected)ids=neighborhood([selected],edges,1);
  else edges=edges.filter(e=>e.type==='specifies');
 }else if(view==='architecture'){
  ids=new Set(graph.nodes.filter(n=>n.type==='document'&&Number(n.id.split('-')[1])>=13).map(n=>n.id));
  if(selected)ids=neighborhood([selected],edges,1);
  else edges=edges.filter(e=>e.type==='depends_on');
 }else ids=new Set(graph.nodes.map(n=>n.id));
 if(edge!=='all')edges=edges.filter(e=>e.type===edge);
 if(type!=='all'){const keep=new Set([...ids].filter(id=>byId.get(id)?.type===type));if(selected)keep.add(selected);const neighbors=neighborhood(keep,edges.filter(e=>ids.has(e.from)&&ids.has(e.to)),1);ids=neighbors;}
 edges=edges.filter(e=>ids.has(e.from)&&ids.has(e.to));
 return {nodes:graph.nodes.filter(n=>ids.has(n.id)),edges};
}
function ancestors(id){const result=[];while(id){result.unshift(id);id=graph.edges.find(e=>e.type==='contains'&&e.to===id)?.from;}return result;}
function domain(id){return ancestors(id).find(x=>x.startsWith('PHASE-'))||'PLAN-000';}
function branch(id,open){if(!id)return;const ids=[id];for(let i=0;i<ids.length;i++)for(const e of graph.edges)if(e.type==='contains'&&e.from===ids[i])ids.push(e.to);for(const n of ids)open?expanded.add(n):expanded.delete(n);expanded.add('PLAN-000');render();}
function crumbs(){const b=$('breadcrumbs');b.replaceChildren();for(const id of ancestors(selected||'PLAN-000')){const a=el('button',id);a.onclick=()=>choose(id,true);b.append(a);}}
function highlight(){if(!cy)return;cy.elements().removeClass('dim incoming outgoing');$('graph').dataset.highlighted='0';if(!focusMode||!selected)return;const n=cy.getElementById(selected);if(!n.length)return;const d=$('direction').value;const es=n.connectedEdges().filter(e=>d==='both'||(d==='out'?e.source().id()===selected:e.target().id()===selected));const keep=n.union(es).union(es.connectedNodes());cy.elements().difference(keep).addClass('dim');es.forEach(e=>e.addClass(e.source().id()===selected?'outgoing':'incoming'));$('graph').dataset.highlighted=String(es.length);}
function drawMini(){if(!cy)return;const c=$('minimap'),ctx=c.getContext('2d'),bb=cy.elements().boundingBox();ctx.clearRect(0,0,c.width,c.height);if(!cy.nodes().length)return;const s=Math.min((c.width-16)/Math.max(bb.w,1),(c.height-16)/Math.max(bb.h,1));const ox=8-bb.x1*s,oy=8-bb.y1*s;ctx.strokeStyle='#697786';ctx.lineWidth=.6;cy.edges().forEach(e=>{const a=e.source().position(),b=e.target().position();ctx.beginPath();ctx.moveTo(a.x*s+ox,a.y*s+oy);ctx.lineTo(b.x*s+ox,b.y*s+oy);ctx.stroke();});cy.nodes().forEach(n=>{const p=n.position();ctx.fillStyle=n.data('color');ctx.fillRect(p.x*s+ox-2,p.y*s+oy-2,4,4);});const z=cy.zoom(),p=cy.pan();c.dataset.pan=JSON.stringify(p);ctx.strokeStyle='#58a6ff';ctx.lineWidth=1.5;ctx.strokeRect(-p.x/z*s+ox,-p.y/z*s+oy,cy.width()/z*s,cy.height()/z*s);c.onclick=e=>{const r=c.getBoundingClientRect(),x=(e.clientX-r.left)*c.width/r.width,y=(e.clientY-r.top)*c.height/r.height;cy.pan({x:cy.width()/2-(x-ox)/s*z,y:cy.height()/2-(y-oy)/s*z});};}
function applyTheme(){const light=$('theme').value==='light'||($('theme').value==='system'&&matchMedia('(prefers-color-scheme: light)').matches);document.body.dataset.theme=light?'light':'graphite';if(cy){cy.style().selector('node').style({'background-color':light?'#e7f0fa':'#202b39',color:light?'#24292f':'#e6edf3'}).selector('node:selected').style({'background-color':light?'#b9dcff':'#25466a'}).update();drawMini();}}
function renderGroups(){const host=$('groups');host.replaceChildren();if(!groupMode)return;for(const id of [...new Set(cy.nodes().map(n=>n.data('domain')))].sort()){const b=el('button',byId.get(id)?.title||id);b.onclick=()=>{const nodes=cy.nodes().filter(n=>n.data('domain')===id);cy.fit(nodes,40);};host.append(b);}}
function render(){
 const p=projection(),view=$('view').value;
 cy.elements().remove();cy.add(p.nodes.map(n=>({data:{...n,label:n.id+'\n'+n.title,color:colors[n.type]||'#cbd5e1',status:statusById[n.id]||'Unknown',domain:domain(n.id)}})));
 cy.add(p.edges.map((e,i)=>({data:{id:'edge-'+i,source:e.from,target:e.to,kind:e.type,color:edgeColors[e.type]||'#64748b'}})));
 const tree=view==='overview'||view==='contains'||view==='depends_on';
 let layout=tree?{name:'breadthfirst',directed:true,spacingFactor:1.85,roots:view==='depends_on'?undefined:['PLAN-000'],padding:30,animate:false}:{name:'cose',idealEdgeLength:190,nodeRepulsion:18000,nodeOverlap:35,componentSpacing:140,padding:50,animate:false,randomize:true,numIter:600};
 const mode=$('layout').value;$('graph').dataset.layout=mode;$('graph').dataset.grouped=String(groupMode);if(mode==='vertical'||mode==='horizontal')layout={name:'breadthfirst',directed:true,spacingFactor:1.9,padding:30,animate:false};if(mode==='radial')layout={name:'concentric',concentric:n=>n.degree(),levelWidth:()=>2,minNodeSpacing:75,padding:30,animate:false};if(mode==='network')layout={name:'cose',idealEdgeLength:190,nodeRepulsion:18000,componentSpacing:140,animate:false,randomize:true};if(groupMode){const groups=[...new Set(p.nodes.map(n=>domain(n.id)))].sort();const counts={};layout={name:'preset',positions:n=>{const d=n.data('domain'),i=counts[d]||0;counts[d]=i+1;return {x:groups.indexOf(d)*800+(i%3)*220,y:Math.floor(i/3)*120};},animate:false};}cy.layout(layout).run();if(mode==='horizontal'&&!groupMode)cy.nodes().forEach(n=>{const p=n.position();n.position({x:p.y,y:p.x});});cy.fit(undefined,30);if(selected)cy.getElementById(selected).select();
 $('graph').dataset.nodes=String(cy.nodes().length);$('graph').dataset.edges=String(cy.edges().length);
 $('summary').textContent=p.nodes.length+' / '+graph.nodes.length+' nodes · '+p.edges.length+' / '+graph.edges.length+' edges · '+revision.slice(0,12);
 records();inspect();crumbs();highlight();applyTheme();drawMini();renderGroups();
}
function records(){const q=$('search').value.trim().toLowerCase(),list=$('records');list.replaceChildren();for(const n of graph.nodes.filter(n=>!q||(n.id+' '+n.title).toLowerCase().includes(q))){const item=el('div','');item.setAttribute('role','listitem');const b=el('button',n.id+' — '+n.title);b.setAttribute('aria-pressed',String(n.id===selected));b.onclick=()=>choose(n.id,true);item.append(b);list.append(item);}}
function choose(id,fromList=false){selected=id;const view=$('view').value;if(view==='overview'||view==='contains'){if(fromList){let current=id;while(current){expanded.add(current);current=graph.edges.find(e=>e.type==='contains'&&e.to===current)?.from;}}else if(id!=='PLAN-000') expanded.has(id)?expanded.delete(id):expanded.add(id);}render();}
function inspect(){const box=$('detail');box.replaceChildren();if(!selected){box.textContent='Select a record to inspect incoming and outgoing relationships.';return;}const n=byId.get(selected);box.append(el('strong',n.id+' — '+n.title));box.append(el('p','Recorded status: '+(statusById[n.id]||'Unknown')));const a=el('a','Open canonical source');a.href='https://github.com/gouthammanigonda/mudra/blob/'+encodeURIComponent(revision)+'/'+n.path.split('/').map(encodeURIComponent).join('/')+(n.anchor?'#'+encodeURIComponent(n.anchor):'');box.append(a);const focus=el('button','Explore connected records');focus.onclick=()=>{$('view').value='impact';render();};box.append(focus);for(const e of graph.edges.filter(e=>e.from===selected||e.to===selected)){const id=e.from===selected?e.to:e.from,b=el('button',(e.from===selected?'→ ':'← ')+e.type+' · '+id+' — '+byId.get(id).title);b.onclick=()=>choose(id,true);box.append(b);}}
async function init(){try{
 if(typeof cytoscape!=='function')throw Error('Cytoscape asset missing; follow local setup in README.');
 let r=await fetch('graph.json',{cache:'no-store'});if(!r.ok)r=await fetch('../graph.json',{cache:'no-store'});if(!r.ok)throw Error('Graph unavailable');graph=await r.json();byId=new Map(graph.nodes.map(n=>[n.id,n]));
 try{const v=await fetch('revision.json');if(v.ok){const j=await v.json();if(/^[a-f0-9]{40}$/.test(j.sha))revision=j.sha;}}catch{}
 try{const s=await fetch('status.json');if(s.ok)statusById=await s.json();}catch{}
 addOptions('edge',[...new Set(graph.edges.map(e=>e.type))].sort());addOptions('type',[...new Set(graph.nodes.map(n=>n.type))].sort());
 cy=cytoscape({container:$('graph'),elements:[],minZoom:.025,maxZoom:3,style:[{selector:'node',style:{shape:'round-rectangle',width:174,height:58,'background-color':'#17263c','border-width':2,'border-color':'data(color)',label:'data(label)',color:'#e2e8f0','font-size':11,'text-wrap':'wrap','text-max-width':158,'text-valign':'center','text-halign':'center','text-justification':'center'}},{selector:'edge',style:{width:1.5,'line-color':'data(color)','target-arrow-color':'data(color)','target-arrow-shape':'triangle','curve-style':'bezier',opacity:.72}},{selector:'node:selected',style:{'border-width':4,'background-color':'#25466a'}},{selector:'edge[kind = "relates_to"]',style:{'line-style':'dashed',opacity:.32}}]});
 cy.style().selector('.dim').style({opacity:.13}).selector('edge.incoming').style({'line-color':'#e3b341','target-arrow-color':'#e3b341',width:3}).selector('edge.outgoing').style({'line-color':'#58a6ff','target-arrow-color':'#58a6ff',width:3}).selector('node[status = "Done"]').style({'border-color':'#3fb950'}).selector('node[status = "In progress"]').style({'border-color':'#e3b341'}).update();
 cy.on('viewport position resize',drawMini);
 $('layout').onchange=render;$('theme').onchange=applyTheme;matchMedia('(prefers-color-scheme: light)').addEventListener('change',applyTheme);$('direction').onchange=highlight;
 $('focus').onclick=()=>{focusMode=!focusMode;$('focus').setAttribute('aria-pressed',String(focusMode));highlight();};$('group').onclick=()=>{groupMode=!groupMode;$('group').setAttribute('aria-pressed',String(groupMode));render();};
 $('expand').onclick=()=>branch(selected||'PLAN-000',true);$('collapse').onclick=()=>branch(selected||'PLAN-000',false);
 for(const side of ['left','right']){$('toggle-'+side).onclick=()=>{const hidden=$('workspace').classList.toggle(side+'-hidden');$('toggle-'+side).setAttribute('aria-expanded',String(!hidden));cy.resize();cy.fit(undefined,30);};$(side+'-width').oninput=()=>{document.documentElement.style.setProperty('--'+side,$(side+'-width').value+'px');cy.resize();};}
 $('fullscreen').onclick=async()=>{const w=document.querySelector('.workbench');if(document.fullscreenElement){await document.exitFullscreen();}else if(w.classList.contains('fullscreen-fallback')){w.classList.remove('fullscreen-fallback');}else{try{await w.requestFullscreen();}catch{w.classList.add('fullscreen-fallback');}}$('fullscreen').setAttribute('aria-pressed',String(Boolean(document.fullscreenElement)||w.classList.contains('fullscreen-fallback')));cy.resize();};
 document.addEventListener('fullscreenchange',()=>{$('fullscreen').setAttribute('aria-pressed',String(Boolean(document.fullscreenElement)));cy.resize();});document.addEventListener('keydown',e=>{if(e.key==='Escape'){document.querySelector('.workbench').classList.remove('fullscreen-fallback');$('fullscreen').setAttribute('aria-pressed','false');}});
 cy.on('tap','node',e=>choose(e.target.id()));$('search').oninput=records;$('search').onkeydown=e=>{if(e.key==='Enter')$('records').querySelector('button')?.click();};
 for(const id of ['view','edge','type','depth'])$(id).onchange=()=>{if(id==='view'){selected=null;if($('view').value==='contains'||$('view').value==='overview')expanded=new Set(['PLAN-000']);}render();};
 $('in').onclick=()=>cy.zoom({level:cy.zoom()*1.3,renderedPosition:{x:cy.width()/2,y:cy.height()/2}});$('out').onclick=()=>cy.zoom({level:cy.zoom()/1.3,renderedPosition:{x:cy.width()/2,y:cy.height()/2}});
 $('reset').onclick=()=>{selected=null;expanded=new Set(['PLAN-000']);$('view').value='overview';$('edge').value='all';$('type').value='all';$('search').value='';$('layout').value='auto';$('direction').value='both';focusMode=false;groupMode=false;$('focus').setAttribute('aria-pressed','false');$('group').setAttribute('aria-pressed','false');render();};
 $('legend').textContent='Solid: directed relationships · Dashed: related records · Dependencies point to prerequisites';
 render();new ResizeObserver(()=>cy.resize()).observe($('graph'));
 }catch(e){$('summary').textContent='Unable to load graph: '+e.message;}}
init();
