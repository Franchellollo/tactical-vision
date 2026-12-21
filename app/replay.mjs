import {draw} from './map.mjs';
import {contains,scout} from './metrics.mjs';

// Keep the comparison tied to real rows, including rounds with zero casts.
// The paired demo context never contributes to the selected player's sample.
export function replayOptions(data,filter,study,selected=null){
 const choices=study?.entries.flatMap(e=>e.sample.rounds)??scout(data,filter).rounds;

 const area=data.maps.find(m=>m.name===filter.map).zones.find(z=>z.name===filter.zone);
 const first=r=>r.hits.find(c=>contains(area,c))?.t??-Infinity;
 // Match the late alert's first qualifying cast per round, even when only
 // a later held-out game supplies the delayed example. Prefer the earliest
 // such game so the pair is stable when more comparisons are appended.
 const held=study?.entries.filter(e=>e.series>0&&e.sample.total)??[];
 const opening=filter.from===0&&filter.to===20;
 const delayed=opening?held.find(e=>e.sample.rounds.some(r=>first(r)>=5)):null;
 const pool=(delayed??held[0])?.sample.rounds??choices;
 // Rows may have been rebuilt by a language switch. Match by observation identity.
 const pinned=selected&&choices.find(r=>['map','team','player','ability','side','matchId','round'].every(k=>r[k]===selected[k]));
 const a=pinned||pool.reduce((best,r)=>!best||first(r)>first(best)?r:best,null);
 if(!a)return {choices,left:-1,right:-1};
 // Prioritize an adjacent round in the same game with a cast elsewhere.
 const heldRounds=new Set(held.flatMap(e=>e.sample.rounds));
 const rank=r=>[Number(!!delayed&&!heldRounds.has(r)),Number(r.match===a.match),Number(!r.hits.length),Number(r.matchId!==a.matchId),Math.abs(r.round-a.round)];
 const b=choices.filter(r=>r!==a).sort((x,y)=>{
  const X=rank(x),Y=rank(y);
  for(let i=0;i<X.length;i++)if(X[i]!==Y[i])return X[i]-Y[i];
  return 0;
 })[0];
 return {choices,left:choices.indexOf(a),right:b?choices.indexOf(b):-1};
}

export function replayLane(data,row,filter,demo){
 const events=[];
 const source=demo&&data.replayRounds?data.rounds.concat(data.replayRounds):data.rounds;
 const map=data.maps.find(m=>m.name===row.map),zone=map.zones.find(z=>z.name===filter.zone);
 let both=false,excluded=0;
 for(const other of source){
  if(other.matchId!==row.matchId||other.map!==row.map||other.round!==row.round)continue;
  const team=other.team===row.team;
  if(team!==(other.side===row.side))continue;
  if(!other.valid){excluded++;continue}
  if(!team)both=true;
  const role=!team?'rival':other.player===row.player&&other.ability===row.ability?'target':'team';
  for(const cast of other.casts){
   if(cast.t<filter.from||cast.t>=filter.to)continue;
   const inZone=contains(zone,cast);
   const area=inZone?zone:map.zones.find(z=>contains(z,cast));
   events.push({...cast,role,ability:other.ability,player:other.player,team:other.team,inZone,area:area?.name});
  }
 }
 events.sort((x,y)=>x.t-y.t||Number(x.role==='target')-Number(y.role==='target'));
 const featured=events.find(e=>e.role==='target'&&e.inZone)??events.find(e=>e.role==='target');
 return {events,both,excluded,featured};
}

// A short span stays at its full length. For unbounded filters, trim unused
// tails to a second beyond the extremes. All times are relative to live zero.
export function replayClock(lanes,filter){
 const times=[...new Set(lanes.flatMap(l=>l.events.map(e=>e.t)))].sort((a,b)=>a-b);
 const lo=filter.from===-600?Math.min(-1,Math.max(-600,Math.floor((times[0]??-9)-1))):filter.from;
 const hi=filter.to===600?Math.max(1,filter.from+1,Math.min(600,Math.ceil((times.at(-1)??(filter.from+9))+1))):filter.to;
 const targets=lanes.flatMap(l=>l.featured?[l.featured.t]:[]);
 const initial=targets.length?Math.max(...targets):times[0]??lo;
 return {lo,hi,initial,times};
}

