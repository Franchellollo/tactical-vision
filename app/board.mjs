import {contains} from './metrics.mjs';
import {draw} from './map.mjs';
import {mountRehearsal,rehearsalExample} from './rehearsal.mjs';
import {mountPlaybook} from './playbook.mjs';

const starts=[0,5,10,15];
const span=n=>n+'–'+(n+5)+' s';

// compareGames has already matched identities, deduplicated games and excluded
// invalid rows. The board has its own opening clock, independent of Scout's
// time filter. Keep zero-use observations in the denominator of both windows.
export function boardEvidence(study,zone,start,alternative){
 if(!starts.includes(start)||!starts.includes(alternative)||start===alternative)throw RangeError('timing');
 const sample=()=>({total:0,excluded:0,both:0,sets:new Set(),gameIds:new Set(),windows:[start,alternative].map(from=>({from,count:0,origins:[],example:null}))});
 const reference=sample(),comparison=sample();
 for(const entry of study.entries){
  const group=entry.series===0?reference:comparison;
  group.excluded+=entry.sample.excluded;
  if(entry.sample.total)group.sets.add(entry.series);
  for(const row of entry.sample.rounds){
   group.gameIds.add(row.matchId);
   group.total++;
   let matched=0;
   for(const w of group.windows){
    const hits=row.casts.filter(c=>c.t>=w.from&&c.t<w.from+5&&contains(zone,c));
    if(!hits.length)continue;
    w.count++;
    matched++;
    w.example??={...row,hits,match:true,zone:zone.name,from:w.from,to:w.from+5};
    w.origins.push(...hits);
   }
   if(matched===2)group.both++;
  }
 }
 return {reference,comparison,shown:comparison.total?comparison:reference,
  limited:!reference.total||comparison.sets.size<2||comparison.total<10};
}

const html=(tag,cls='',text)=>{
 const el=document.createElement(tag);el.className=cls;
 if(text!==undefined)el.textContent=text;
 return el;
};
const vector=(tag,values={})=>{
 const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [key,value] of Object.entries(values))el.setAttribute(key,value);
 return el;
};
function button(label,fn,cls='outline'){
 const b=html('button',cls,label);b.type='button';b.onclick=fn;return b;
}
function control(label,options,initial,change){
 const field=html('label','tb-control',label),select=html('select');
 for(const [key,text] of options){
  const option=html('option','',text);
  option.value=key;select.append(option);
 }
 select.value=initial;
 select.onchange=()=>change(select.value);
 field.append(select);
 return {field,select};
}

