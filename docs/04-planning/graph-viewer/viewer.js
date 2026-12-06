'use strict';
const $ = id => document.getElementById(id);
const colors={plan:'#e2e8f0',phase:'#93c5fd',work_package:'#67e8f9',document:'#a5b4fc',feature:'#86efac',requirement:'#fde68a',screen:'#d8b4fe',flow:'#5eead4',decision:'#cbd5e1',task:'#f9a8d4',test:'#bef264'};
const edgeColors={contains:'#64748b',depends_on:'#fbbf24',specifies:'#86efac',relates_to:'#475569',implements:'#93c5fd',verifies:'#d8b4fe',governs:'#f9a8d4'};
let graph,cy,byId,selected=null,expanded=new Set(['PLAN-000']),revision='main';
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
 if(type!=='all'){const keep=new Set([...ids].filter(id=>byId.get(id)?.type===type));if(selected)keep.add(selected);for(const e of edges){if(ids.has(e.from)&&ids.has(e.to)&&(keep.has(e.from)||keep.has(e.to))){/* retain direct context in separate pass below */}}const neighbors=neighborhood(keep,edges.filter(e=>ids.has(e.from)&&ids.has(e.to)),1);ids=neighbors;}
 edges=edges.filter(e=>ids.has(e.from)&&ids.has(e.to));
 return {nodes:graph.nodes.filter(n=>ids.has(n.id)),edges};
}
function render(){
 const p=projection(),view=$('view').value;
 cy.elements().remove();cy.add(p.nodes.map(n=>({data:{...n,label:n.id+'\n'+n.title,color:colors[n.type]||'#cbd5e1'}})));
 cy.add(p.edges.map((e,i)=>({data:{id:'edge-'+i,source:e.from,target:e.to,kind:e.type,color:edgeColors[e.type]||'#64748b'}})));
 const tree=view==='overview'||view==='contains'||view==='depends_on';
 const layout=tree?{name:'breadthfirst',directed:true,spacingFactor:1.75,roots:view==='depends_on'?undefined:['PLAN-000'],padding:45,animate:false}:{name:'cose',idealEdgeLength:190,nodeRepulsion:18000,nodeOverlap:35,componentSpacing:140,padding:50,animate:false,randomize:false,numIter:600};
 cy.layout(layout).run();cy.fit(undefined,45);if(selected)cy.getElementById(selected).select();
 $('summary').textContent=p.nodes.length+' / '+graph.nodes.length+' nodes · '+p.edges.length+' / '+graph.edges.length+' edges · '+revision.slice(0,12);
 records();inspect();
}
function records(){const q=$('search').value.trim().toLowerCase(),list=$('records');list.replaceChildren();for(const n of graph.nodes.filter(n=>!q||(n.id+' '+n.title).toLowerCase().includes(q))){const item=el('div','');item.setAttribute('role','listitem');const b=el('button',n.id+' — '+n.title);b.setAttribute('aria-pressed',String(n.id===selected));b.onclick=()=>choose(n.id,true);item.append(b);list.append(item);}}
function choose(id,fromList=false){selected=id;const view=$('view').value;if(view==='overview'||view==='contains'){if(fromList){let current=id;while(current){expanded.add(current);current=graph.edges.find(e=>e.type==='contains'&&e.to===current)?.from;}}else expanded.has(id)?expanded.delete(id):expanded.add(id);}render();}
function inspect(){const box=$('detail');box.replaceChildren();if(!selected){box.textContent='Select a record to inspect incoming and outgoing relationships.';return;}const n=byId.get(selected);box.append(el('strong',n.id+' — '+n.title));const a=el('a','Open canonical source');a.href='https://github.com/gouthammanigonda/mudra/blob/'+encodeURIComponent(revision)+'/'+n.path.split('/').map(encodeURIComponent).join('/')+(n.anchor?'#'+encodeURIComponent(n.anchor):'');box.append(a);const focus=el('button','Explore connected records');focus.onclick=()=>{$('view').value='impact';render();};box.append(focus);for(const e of graph.edges.filter(e=>e.from===selected||e.to===selected)){const id=e.from===selected?e.to:e.from,b=el('button',(e.from===selected?'→ ':'← ')+e.type+' · '+id+' — '+byId.get(id).title);b.onclick=()=>choose(id,true);box.append(b);}}
async function init(){try{
 if(typeof cytoscape!=='function')throw Error('Cytoscape asset missing; follow local setup in README.');
 let r=await fetch('graph.json',{cache:'no-store'});if(!r.ok)r=await fetch('../graph.json',{cache:'no-store'});if(!r.ok)throw Error('Graph unavailable');graph=await r.json();byId=new Map(graph.nodes.map(n=>[n.id,n]));
 try{const v=await fetch('revision.json');if(v.ok){const j=await v.json();if(/^[a-f0-9]{40}$/.test(j.sha))revision=j.sha;}}catch{}
 addOptions('edge',[...new Set(graph.edges.map(e=>e.type))].sort());addOptions('type',[...new Set(graph.nodes.map(n=>n.type))].sort());
 cy=cytoscape({container:$('graph'),elements:[],minZoom:.025,maxZoom:3,style:[{selector:'node',style:{shape:'round-rectangle',width:190,height:70,'background-color':'#17263c','border-width':2,'border-color':'data(color)',label:'data(label)',color:'#e2e8f0','font-size':11,'text-wrap':'wrap','text-max-width':174,'text-valign':'center','text-halign':'center','text-justification':'center'}},{selector:'edge',style:{width:1.5,'line-color':'data(color)','target-arrow-color':'data(color)','target-arrow-shape':'triangle','curve-style':'bezier',opacity:.72}},{selector:'node:selected',style:{'border-width':4,'background-color':'#25466a'}},{selector:'edge[kind = "relates_to"]',style:{'line-style':'dashed',opacity:.32}}]});
 cy.on('tap','node',e=>choose(e.target.id()));$('search').oninput=records;$('search').onkeydown=e=>{if(e.key==='Enter')$('records').querySelector('button')?.click();};
 for(const id of ['view','edge','type','depth'])$(id).onchange=()=>{if(id==='view'){selected=null;if($('view').value==='contains'||$('view').value==='overview')expanded=new Set(['PLAN-000']);}render();};
 $('in').onclick=()=>cy.zoom({level:cy.zoom()*1.3,renderedPosition:{x:cy.width()/2,y:cy.height()/2}});$('out').onclick=()=>cy.zoom({level:cy.zoom()/1.3,renderedPosition:{x:cy.width()/2,y:cy.height()/2}});
 $('reset').onclick=()=>{selected=null;expanded=new Set(['PLAN-000']);$('view').value='overview';$('edge').value='all';$('type').value='all';$('search').value='';render();};
 $('legend').textContent='Solid arrows: declared direction · Dashed: related records · Dependency arrows point to prerequisites';
 render();new ResizeObserver(()=>cy.resize()).observe($('graph'));
 }catch(e){$('summary').textContent='Unable to load graph: '+e.message;}}
init();
