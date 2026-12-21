// Private mode only receives a normalized, in-memory report from its own server.
// Importing this module never requests data in demo or offline mode.
export async function loadLocal(){
 const response=await fetch('/local/scout',{method:'POST',headers:{'X-Tactical-View':'local'},cache:'no-store',credentials:'omit',redirect:'error'});
 if(!response.ok)throw Error('Local report unavailable');
 return response.json();
}
function el(tag,css,text){
 const node=document.createElement(tag);
 if(css)node.className=css;
 if(text!=null)node.textContent=text;
 return node;
}
export function localInfo(body,a,tr){
 body.append(el('h3','',tr('Atskaites sērija','Reference series')));
 const overview=el('div','pilotInfo');
 for(const [label,value] of [
  [tr('Spēles','Games'),a.games],
  [tr('Raundi','Rounds'),a.rounds],
  [tr('Analizētie lietojumi','Casts included'),a.plotted],
  [tr('Novērojumi bez lietojuma','Zero-cast observations'),a.zero]
 ]){
  const block=el('div');
  block.append(el('strong','',value),el('span','',label));
  overview.append(block);
 }
 body.append(overview);
 const sections=[
  [tr('Datu kvalitāte','Data quality'),tr(
   'No '+a.uses+' GRID aktivizācijām '+a.located+' ir droša pozīcija. Neprecīzas pozīcijas vai trūkstošas saites · '+(a.unreliable+a.missing)+'. Izslēgti '+a.excluded+' no '+a.observations+' novērojumiem, ieskaitot citus tās pašas spējas lietojumus attiecīgajā spēlētāja raundā.',
   a.located+' of '+a.uses+' GRID casts have a usable origin. Unreliable or missing positions · '+(a.unreliable+a.missing)+'. Excluded '+a.excluded+' of '+a.observations+' player-ability-rounds, including other casts from each affected observation.')],
  [tr('Papildu signāli','Supplemental signals'),tr(
   'Bez atbilstoša GRID notikuma · '+a.supplementalOnly+'. Raunda laikā · '+a.extraInRound+'. Šie signāli nepalielina lietojumu skaitu. Ja iespējams noteikt raundu, spēlētāju un spēju, attiecīgo novērojumu izslēdzam.',
   'Unlinked signals · '+a.supplementalOnly+'. Within a round · '+a.extraInRound+'. They never count as casts. An identifiable player-ability-round with such a signal is excluded.')],
  [tr('Tikai lokālai analīzei','Local analysis only'),tr(
   'Avots ir Cloud9 un GRID hakatona datu kopa. Pirmdati paliek ārpus projekta. Nekopīgo šo skatu publiski.',
   'VALORANT series from the Cloud9 hackathon GRID dataset. Source data stays outside the project. Keep this view private.')],
 ];
 for(const [heading,copy] of sections)body.append(el('h3','',heading),el('p','',copy));
}
export function rankingBlock(entries, active, tr, side, select, all=false){
 const container=el('div',all?'allPlays':'quickPlays');
 for(const [idx,entry] of entries.entries()){
  const f=entry.filter;
  const btn=el('button','playChoice');
  const label=f.team+' / '+f.map+' / '+side(f.side)+' / '+f.player+' / '+f.ability+' / '+f.zone+' / '+entry.count+' '+tr('no','of')+' '+entry.total;
  btn.title=label;
  btn.setAttribute('aria-label',label);
  btn.setAttribute('aria-pressed',String(Object.keys(f).every(k=>active[k]===f[k])));
  const pair=el('span','playWho');
  pair.append(el('b','',f.player+' · '+f.ability),el('small','',f.map+' / '+side(f.side)+' / '+f.zone+(all?' / '+f.team:'')));
  const num=el('span','playRate');
  num.append(el('b','',entry.percent+'%'),el('small','',entry.count+' / '+entry.total));
  btn.append(el('span','playRank',String(idx+1).padStart(2,'0')),pair,num);
  btn.onclick=()=>select(f);
  container.append(btn);
 }
 return container;
}
export function preparation(result,filter,lv) {
 // Match-level suggestion, not a forecast. History with no observed cast
 // must not be interpreted as evidence that the site itself is clear.
 if(result.total<6||result.count<3||result.count*2<result.total||filter.from!==0||filter.to!==20)return '';
 const zone=filter.zone;
 const times=result.rounds.filter(r=>r.match).map(r=>r.hits.find(p=>Math.hypot(p.x-result.area.x,p.y-result.area.y)<=result.area.r).t).sort((a,b)=>a-b);
 const a=Math.floor(times[Math.floor((times.length-1)*.25)]),b=Math.ceil(times[Math.ceil((times.length-1)*.75)]);
 const span=a===0&&b===1?(lv?'pirmajā sekundē':'in the first second'):a===b?(lv?'ap '+a+'. sekundi':'around '+a+' s'):(lv?'no '+a+'. līdz '+b+'. sekundei':'from '+a+' to '+b+' s');
 if(filter.side==='defense')return lv?
  'Uzbrukumā pārbaudi '+zone+' pirms ieejas. Treniņā salīdzini ātru ieeju ar nogaidīšanu. Pievērs uzmanību spējas lietojumam '+span+'.':
  'Scout '+zone+' before entry. In practice, compare a quick entry with a delayed one. Watch for the cast '+span+'.';
 return lv?'Aizsardzībā norīko vienu spēlētāju novērot '+zone+' '+span+'. Pirms rotācijas pārbaudi, vai seko arī citi spēlētāji.':
  'Have one defender watch '+zone+' '+span+'. Look for a second sign of pressure before rotating.';
}