// The XY renderer changes its margins on narrow screens. Keep annotations in
// fractions of the actual map rectangle so they follow the same projection.
function plotFrame(svg,demo){
 if(demo)return {x:0,y:0,width:840,height:440};
 const rect=svg.querySelector('clipPath rect');
 return Object.fromEntries(['x','y','width','height'].map(key=>[key,Number(rect.getAttribute(key))]));
}
const clamp=v=>Math.min(1,Math.max(0,v));
function drawTools(svg,tools,hint,state,t,host,editor,lanesHost,change,example){
 let rehearsal;
 let tool='inspect',anchor=null,pointer=null,cursor=[.5,.5],frame;
 const layer=vector('g',{'pointer-events':'none','aria-hidden':'true'});
 const choices=html('div','switch');
 const labels=[['inspect',t('Zona','Zone')],['arrow',t('Bulta','Arrow')],['line',t('Līnija','Line')],['route',t('Maršruts','Route')]];
 const modes=labels.map(([id,label])=>{
  const b=button(label,()=>setTool(id),'');
  choices.append(b);
  return [id,b];
 });
 const undo=button(t('Atsaukt','Undo'),()=>{
  if(!anchor)state.lines.pop();
  cancel();change();
 });
 const clear=button(t('Dzēst zīmējumu','Clear drawing'),()=>{
  state.lines.length=0;
  cancel();change();
 });
 tools.append(choices,undo,clear);
 rehearsal=mountRehearsal({state,svg,host,editor,tools,t,lanesHost,change,selectTool:setTool,example});
 function setTool(id){
  tool=id;
  undo.hidden=clear.hidden=id==='route';rehearsal.mode(id==='route');
  svg.classList.toggle('tb-drawing',id!=='inspect');
  svg.setAttribute('tabindex',id==='inspect'?-1:0);
  for(const [mode,b] of modes)b.setAttribute('aria-pressed',mode===id);
  cancel();
 }
 function cancel(){pointer=null;anchor=null;rehearsal?.cancel();paint()}
 function paint(){
  undo.disabled=clear.disabled=!state.lines.length&&!anchor;
  hint.textContent=tool==='route'
   ?t('Klikšķini kartē, lai pievienotu punktus. Velc, lai tos pārvietotu. Izvēlies punktu, lai mainītu laiku.','Click to add points. Drag to move them. Select a point to change its time.')
   :tool==='inspect'
   ?t('Izvēlies spēlētāja numuru, lai mainītu maršrutu. Spēju aktivizācijas punkti paliek nemainīgi.','Choose a player number to edit a route. Cast markers stay fixed during rehearsal.')
   :t('Velc vai atzīmē divus punktus. Tastatūrā lieto bultiņas un Enter. Esc atceļ.','Drag or mark two points. Use arrow keys and Enter on the map. Esc cancels.');
  if(!frame)return;
  layer.replaceChildren();
  const project=([x,y])=>[frame.x+x*frame.width,frame.y+y*frame.height];
  function stroke({a,b,kind},pending){
   const [x,y]=project(a),[u,v]=project(b);
   const attrs={x1:x,y1:y,x2:u,y2:v,'stroke-linecap':'round'};
   const g=vector('g',{opacity:pending ? .7 : 1});
   g.append(vector('line',{...attrs,stroke:'#08141f','stroke-width':8}),
    vector('line',{...attrs,stroke:'#76f3cb','stroke-width':4,'stroke-dasharray':kind==='line'?'9 8':'none'}));
   if(kind==='arrow')g.append(vector('path',{d:'M0 0 L-17 -8 L-14 0 L-17 8 Z',
     fill:'#76f3cb',stroke:'#76f3cb','stroke-width':2,transform:'translate('+u+' '+v+') rotate('+Math.atan2(v-y,u-x)*180/Math.PI+')'}));
   layer.append(g);
  }
  state.lines.forEach(s=>stroke(s,false));
  if(anchor&&tool!=='route')stroke({a:anchor,b:cursor,kind:tool},true);
  if(tool!=='inspect'&&(tool!=='route'||pointer===null)){
   const [x,y]=project(cursor);
   layer.append(vector('circle',{cx:x,cy:y,r:10,stroke:'#76f3cb','stroke-width':2.5,fill:'#0d232b99'}),
    vector('path',{d:'M-16 0h32M0 -16v32',stroke:'#fff',transform:'translate('+x+' '+y+')'}));
  }
 }
 function updateCursor(e){
  const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  cursor=[clamp((pt.x-frame.x)/frame.width),clamp((pt.y-frame.y)/frame.height)];
 }
 function commit(){
  if(!anchor)anchor=cursor;
  else if(Math.hypot((cursor[0]-anchor[0])*frame.width,(cursor[1]-anchor[1])*frame.height)>3){
   state.lines.push({kind:tool,a:anchor,b:cursor});change();
   anchor=null;
  }
  paint();
 }
 svg.onpointerdown=e=>{
  if(tool==='inspect'||e.button!==0||pointer!==null)return;
  e.preventDefault();svg.focus({preventScroll:true});svg.setPointerCapture(e.pointerId);
  updateCursor(e);pointer=e.pointerId;
  if(tool==='route')rehearsal.down(cursor);else anchor??=cursor;paint();
 };
 svg.onpointermove=e=>{
  if(tool==='inspect'||(pointer!==null&&pointer!==e.pointerId))return;
  updateCursor(e);if(tool==='route'&&pointer!==null)rehearsal.move(cursor);paint();
 };
 svg.onpointerup=e=>{
  if(pointer!==e.pointerId)return;
  updateCursor(e);pointer=null;
  if(tool==='route'){rehearsal.up(cursor);paint()}else commit();
 };
 svg.onpointercancel=cancel;
 svg.addEventListener('click',e=>{if(tool!=='inspect')e.stopPropagation()},true);
 svg.onkeydown=e=>{
  if(tool==='inspect'||e.target!==svg)return;
  if(tool==='route'&&rehearsal.keyboard(e,cursor)){e.preventDefault();return}
  const offset={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
  if(offset){
   const step=e.shiftKey ? .005 : .025;
   cursor=cursor.map((n,i)=>clamp(n+offset[i]*step));paint();
  }else if(e.key==='Escape')cancel();
  else if(e.key==='Enter'||e.key===' '){if(!e.repeat)commit()}
  else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z')undo.click();
  else return;
  e.preventDefault();
 };
 setTool('inspect');
 return {
  attach(rect){frame=rect;rehearsal.attach(rect);svg.append(layer);paint()},
  reset(){setTool('inspect');rehearsal.reset()},
  dispose(){rehearsal.dispose()}
 };
}

// Match games to the sample shown above. A teammate may have a different
// number of valid observations, even within those same games.
function teamCasts(details,allData,filter,zone,shown,t){
 const heading=filter.team+' · '+t('Pārējās spēju aktivizācijas','Additional ability casts')+' / '+zone.name;
 const summary=html('summary','',heading),content=html('div','tb-roster');
 details.replaceChildren(summary,content);
 details.ontoggle=()=>{
  if(!details.open||content.children.length)return;
  const groups=new Map();
  for(const row of allData.rounds){
   if(!row.valid||!shown.gameIds.has(row.matchId)||row.team!==filter.team||
    row.map!==filter.map||row.side!==filter.side)continue;
   if(row.player===filter.player&&row.ability===filter.ability)continue;
   const key=JSON.stringify([row.player,row.ability]);
   if(!groups.has(key))groups.set(key,{name:row.player+' · '+row.ability,total:0,counts:[0,0]});
   const group=groups.get(key);
   group.total++;
   shown.windows.forEach(({from},i)=>{
    if(row.casts.some(c=>c.t>=from&&c.t<from+5&&contains(zone,c)))group.counts[i]++;
   });
  }
  const visible=[...groups.values()].filter(g=>g.counts.some(Boolean));
  if(!visible.length){
   content.append(html('p','tb-small',t('Šajos intervālos no zonas nav citu reģistrētu aktivizāciju.','No other casts recorded from this zone in either window.')));
   return;
  }
  const table=html('table'),head=html('thead'),titles=html('tr'),body=html('tbody');
  table.setAttribute('aria-label',heading);
  titles.append(html('th','',t('Spēlētājs · Spēja','Player · Ability')));
  const colors=['tb-gold','tb-purple'];
  shown.windows.forEach(({from},i)=>titles.append(html('th',colors[i],span(from))));
  head.append(titles);
  for(const group of visible){
   const line=html('tr');
   line.append(html('th','',group.name));
   group.counts.forEach((count,i)=>line.append(html('td',colors[i],count+' / '+group.total)));
   body.append(line);
  }
  table.append(head,body);
  content.append(html('p','tb-small',t(
   'Tās pašas spēles. Katrai spējai rādīti raundi ar aktivizāciju no zonas pret visiem tās derīgajiem raundiem.',
   'Same games. Each fraction shows rounds with a cast from this zone out of eligible rounds for that player and ability.')),table);
 };
 if(details.open)details.ontoggle();
}

export function mountBoard(container,{data,allData=data,filter,lv,demo,privateView,study,state,onPick}){
 const t=(a,b)=>lv?a:b;
 const map=data.maps.find(m=>m.name===filter.map);
 if(!map){container.replaceChildren();return}
 if(state.map!==map.name){
  Object.assign(state,{map:map.name,lines:[],zone:filter.zone,notes:'',routes:null});
 }
 if(!map.zones.some(z=>z.name===state.zone))state.zone=map.zones[0].name;
 state.lines??=[];state.notes??='';
 const example=rehearsalExample(map,filter,demo&&!privateView);
 state.routes??=example.map(r=>({id:r.id,points:r.points.map(a=>[...a])}));
 state.start??=0;state.alternative??=10;
 const side=filter.side==='defense'?t('Aizsardzība','Defense'):t('Uzbrukums','Attack');
 const board=html('section','tb'),header=html('div','tb-head');
 const title=html('div');
 title.append(html('div','lab-tag',t('Taktikas simulators · 0–20 s','Tactical simulator · 0–20 s')),
  html('h2','',t('Plāno uzbrukumu','Plan an attack')),
  html('p','',[filter.map,filter.team,filter.player,filter.ability,side].join('  /  ')));
 const fields=html('div','tb-fields');
 const chooseZone=name=>{state.zone=zone.select.value=name;refresh()};
 const zone=control(t('Ieejas zona','Entry zone'),map.zones.map(z=>[z.name,z.name]),state.zone,chooseZone);
 const times=starts.map(s=>[s,span(s)]);
 function chooseTime(key,other,value){
  if(Number(value)===state[other])state[other]=state[key];
  state[key]=Number(value);
  primary.select.value=state.start;
  alt.select.value=state.alternative;
  refresh();
 }
 const primary=control(t('Plāns','Plan'),times,state.start,v=>chooseTime('start','alternative',v));
 const alt=control(t('Alternatīva','Alternative'),times,state.alternative,v=>chooseTime('alternative','start',v));
 fields.append(zone.field,primary.field,alt.field);
 header.append(title,fields);
 const layout=html('div','tb-layout'),left=html('div','card tb-map');
 const tools=html('div','tb-tools'),hint=html('p','tb-hint');
 const svg=vector('svg',{class:'tb-plot',role:'group','aria-label':t('Taktikas karte','Tactical map')});
 const legend=html('div','tb-key');
 const lanesHost=html('div','rt-lanes'),deck=html('div','rt-host'),editor=html('div','rt-editor'),shelf=html('div','tb-shelf');
 let library;
 const change=()=>library?.refresh();
 const ink=drawTools(svg,tools,hint,state,t,deck,editor,lanesHost,change,example);
 left.append(tools,editor,svg,deck,legend,hint);
 const right=html('section','card tb-evidence');right.setAttribute('aria-live','polite');
 layout.append(left,right);
 const notes=html('label','card tb-notes',t('Komandas piezīmes','Team notes'));
 const input=html('textarea');
 input.rows=2;input.autocomplete='off';input.spellcheck=false;input.value=state.notes;
 input.placeholder=t('Kas dod signālu, kurš piesedz otru ieeju?','Who calls the entry? Who covers the other lane?');
 input.maxLength=6000;input.oninput=()=>{state.notes=input.value;change()};
 notes.append(html('small','',t('Piezīmes, zīmējumi un maršruti ir daļa no plāna. Saglabā izmaiņas bibliotēkā.','Notes, drawings and routes are part of your plan. Save changes to the library.')),input);
 const team=html('details','card tb-team');
 board.append(header,shelf,layout,notes,team);
 container.replaceChildren(board);
 const context=privateView?data.rounds.filter(r=>r.valid&&r.map===map.name).flatMap(r=>r.casts):[];
 let evidence;
 function decorate(){
  // The hidden Scout SVG shares a document with this map.
  for(const node of svg.querySelectorAll('[id]'))node.id='tb-'+node.id;
  for(const key of ['fill','clip-path'])for(const n of svg.querySelectorAll('['+key+'^="url(#"]')){
   n.setAttribute(key,n.getAttribute(key).replace('url(#','url(#tb-'));
  }
  svg.querySelector('desc')?.remove();
  const box=plotFrame(svg,demo);
  const [l,b,r,top]=map.bounds;
  const scale=svg.viewBox.baseVal.height>440?8:5;
  // Batched paths retain all activation positions even for dense imports.
  evidence.shown.windows.forEach(({origins},i)=>{
   if(!origins.length)return;
   const d=origins.map(p=>{
    const x=box.x+(p.x-l)/(r-l)*box.width,y=box.y+(top-p.y)/(top-b)*box.height;
    return i?'M'+x+' '+(y-scale*1.6)+'l'+scale*1.6+' '+scale*1.6+' -'+scale*1.6+' '+scale*1.6+' -'+scale*1.6+' -'+scale*1.6+'Z':'M'+x+' '+y+'h0';
   }).join('');
   const mark=vector('g',{'pointer-events':'none','stroke-linejoin':'round','stroke-linecap':'round',fill:'none'});
   const width=i?3:scale*2;
   mark.append(vector('path',{d,stroke:'#101722','stroke-width':width+2}),
    vector('path',{d,stroke:i?'#c6acff':'#ffce81','stroke-width':width}));
   svg.append(mark);
  });
  ink.attach(box);
 }
 // draw() also redraws imported axes at its compact-width breakpoint.
 const observer=new MutationObserver(decorate);
 function refresh(){
  const area=map.zones.find(z=>z.name===state.zone);
  evidence=boardEvidence(study,area,state.start,state.alternative);
  teamCasts(team,allData,filter,area,evidence.shown,t);
  const {reference,comparison,shown,limited}=evidence;
  observer.disconnect();
  draw(svg,{map,demo,active:state.zone,rows:[],chosen:-1,lv,context,selectZone:chooseZone});
  decorate();
  observer.observe(svg,{attributes:true,attributeFilter:['viewBox']});
  legend.replaceChildren(html('span','tb-gold','●  '+span(state.start)),html('span','tb-purple','◇  '+span(state.alternative)),
   html('span','',t('Spējas aktivizācijas vietas','Ability cast origins')),html('span','tb-mint',t('↗  Tavs plāns','↗  Your plan')));
  if(context.length)legend.append(html('span','',t('Fons · visi derīgie lietojumi sākotnējā kartē','Background · valid casts on the reference map')));
  const scope=!shown.total?t('Nav datu','No data'):shown===comparison
   ?(privateView?t('Citas sērijas','Other series'):t('Citas spēles','Other games'))+' · '+shown.sets.size
   :t('Tikai atskaites dati','Reference only');
  right.replaceChildren(html('div','lab-tag',scope+'  /  '+state.zone),
   html('h2','',t('Raundi ar aktivizāciju zonā','Rounds with a cast from here')));
  for(const [i,w] of shown.windows.entries()){
   const row=html('div','tb-row '+(i?'tb-purple':'tb-gold'));
   const label=html('div','tb-window',i?t('Alternatīva','Alternative'):t('Plāns','Plan'));
   label.append(html('b','',span(w.from)));
   const score=html('strong','',shown.total?w.count+' / '+shown.total:'—');
   const rate=shown.total?Math.round(w.count*100/shown.total)+'%':'—';
   const meter=html('progress');meter.value=w.count;meter.max=shown.total||1;
   meter.setAttribute('aria-label',span(w.from)+' · '+rate);
   row.append(label,score,html('b','tb-rate',rate),meter);
   if(w.example){
    const r=w.example;
    const review=button(t('Skatīt ','Review ')+r.matchId+' / R'+r.round+'  ↗',()=>onPick(r),'tb-review');
    review.setAttribute('aria-label',review.textContent+' · '+span(w.from));row.append(review);
   }
   right.append(row);
  }
  const both=t('Abos intervālos ','In both windows ')+shown.both+t(' · Izslēgti ',' · Excluded ')+shown.excluded;
  right.append(html('p','tb-small',both));
  if(shown===comparison){
   const counts=reference.windows.map(w=>span(w.from)+'  '+w.count+'/'+reference.total).join('   ·   ');
   right.append(html('p','tb-small',reference.total?t('Atskaites dati · ','Reference · ')+counts:t('Nav derīgu atskaites raundu.','No valid reference rounds.')));
  }
  const practice=html('div','tb-drill');
  practice.append(html('b','',t('Treniņa uzdevums','Practice drill')));
  const [a,b]=shown.windows;
  const more=a.count>b.count?a:b;
  if(shown.total){
   const delta=Math.abs(a.count-b.count);
   const comparisonText=delta
    ?t(span(more.from)+' intervālā aktivizācija reģistrēta biežāk. Raundu starpība ir '+delta+'.',
      'A cast was recorded in '+delta+' more '+(delta===1?'round':'rounds')+' during '+span(more.from)+'.')
    :t('Abos intervālos raundu skaits sakrīt.','The same number of rounds had a cast in each window.');
   practice.append(html('p','',comparisonText));
  }
  const drill=!shown.total?t('Izvēlies spēlētāju ar derīgiem raundiem.','Select a player with eligible rounds.'):
   t('Izmēģiniet ieeju zonā '+state.zone+' divreiz ('+a.from+' s un '+b.from+' s). Abās reizēs viens spēlētājs piesedz otru ieeju.',
    'Rehearse entering '+state.zone+' at '+a.from+' s and '+b.from+' s. Assign one player to cover the second lane both times.');
  practice.append(html('p','',drill));
  if(limited&&shown.total)practice.append(html('small','',comparison.total
   ?t('Ierobežoti dati. Pārbaudiet citā spēlē.','Limited sample. Check another game.')
   :t('Nav neatkarīgu salīdzinājuma raundu.','No independent comparison rounds.')));
  right.append(lanesHost,practice,html('p','tb-small',t('Raundu katrā intervālā skaita vienreiz. Beigu sekunde nav iekļauta. Nav zināma iedarbības vieta vai iznākums.',
   'Each round counts once per window. End times are excluded. Impact locations and outcomes are unknown.')));
  change();
 }
 library=mountPlaybook(shelf,{state,map,filter,t,privateView,demo,onLoad:snapshot=>{
  ink.reset();
  Object.assign(state,snapshot);
  zone.select.value=state.zone;primary.select.value=state.start;alt.select.value=state.alternative;
  input.value=state.notes;input.dispatchEvent(new Event('input'));
  refresh();
 }});
 refresh();
 return ()=>{observer.disconnect();ink.dispose();library.dispose()};
}
