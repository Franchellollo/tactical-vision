// Routes are hand-authored rehearsal instructions. There is deliberately no
// connection from the match event stream to player movement.
const colors=['#70f4ce','#75c4ff','#ff9779','#f6cc69','#d2acf9'];
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
const copy=routes=>routes.map(({id,points})=>({id,points:points.map(p=>[...p])}));
const seconds=n=>Number(n).toFixed(1)+' s';
const limit=20;

export function rehearsalExample(map,filter,demo){
 if(!demo||map.name!=='Foundry'||filter.team!=='Northstar'||filter.side!=='defense'||
    filter.player!=='Vesper'||filter.ability!=='Tripwire')return [];
 // Foundry map coordinates (top-left origin), including deliberate holds.
 return [
  [[248,368,0],[248,334,2],[201,328,4],[199,272,6],[191,242,8],[191,242,10],[197,212,12],[195,183,15],[195,183,17],[191,138,20]],
  [[302,308,0],[300,260,3],[294,216,5],[269,212,7],[242,208,9],[242,208,12],[239,176,15],[235,157,18],[242,138,20]],
  [[475,350,0],[474,308,3],[485,270,5],[488,204,7],[525,203,9],[553,197,11],[591,189,14],[591,189,18],[615,176,20]]
 ].map((line,i)=>({id:i+1,points:line.map(([x,y,s])=>[x/840,y/440,s])}));
}

// A shared 20 s clock. A short eased ramp on each segment keeps direction
// changes continuous, while the path never cuts across an authored corner.
export function routePosition(points,at){
 if(!points.length)return null;
 const i=points.findIndex(p=>p[2]>=at);
 if(i<=0)return points[i===0?0:points.length-1].slice(0,2);
 const a=points[i-1],b=points[i],f=(at-a[2])/(b[2]-a[2]);
 const ramp=.17;
 const travel=f<ramp?f*f/(2*ramp):f>1-ramp?(1-ramp)-(1-f)**2/(2*ramp):f-ramp/2;
 const u=travel/(1-ramp);
 return [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u];
}