// The feed is deliberately a sequence of observations. We don't infer movement
// or a landing point between samples, and only show already validated casts.
export function eventFeed(data,row) {
 const selected=data.rounds.filter(r=>r.matchId===row.matchId && r.map===row.map && r.round===row.round);
 const items=[];
 for(const r of selected)if(r.valid){
  for(const p of r.casts)items.push({player:r.player,team:r.team,ability:r.ability,side:r.side,...p});
 }
 return {items:items.sort((a,b)=>a.t-b.t),omitted:selected.filter(r=>!r.valid).length};
}

export function inspectRound(body,data,row,zone,tr){
 const {items,omitted}=eventFeed(data,row);
 const map=data.maps.find(m=>m.name===row.map);
 const [x0,y0,x1,y1]=map.bounds;
 const modal=body.closest('dialog');
 modal.classList.add('theater');
 let timer;
 let i=items.findIndex(p=>p.player===row.player&&p.team===row.team&&p.ability===row.ability&&row.hits.some(c=>c.t===p.t&&c.x===p.x&&c.y===p.y));
 if(i<0)i=Math.max(0,items.findIndex(p=>p.t>=0));
 const area=el('div','film');
 const pane=el('div','reel'),controls=el('div','steps');
 const list=el('div','momentList');
 const note=el('div','caps',tr('Abas komandas · viss raunds','Both teams · full round'));
 const status=el('div','moment');
 const slider=el('input');slider.type='range';slider.min=0;slider.max=Math.max(0,items.length-1);slider.step=1;
 slider.setAttribute('aria-label',tr('Notikums','Event'));
 const makeButton=(name,action,cls='outline')=>{
  const btn=el('button',cls,name);btn.type='button';btn.onclick=action;return btn;
 };
 const prev=makeButton('←',()=>pick(i-1)), next=makeButton('→',()=>pick(i+1));
 prev.setAttribute('aria-label',tr('Iepriekšējais notikums','Previous event'));
 next.setAttribute('aria-label',tr('Nākamais notikums','Next event'));
 const runLabel=tr('Secīgi ▸','Step through ▸');
 const play=makeButton(runLabel,()=>{
   if(timer){stop();return}
   if(i===items.length-1)i=0;
   renderFrame();
   play.textContent=tr('Apturēt','Pause');
   timer=setInterval(()=>{
    if(i+1<items.length){i++;renderFrame()}
    if(i===items.length-1)stop();
   },1000);
 },'accent');
 function stop(){clearInterval(timer);timer=null;play.textContent=runLabel}
 modal.addEventListener('close',()=>{stop();modal.classList.remove('theater')},{once:true});
 area.append(pane,list);
 body.append(area);
 if(!items.length){pane.append(el('p','',tr('Nav drošu lietojumu šajā raundā.','No reliable casts this round.')));return}
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 400 360');
 svg.setAttribute('role','img');
 const scale=Math.min(368/(x1-x0),326/(y1-y0));
 const px=p=>200+(p.x-(x0+x1)/2)*scale,py=p=>180-(p.y-(y0+y1)/2)*scale;
 function shape(tag,attrs){
  const n=document.createElementNS(svg.namespaceURI,tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  svg.append(n);return n;
 }
 const col=p=>p.side==='defense'?'#77f1ca':'#ffb879';
 const text=p=>p.side==='defense'?tr('Aizsardzība','Defense'):tr('Uzbrukums','Attack');
 const sec=p=>(p.t<0?'−':'')+Math.abs(p.t).toFixed(2)+' s';
 const btns=items.map((p,j)=>{
  const btn=makeButton('',()=>pick(j),'momentChoice '+p.side);
  btn.append(el('span','stamp',sec(p)),el('b','',p.player),el('span','',p.ability));
  btn.setAttribute('title',p.team+' · '+text(p)+' · '+p.ability);
  list.append(btn);
  return btn;
 });
 function pick(n){stop();i=Math.max(0,Math.min(n,items.length-1));renderFrame()}
 slider.oninput=()=>pick(Number(slider.value));
 controls.append(prev,play,next,slider);
 pane.append(note,svg,status,controls,el('div','filmNote',tr('Viens notikums sekundē. Punkti rāda aktivizēšanas vietas.','One event per second. Dots show cast origins.')+' '+tr('Izlaisti novērojumi','Omitted observations')+' · '+omitted));
 function renderFrame(){
  const cur=items[i];
  svg.replaceChildren();
  svg.setAttribute('aria-label',sec(cur)+' · '+cur.player+' · '+cur.ability);
  shape('rect',{x:px({x:x0}),y:py({y:y1}),width:(x1-x0)*scale,height:(y1-y0)*scale,fill:'none',stroke:'#334c63'});
  for(const z of map.zones){
   const selected=z.name===zone.name;
   shape('circle',{cx:px(z),cy:py(z),r:z.r*scale,fill:'none',stroke:selected?'#b5cfe6':'#38546d','stroke-dasharray':'4 4'});
   const label=shape('text',{x:px(z),y:py(z)-z.r*scale-4,fill:selected?'#d8ecff':'#8ba4b5','text-anchor':'middle','font-size':11});
   label.textContent=z.name;
  }
  for(const p of items.slice(0,i)){
   shape('circle',{cx:px(p),cy:py(p),r:3.6,fill:col(p),opacity:.48});
  }
  shape('circle',{cx:px(cur),cy:py(cur),r:12,fill:col(cur),'fill-opacity':.14,stroke:col(cur),'stroke-width':1.4});
  shape('circle',{cx:px(cur),cy:py(cur),r:5,fill:col(cur),stroke:'#fff'});
  const header=el('b',cur.side,sec(cur)+' · '+cur.player+' / '+cur.ability);
  status.replaceChildren(header,el('span','',cur.team+' · '+text(cur)+' · '+(i+1)+' / '+items.length));
  prev.disabled=i===0;next.disabled=i===items.length-1;play.disabled=items.length===1;
  slider.value=i;
  btns.forEach((b,j)=>b.setAttribute('aria-current',String(j===i)));
  list.scrollTop=btns[i].offsetTop-(list.clientHeight-btns[i].offsetHeight)/2;
 }
 renderFrame();
}