const palette={target:'#80ffcf',team:'#77baff',rival:'#ff967e'};
const h=(tag,cls,text)=>{
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 if(text!=null)el.textContent=text;
 return el;
};
const act=(id,caption,icon)=>{
 const el=h('button','rp-icon');
 el.id=id;el.type='button';el.setAttribute('aria-label',caption);el.title=caption;
 el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icon+'"/></svg>';
 return el;
};
const format=(t,lv)=>Number(t.toFixed(3)).toLocaleString(lv?'lv-LV':'en-US',{maximumFractionDigits:3})+' s';
const roundLabel=r=>r.matchId+' / R'+String(r.round).padStart(2,'0');
const reduceMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const svgTag=(tag,attrs,text)=>{
 const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
 if(text!=null)el.textContent=text;
 return el;
};

function playfield(map,zone,demo,lv,id){
 const frame=h('div','rp-field');
 const svg=svgTag('svg',{viewBox:'0 0 840 440','aria-hidden':'true'});
 const [l,b,r,t]=map.bounds;
 const scale=Math.min((demo?840:728)/(r-l),(demo?440:350)/(t-b));
 const proj=c=>[420+(c.x-(l+r)/2)*scale,220-(c.y-(b+t)/2)*scale];
 if(demo){
  // Use the very same fictional layout as Scout. Namespace its paint servers
  // so either replay can be shown while the original plot is hidden.
  draw(svg,{map,demo:true,active:zone,rows:[],chosen:-1,density:false,lv,selectZone:()=>{},pickPoint:()=>{}});
  for(const n of svg.querySelectorAll('[id]'))n.id=id+'-'+n.id;
  for(const n of svg.querySelectorAll('[fill^="url(#"]'))n.setAttribute('fill',n.getAttribute('fill').replace('url(#','url(#'+id+'-'));
 }else{
  // Imported coordinates are projected at uniform scale with Y pointing up.
  const [x,y]=proj({x:l,y:t}),w=(r-l)*scale,height=(t-b)*scale;
  const clip=svgTag('clipPath',{id:id+'-bounds'});
  clip.append(svgTag('rect',{x,y,width:w,height}));svg.append(clip);
  const plane=svgTag('g',{'clip-path':'url(#'+id+'-bounds)'});
  plane.append(svgTag('rect',{x,y,width:w,height,fill:'#142735',stroke:'#628196','stroke-width':3}));
  for(let i=1;i<12;i++){
   plane.append(svgTag('path',{d:'M'+(x+w*i/12)+' '+y+'v'+height+'M'+x+' '+(y+height*i/12)+'h'+w,stroke:'#6f9db5',opacity:i%3?.13:.31}));
  }
  for(const z of map.zones){
   const [cx,cy]=proj(z);
   plane.append(svgTag('circle',{cx,cy,r:z.r*scale,class:z.name===zone?'ring active':'ring'}));
  }
  svg.append(plane);
  const axisText=(ay,text)=>svg.append(svgTag('text',{x:420,y:ay,'text-anchor':'middle',fill:'#acc7d9','font-family':'monospace','font-size':18},text));
  const short=n=>Number(n.toPrecision(6));
  axisText(30,'+Y ↑   '+short(t));axisText(426,'X   '+short(l)+'  →  '+short(r)+'     Y   '+short(b));
 }
 const layer=h('canvas');layer.width=1680;layer.height=880;layer.setAttribute('aria-hidden','true');
 const ctx=layer.getContext('2d');ctx.scale(2,2);
 frame.append(svg,layer);
 const colors=palette;
 // Each cast remains at the measured origin. A growing ring encodes time
 // since activation, never a projectile path or player movement.
 function animate(events,time,motion){
  ctx.clearRect(0,0,840,440);
  const reach=events.findLastIndex(e=>e.t<=time);
  if(reach<0)return;
  // Bound drawing work on dense imports. The event list always retains every cast.
  const visible=events.slice(Math.max(0,reach-255),reach+1);
  const target=events.findLast(e=>e.t<=time&&e.role==='target');
  if(target&&!visible.includes(target))visible.push(target);
  for(const focused of [false,true])for(const e of visible){
   if((e.role==='target')!==focused)continue;
   const [cx,cy]=proj(e),age=time-e.t,color=colors[e.role];
   const pulse=motion?Math.max(0,1-age/1.45):0;
   const size=(focused?11:7)+pulse*4;
   ctx.save();ctx.translate(cx,cy);
   if(pulse){
    ctx.globalAlpha=.85*pulse;ctx.strokeStyle=color;ctx.lineWidth=1+3*pulse;
    ctx.beginPath();ctx.arc(0,0,17+(1-pulse)*39,0,2*Math.PI);ctx.stroke();
   }
   ctx.globalAlpha=focused?1:Math.max(.49,1-age*.14);
   if(focused||age<1.6){
    const glow=ctx.createRadialGradient(0,0,0,0,0,42);
    glow.addColorStop(0,color+'9b');glow.addColorStop(1,color+'00');ctx.fillStyle=glow;
    ctx.fillRect(-42,-42,84,84);
   }
   ctx.strokeStyle='#07121d';ctx.lineWidth=2.8;ctx.fillStyle=color;
   if(e.role==='rival')ctx.rotate(Math.PI/4);
   ctx.beginPath();
   if(e.role==='rival')ctx.rect(-size,-size,size*2,size*2);
   else ctx.arc(0,0,size,0,Math.PI*2);
   ctx.fill();ctx.stroke();
   if(focused){
    ctx.lineWidth=2.7;ctx.strokeStyle=color;
    ctx.beginPath();ctx.arc(0,0,19,0,2*Math.PI);ctx.stroke();
    for(let i=0;i<4;i++){ctx.rotate(Math.PI/2);ctx.beginPath();ctx.moveTo(16,0);ctx.lineTo(27,0);ctx.stroke()}
   }
   ctx.restore();
  }
 }
 return {frame,animate};
}