export function addWaypoint(route,xy){
 if(route.points.length>=24)return false;
 const last=route.points.at(-1),time=last?Math.min(limit,last[2]+2):0;
 if(last&&time<=last[2])return false;
 route.points.push([clamp(xy[0],0,1),clamp(xy[1],0,1),time]);
 return true;
}
export function retimePoint(points,index,time){
 if(!points[index]||!Number.isFinite(time))return false;
 const min=index===0?0:Math.ceil(points[index-1][2]*2+1)/2;
 const max=index===points.length-1?limit:Math.floor(points[index+1][2]*2-1)/2;
 if(min>max)return false;
 const next=clamp(Math.round(time*2)/2,min,max);
 if(next===points[index][2])return false;
 points[index][2]=next;return true;
}
function el(tag,cls='',text){
 const n=document.createElement(tag);n.className=cls;
 if(text!==undefined)n.textContent=text;return n;
}
function vec(tag,attrs={},text){
 const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
 if(text!==undefined)n.textContent=text;
 return n;
}
function key(label,name,handler,cls=''){
 const n=el('button',cls,label);n.type='button';n.onclick=handler;
 n.setAttribute('aria-label',name);n.title=name;return n;
}
export function mountRehearsal({state,svg,host,editor,tools,t,lanesHost,change,selectTool,example}){
 const wrap=el('div','rt-deck'),bar=el('div','rt-bar'),timeline=el('div','rt-rail');
 const heading=el('div','rt-title');
 const reset=key('↶',t('Atgriezties sākumā','Return to start'),()=>seek(0),'rt-reset');
 const play=key('',t('Atskaņot plānu','Play plan'),toggle,'rt-play');
 const clock=el('output','rt-clock','0.0 s');
 const speed=key('1×',t('Atskaņošanas ātrums','Playback speed'),()=>{
  rate=rate===1?2:rate===2 ? .5:1;speed.textContent=rate+'×';
 },'rt-speed');
 const seekBar=el('input','rt-seek');
 seekBar.type='range';seekBar.min=0;seekBar.max=20;seekBar.step=.1;seekBar.value=0;
 seekBar.setAttribute('aria-label',t('Plāna laiks sekundēs','Plan time in seconds'));
 seekBar.oninput=()=>seek(+seekBar.value);
 const marks=el('div','rt-marks');
 for(let i=0;i<=20;i+=5)marks.append(el('span','',i+(i===20?' s':'')));
 timeline.append(seekBar,marks);bar.append(play,reset,clock,timeline,speed);
 const roster=el('div','rt-roster');
 const players=colors.map((color,i)=>{
  const n=key(String(i+1),t('Plānot maršrutu spēlētājam ','Edit route for player ')+(i+1),()=>{
   selected=i+1;selectTool('route');
  },'rt-player rt-c'+(i+1));
  roster.append(n);return n;
 });
 heading.append(el('b','',t('Treniņa plāns','Rehearsal')),roster);
 const caption=el('span','rt-caption',t('Numuri rāda plānotās kustības.','Numbers show planned movement.'));
 heading.append(caption);
 const undo=key('↶ '+t('Atsaukt','Undo'),t('Atsaukt maršruta izmaiņu','Undo route edit'),()=>{
  pause();if(!history.length)return;
  state.routes=history.pop();index=active().points.length-1;
  redraw();change();
 });
 const clear=key(t('Dzēst ceļu','Clear path'),t('Dzēst šī spēlētāja maršrutu','Clear this player’s path'),()=>{
  save();state.routes=state.routes.filter(r=>r.id!==selected);
  index=-1;seek(0);redraw();change();
 });
 const empty=key(t('Visus','Clear all'),t('Noņemt visus maršrutus','Remove all routes'),()=>{
  save();state.routes=[];index=-1;seek(0);redraw();change();
 });
 const restore=key(t('Paraugs','Example'),t('Atjaunot parauga maršrutus','Restore example routes'),()=>{
  save();state.routes=copy(example);selected=1;index=active().points.length-1;seek(0);redraw();change();
 });
 const actions=el('div','rt-actions');
 actions.append(undo,clear,empty);if(example.length)actions.append(restore);tools.append(actions);
 const pointBox=el('div','rt-point'),pointLabel=el('span','rt-info');
 const minus=key('−',t('Punktu pussekundi agrāk','Move point half a second earlier'),()=>shift(-.5));
 const plus=key('+',t('Punktu pussekundi vēlāk','Move point half a second later'),()=>shift(.5));
 const pointTime=el('b','rt-time');
 const remove=key(t('Dzēst punktu','Remove point'),t('Dzēst izvēlēto punktu','Remove selected point'),()=>{
  if(!active().points[index])return;
  save();active().points.splice(index,1);
  state.routes=state.routes.filter(r=>r.points.length);
  index=Math.min(index,active().points.length-1);
  seek(active().points[index]?.[2]??0);redraw();change();
 });
 const notice=el('span','rt-notice');
 notice.setAttribute('role','status');
 pointBox.append(pointLabel,minus,pointTime,plus,remove,notice);
 editor.append(pointBox);
 wrap.append(heading,bar);host.append(wrap);
 const layer=vec('g',{'pointer-events':'none','aria-hidden':'true','class':'rt-overlay'});
 let selected=1,index=-1,rate=1,now=0,playing=false,anim=0,last=0,editing=false,frame,drag=null,items=[],history=[];
 const active=()=>state.routes.find(r=>r.id===selected)??{id:selected,points:[]};
 function save(snapshot=copy(state.routes)){
  history.push(snapshot);if(history.length>60)history.shift();
 }
 function shift(delta){
  const line=active().points,p=line[index];if(!p)return;
  const before=copy(state.routes);
  if(retimePoint(line,index,p[2]+delta)){save(before);seek(p[2]);redraw();change()}
 }
 function pause(){
  if(playing)cancelAnimationFrame(anim);
  playing=false;play.textContent='▶';play.setAttribute('aria-pressed','false');
  play.setAttribute('aria-label',play.title=t('Atskaņot plānu','Play plan'));
 }
 function seek(n){pause();now=clamp(n,0,20);paint()}
 function tick(ms){
  if(!playing)return;
  now=Math.min(20,now+Math.max(0,ms-last)*rate/1000);last=ms;paint();
  if(now>=20)pause();else anim=requestAnimationFrame(tick);
 }
 function toggle(){
  if(playing){pause();return}
  if(!state.routes.length)return;
  if(editing)selectTool('inspect');
  if(now>=20)now=0;
  play.textContent='Ⅱ';play.setAttribute('aria-pressed','true');
  play.setAttribute('aria-label',play.title=t('Pauze','Pause'));
  last=performance.now();playing=true;anim=requestAnimationFrame(tick);
 }
 const tracks=el('div','rt-tracks');
 tracks.append(el('div','rt-track-title',t('Plānotā kustība','Planned movement')));
 const railRows=el('div','rt-track-rows');
 tracks.append(railRows);lanesHost.append(tracks);
 function rebuildTracks(){
  railRows.replaceChildren();tracks.hidden=!state.routes.length;
  for(const item of items){
   const {id,points}=item.route;
   const lane=el('div','rt-track rt-c'+id),who=el('b','',String(id));
   const strip=vec('svg',{viewBox:'0 0 200 12',preserveAspectRatio:'none','aria-hidden':'true'});
   strip.append(vec('rect',{x:0,y:3,width:200,height:6,rx:2,fill:'#243746'}));
   for(let i=1;i<points.length;i++){
    const [x,y,t1]=points[i-1],[u,v,t2]=points[i];
    if(x===u&&y===v)continue;
    strip.append(vec('rect',{x:10*t1,y:3,width:10*(t2-t1),height:6,fill:'currentColor',opacity:.68}));
   }
   for(const p of points)strip.append(vec('path',{d:'M'+p[2]*10+' 2v8',stroke:'currentColor','stroke-width':1.4}));
   item.head=vec('path',{d:'M0 0v12',stroke:'#fff','stroke-width':2});
   strip.append(item.head);
   item.status=el('span','');lane.append(who,strip,item.status);
   railRows.append(lane);
  }
 }
 function paint(){
  clock.textContent=seconds(now);seekBar.value=now.toFixed(1);
  seekBar.setAttribute('aria-valuetext',clock.textContent);
  for(const {marker,route,status,head} of items){
   const {points}=route;
   const i=points.findIndex(p=>p[2]>now);
   const still=i<1||(points[i][0]===points[i-1][0]&&points[i][1]===points[i-1][1]);
   const action=still?t('Pozīcijā','Holding'):t('Kustībā','Moving');
   if(status.textContent!==action)status.textContent=action;
   head.setAttribute('transform','translate('+clamp(now*10,1,199)+' 0)');
   const [x,y]=project(routePosition(route.points,now));
   marker.setAttribute('transform','translate('+x+' '+y+')');
  }
 }
 function project([x,y]){return [frame.x+x*frame.width,frame.y+y*frame.height]}
 function redraw(){
  notice.textContent='';
  const line=active().points,point=line[index];
  pointLabel.textContent=t('Spēlētājs ','Player ')+selected+(point?t(' · Punkts ',' · Point ')+(index+1)+'/'+line.length:'');
  pointTime.textContent=point?seconds(point[2]):'';
  minus.hidden=plus.hidden=remove.hidden=pointTime.hidden=!point;
  minus.disabled=!point||point[2]<=(line[index-1]?.[2]??-.5)+.5;
  plus.disabled=!point||point[2]>=(line[index+1]?.[2]??20.5)-.5;
  undo.disabled=!history.length;clear.disabled=!line.length;
  empty.disabled=play.disabled=reset.disabled=speed.disabled=seekBar.disabled=!state.routes.length;
  if(!state.routes.length)caption.textContent=t('Izvēlies numuru un atzīmē ceļu kartē.','Pick a number, then mark the route on the map.');
  else caption.textContent=t('Numuri rāda plānotās kustības.','Numbers show planned movement.');
  actions.hidden=editor.hidden=!editing;
  players.forEach((b,i)=>{
   b.setAttribute('aria-pressed',editing&&selected===i+1);
   b.classList.toggle('has-route',state.routes.some(r=>r.id===i+1));
  });
  if(!frame)return;
  layer.replaceChildren();items=[];
  const dots=vec('g'),people=vec('g');
  const radius=svg.viewBox.baseVal.height>440?18:13;
  for(const r of state.routes){
   const c=colors[r.id-1],current=editing&&selected===r.id;
   const d=r.points.map((xy,i)=>(i?'L':'M')+project(xy).join(' ')).join(' ');
   const style={d,fill:'none','stroke-linejoin':'round','stroke-linecap':'round'};
   layer.append(vec('path',{...style,stroke:'#07131f','stroke-width':6,opacity:.8}),
    vec('path',{...style,stroke:c,'stroke-width':current?3.5:2.6,'stroke-dasharray':current?'none':'6 6',opacity:editing&&!current ? .48:.98}));
   r.points.forEach((p,i)=>{
    const [cx,cy]=project(p);
    if(current||i===0||i===r.points.length-1){
     const isSelected=current&&index===i;
     if(isSelected)dots.append(vec('circle',{cx,cy,r:radius+5,stroke:'#fff','stroke-width':2,fill:'none'}));
     dots.append(vec('circle',{cx,cy,r:current?6:4,stroke:c,'stroke-width':2.5,fill:'#081422'}));
    }
   });
   const marker=vec('g',{'data-player':r.id});
   marker.append(vec('circle',{r:radius+5,fill:c,opacity:.14}),
    vec('circle',{r:radius,fill:c,stroke:'#081523','stroke-width':2.4}),
    vec('text',{x:0,y:radius*.39,'font-size':radius*1.14,'font-family':'Segoe UI, sans-serif','font-weight':800,'text-anchor':'middle',fill:'#071421'},String(r.id)));
   people.append(marker);items.push({marker,route:r});
  }
  layer.append(dots,people);rebuildTracks();paint();
 }
 function add(xy){
  const before=copy(state.routes),r=active();
  if(!addWaypoint(r,xy)){
   notice.textContent=t('Sasniegta robeža. Maini pēdējā punkta laiku vai dzēs punktu.','Limit reached. Retime the last point or remove one.');return;
  }
  save(before);if(r.points.length===1)state.routes.push(r);
  index=r.points.length-1;seek(r.points[index][2]);redraw();change();
 }
 function cancel(){
  if(!drag)return;
  state.routes=drag.original;drag=null;redraw();
 }
 function down(xy){
  pause();const origin=project(xy),line=active().points;
  const scale=svg.getScreenCTM()?.a||1;
  let hit=-1,nearest=clamp(13/scale,9,38);
  line.forEach((v,i)=>{
   const p=project(v),delta=Math.hypot(p[0]-origin[0],p[1]-origin[1]);
   if(delta<=nearest){hit=i;nearest=delta}
  });
  drag={original:copy(state.routes),hit,xy,moved:false};
  if(hit!==-1){index=hit;seek(line[hit][2]);redraw()}
 }
 function move(xy){
  if(!drag||drag.hit<0)return;
  if(!drag.moved&&Math.hypot((xy[0]-drag.xy[0])*frame.width,(xy[1]-drag.xy[1])*frame.height)<3)return;
  drag.moved=true;
  const p=active().points[drag.hit];
  p[0]=xy[0];p[1]=xy[1];redraw();
 }
 function up(xy){
  if(!drag)return;
  move(xy);const finished=drag;drag=null;
  if(finished.hit<0)add(xy);
  else if(finished.moved){save(finished.original);redraw();change()}
 }
 function keyboard(e,xy){
  const line=active().points;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z')undo.click();
  else if(e.key==='Delete'||e.key==='Backspace')remove.click();
  else if(e.key==='+'||e.key==='=')shift(.5);
  else if(e.key==='-')shift(-.5);
  else if(e.key==='Enter'||e.key===' '){if(!e.repeat)add(xy)}
  else if(e.key==='Escape'){cancel();selectTool('inspect')}
  else if(['[',']'].includes(e.key)&&line.length){
   index=clamp(index+(e.key===']'?1:-1),0,line.length-1);
   seek(line[index][2]);redraw();
  }else return false;
  return true;
 }
 function mode(route){
  cancel();pause();editing=route;
  index=active().points.length-1;redraw();
 }
 const visibility=()=>{if(document.hidden)pause()};
 const beforePrint=()=>pause();
 document.addEventListener('visibilitychange',visibility);
 globalThis.window?.addEventListener('beforeprint',beforePrint);
 pause();redraw();
 return {down,move,up,cancel,mode,keyboard,
  attach(box){frame=box;svg.append(layer);redraw()},
  reset(){history=[];selected=1;index=-1;seek(0);redraw()},
  dispose(){cancel();pause();document.removeEventListener('visibilitychange',visibility);globalThis.window?.removeEventListener('beforeprint',beforePrint)}
 };
}