export function mountReplay(container,{data,filter,study,lv,demo,privateView=false,selected,onClose,onSelect}){
 const tr=(a,b)=>lv?a:b;
 const root=h('section','rp-view');
 const close=act('rpClose',tr('Aizvērt atkārtojumu','Close replay'),'M6 6L18 18M6 18L18 6');
 const title=h('div','rp-head');
 const heading=h('h2','',tr('Raundu atkārtojums','Round replay'));
 const who=h('span','rp-who',[filter.map,filter.team,filter.player,filter.ability,filter.zone].join(' · '));
 const badge=h('span','badge',privateView?tr('GRID · Lokāli','GRID · Local'):demo?tr('Simulēti dati','Simulated data'):tr('Lokāls imports','Local import'));
 title.append(heading,who,badge,close);root.append(title);container.replaceChildren(root);
 let playing=false,raf=0,now=0,anchor=0,start=0,lanes=[],clock=null;
 const stop=()=>{playing=false;cancelAnimationFrame(raf)};
 const cleanup=()=>{stop();document.removeEventListener('visibilitychange',hide);root.remove()};
 const leave=()=>{cleanup();onClose?.()};
 close.onclick=leave;
 const hide=()=>{if(document.hidden&&playing)pause()};
 const {choices,left,right}=replayOptions(data,filter,study,selected);
 if(!choices.length){
  root.append(h('p','rp-note',tr('Nav derīgu raundu. Izvēlies citus filtrus.','No valid rounds. Try different filters.')));
  return cleanup;
 }
 const current=right<0?[left]:[left,right];
 const map=data.maps.find(m=>m.name===filter.map);
 const boards=h('div','rp-pair');
 const shelf=h('div','rp-controls');
 const legend=h('div','rp-key');
 const jumps=h('div','rp-pair rp-lists');
 const caveat=h('p','rp-note');
 root.append(boards,shelf,legend,jumps,caveat);
 const caption=(event)=>event.area??('X '+Number(event.x.toFixed(2))+' · Y '+Number(event.y.toFixed(2)));
 const fields=current.map((i,k)=>{
  const panel=h('article','rp-board');
  const top=h('div','rp-top');
  const tag=h('b','rp-label',k?'B':'A');
  const sel=h('select','rp-choose');sel.id=k?'rpRight':'rpLeft';
  sel.setAttribute('aria-label',tr('Raunds ','Round ')+tag.textContent);
  const items=document.createDocumentFragment();
  for(let j=0;j<choices.length;j++)items.append(new Option(roundLabel(choices[j]),String(j)));
  sel.append(items);sel.value=String(i);
  sel.onchange=()=>{
   const next=Number(sel.value),other=1-k;
   if(next===current[other])current[other]=current[k];
   current[k]=next;onSelect?.(choices[current[0]]);
   load();
  };
  const badge=h('span','rp-outcome');
  top.append(tag,sel,badge);
  const board=playfield(map,filter.zone,demo,lv,sel.id);
  const reading=h('div','rp-reading');
  const eventTime=h('strong');
  const eventText=h('span');
  reading.append(eventTime,eventText);
  panel.append(top,board.frame,reading);boards.append(panel);
  const list=h('div','rp-list');jumps.append(list);
  return {...board,sel,badge,eventTime,eventText,list};
 });

 const transport=h('div','rp-transport');
 const startBtn=act('rpStart',tr('Uz sākumu','Jump to start'),'M5 5V19M19 5L9 12L19 19Z');
 const prev=act('rpPrev',tr('Iepriekšējais notikums','Previous event'),'M15 5L8 12L15 19');
 const next=act('rpNext',tr('Nākamais notikums','Next event'),'M9 5L16 12L9 19');
 const play=act('rpPlay',tr('Atskaņot','Play'),'M7 4L20 12L7 20Z');
 const stamp=h('strong','rp-clock');
 const speed=h('select','rp-speed');speed.id='rpSpeed';speed.setAttribute('aria-label',tr('Ātrums','Playback speed'));
 for(const rate of [.5,1,2,4])speed.append(new Option(rate+'×',String(rate)));
 speed.value='1';
 transport.append(startBtn,prev,play,next,speed,stamp);
 const slider=h('div','rp-scrub');
 const seek=h('input');seek.type='range';seek.id='rpSeek';seek.setAttribute('aria-label',tr('Kopīgais laiks sekundēs','Shared time in seconds'));seek.step='any';
 const track=h('canvas');track.width=2000;track.height=112;track.setAttribute('aria-hidden','true');
 const range=h('div','rp-range');
 slider.append(track,seek,range);shelf.append(transport,slider);
 const key=(role,label)=>{const chip=h('span','rp-'+role,label);legend.append(chip)};
 function paintTrack(){
  const cx=track.getContext('2d');
  cx.clearRect(0,0,track.width,track.height);
  const pos=t=>track.width*(t-clock.lo)/(clock.hi-clock.lo);
  for(let i=0;i<=20;i++){
   cx.fillStyle=i%5?'#263645':'#435969';cx.fillRect(track.width*i/20,0,2,112);
  }
  for(const [k,lane] of lanes.entries()){
   const y=lanes.length===1?56:k?82:30;
   cx.fillStyle='#486172';cx.fillRect(0,y-1,2000,2);
   for(const focused of [false,true])for(const item of lane.events){
    if((item.role==='target')!==focused)continue;
    const r=focused?20:11;
    cx.fillStyle=palette[item.role];cx.fillRect(pos(item.t)-(focused?6:4),y-r,focused?12:8,r*2);
   }
  }
 }
 const motion=!reduceMotion();
 function update(t){
  now=Math.max(clock.lo,Math.min(clock.hi,t));
  seek.value=String(now);
  const text=format(Number(now.toFixed(1)),lv);
  seek.setAttribute('aria-valuetext',text);stamp.textContent=text;
  slider.style.setProperty('--pos',(100*(now-clock.lo)/(clock.hi-clock.lo))+'%');
  prev.disabled=!clock.times.length||clock.times[0]>=now;
  next.disabled=!clock.times.length||clock.times.at(-1)<=now;
  for(const [k,lane] of lanes.entries()){
   const ui=fields[k];
   ui.animate(lane.events,now,motion);
   const latest=lane.events.findLast(e=>e.t<=now);
   if(lane.active!==latest||!lane.ready){
    lane.ready=true;
    lane.active=latest;
    ui.eventTime.textContent=latest?format(latest.t,lv):'—';
    ui.eventText.textContent=latest?[latest.player,latest.ability,caption(latest)].join(' · '):lane.events.length?tr('Pirms pirmā notikuma','Before first cast'):tr('Šajā posmā nav notikumu','No casts in this window');
    ui.eventTime.style.color=latest?palette[latest.role]:'';
    const idx=latest?lane.events.lastIndexOf(latest):-1;
    if(lane.page!==Math.floor(Math.max(0,idx)/40))showList(k,Math.floor(Math.max(0,idx)/40));
    ui.list.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const active=ui.list.querySelector('[data-index="'+idx+'"]');
    if(active)active.setAttribute('aria-current','true');
   }
  }
 }
 function showList(k,page){
  const lane=lanes[k],ui=fields[k];
  lane.page=page;
  const bar=h('div','rp-listhead');
  bar.append(h('b','',String.fromCharCode(65+k)+'  /  '+roundLabel(choices[current[k]])),h('span','',tr('Notikumi','Casts')+' · '+lane.events.length));
  if(lane.events.length>40){
   for(const delta of [-1,1]){
    const btn=h('button','',delta<0?'←':'→');
    btn.disabled=page+delta<0||(page+delta)*40>=lane.events.length;
    btn.setAttribute('aria-label',delta<0?tr('Iepriekšējā lapa','Previous page'):tr('Nākamā lapa','Next page'));
    btn.onclick=()=>{pause();showList(k,page+delta)};
    bar.append(btn);
   }
  }
  ui.list.replaceChildren(bar);
  for(let i=page*40;i<Math.min((page+1)*40,lane.events.length);i++){
   const e=lane.events[i];
   const btn=h('button','rp-event rp-'+e.role);
   btn.dataset.t=String(e.t);btn.dataset.index=String(i);
   btn.title=e.team+' · '+e.player+' · '+e.ability+' · '+caption(e);
   btn.append(h('b','',format(e.t,lv)),h('span','',e.player+' · '+e.ability),h('small','',caption(e)));
   btn.onclick=()=>jump(e.t);
   if(e===lane.active)btn.setAttribute('aria-current','true');
   ui.list.append(btn);
  }
 }
 function playState(){
  play.title=playing?tr('Pauze','Pause'):tr('Atskaņot','Play');
  play.setAttribute('aria-label',play.title);
  play.querySelector('path').setAttribute('d',playing?'M8 5V19M16 5V19':'M7 4L20 12L7 20Z');
 }
 function pause(){stop();playState()}
 function jump(t){pause();update(t)}
 function tick(ts){
  if(!playing)return;
  if(!root.isConnected){cleanup();return}
  update(start+Math.max(0,ts-anchor)*Number(speed.value)/1000);
  if(now>=clock.hi)pause();else raf=requestAnimationFrame(tick);
 }
 play.onclick=()=>{
  if(playing){pause();return}
  if(now>=clock.hi)update(clock.lo);
  start=now;anchor=performance.now();
  playing=true;playState();raf=requestAnimationFrame(tick);
 };
 speed.onchange=()=>{start=now;anchor=performance.now()};
 startBtn.onclick=()=>jump(clock.lo);
 prev.onclick=()=>jump(clock.times.findLast(t=>t<now)??clock.lo);
 next.onclick=()=>jump(clock.times.find(t=>t>now)??clock.hi);
 seek.oninput=()=>jump(Number(seek.value));
 seek.onkeydown=e=>{
  const delta={ArrowLeft:-.1,ArrowRight:.1,ArrowDown:-.1,ArrowUp:.1,PageDown:-1,PageUp:1}[e.key];
  if(delta){e.preventDefault();jump(Number((now+delta).toFixed(4)))}
 };
 document.addEventListener('visibilitychange',hide);
 function load(){
  pause();
  lanes=current.map((i,k)=>{
   const row=choices[i],ui=fields[k];
   const lane=replayLane(data,row,filter,demo);
   ui.sel.value=String(i);
   const pick=lane.featured;
   ui.badge.classList.toggle('rp-hit',row.match);
   ui.badge.textContent=pick?format(pick.t,lv)+' · '+caption(pick):tr('Spēja nav lietota','No target cast');
   ui.badge.title=ui.badge.textContent;
   return lane;
  });
  clock=replayClock(lanes,filter);
  seek.min=String(clock.lo);seek.max=String(clock.hi);
  range.replaceChildren(...[0,.25,.5,.75,1].map(f=>h('span','',format(clock.lo+f*(clock.hi-clock.lo),lv))));
  legend.replaceChildren();
  key('target',filter.player+' · '+filter.ability);
  key('team',tr('Pārējās spējas','Other casts')+' · '+filter.team);
  if(lanes.some(l=>l.both))key('rival',tr('Pretinieks','Opponent'));
  const missing=lanes.flatMap((l,i)=>l.both?[]:[String.fromCharCode(65+i)]);
  const errors=lanes.reduce((n,l)=>n+l.excluded,0);
  const notes=[tr('Punkti rāda spējas aktivizēšanas vietu. Kustība un mērķis nav zināmi.','Dots show cast origins. Movement and destinations are unknown.')];
  if(demo)notes.push(tr('Pretinieku notikumi inscenēti tikai šai demonstrācijai.','Opposing casts are staged for this demo only.'));
  if(missing.length)notes.push(tr('Nav pretinieka datu','No opponent data')+' · '+missing.join(', ')+'.');
  if(errors)notes.push(tr('Izlaisti nederīgi ieraksti','Excluded observations')+' · '+errors+'.');
  if(lanes.some(l=>l.events.length>256))notes.push(tr('Kartē redzami pēdējie 256 notikumi un pēdējā atlasītās spējas lietošana.','Map shows the latest 256 casts and the latest target cast.'));
  caveat.textContent=notes.join(' ');
  paintTrack();
  update(clock.initial);
 }
 load();
 return cleanup;
}
