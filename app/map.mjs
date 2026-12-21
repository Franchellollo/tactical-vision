// Original plans for fictional fixtures. Imported maps always use calibrated XY axes.
const shell='M64 152 H110 V81 H146 L180 47 H288 V65 H347 V34 H492 V69 H536 L570 43 H678 L740 105 V160 H766 V253 H702 V321 H665 L623 363 H521 V327 H482 V400 H360 V364 H299 L238 399 H163 V363 H114 V271 H66 Z';
const blocks=[
'M82 167H129V113H166V189H137V224H82Z','M180 64H276V86H251V103H178Z',
'M284 85H342V134H320V197H258V169H283Z','M369 50H472V92H447V77H395V94H369Z',
'M364 126H472V163H454V195H388V161H364Z','M501 92H550V124H573V154H510V206H485V111Z',
'M575 62H668L721 115V147H690V131H649V97H575Z','M693 179H750V237H682V212H693Z',
'M511 247H564V215H591V282H563V312H510Z','M611 247H646V266H687V303H651L609 345H550V328H611Z',
'M344 234H372V301H455V332H420V347H369V315H323V263H344Z','M206 246H288V297H262V315H221V294H206Z',
'M132 261H166V326H202V347H132Z','M287 330H318V350H273Z','M394 362H460V384H394Z',
'M252 111H275V131H252Z','M618 104H639V127H618Z','M459 228H478V258H459Z'
];
const relay='M60 181L136 105H218V58H337V91H490V49H641V98H704V151L762 209V293H688V350H580V391H467V338H354V395H256V343H161L134 316H60Z';
const relayBlocks=[
'M77 189L144 122H199V155H148V189Z','M75 248H131V273H155V309H75Z','M234 74H322V147H304V175H265V130H234Z',
'M346 109H377V167H351V217H306V184H346Z','M165 305H225V338H176Z','M250 253H303V325H274V303H250Z',
'M273 350H332V377H273Z','M357 236H476V267H452V302H390V265H357Z','M508 68H622V128H579V110H508Z',
'M483 154H563V180H535V211H483Z','M588 146H643V115H689V161H661V176H588Z','M700 182L743 222V270H700Z',
'M529 248H564V283H590V331H525Z','M489 340H560V370H489Z','M629 305H665V328H629Z','M306 278H336V308H306Z'
];
const crates=[[130,84],[111,230],[169,211],[178,304],[301,220],[353,100],[381,172],[449,106],[496,210],[571,109],[656,241],[481,322],[317,340],[430,334]];
function architecture(variant){
 const outline=variant?relay:shell, walls=variant?relayBlocks:blocks;
 return '<path d="'+outline+'" fill="#28404c" stroke="#526977" stroke-width="2"/><path d="'+outline+'" fill="url(#grid)"/>'+
 walls.map(w=>'<path d="'+w+'" fill="#0b131d" stroke="#182630" stroke-width="4" transform="translate(0 4)"/><path d="'+w+'" fill="url(#hatch)" stroke="#66808d" stroke-width="1.1"/>').join('')+
 (variant?[[208,126],[149,266],[319,215],[420,218],[610,315],[572,225],[469,112],[342,330]]:crates).map(([x,y])=>'<g transform="translate('+x+' '+y+')" stroke="#78909b" stroke-width="0.9"><rect width="17" height="17" rx="1" fill="#162632"/><path d="M1 1L16 16M1 16L16 1"/></g>').join('')+
 (variant?'':'<g stroke="#607785" fill="none" stroke-width="1.5"><path d="M321 141h40m-40 5h40m-40 5h40m-40 5h40m-40 5h40M574 280h33m-33 6h33m-33 6h33m-33 6h33m-33 6h33M282 304h38m-38 6h38m-38 6h38m-38 6h38"/></g>')+
 '<g font-family="monospace" text-anchor="middle" fill="#89a2ad" font-weight="600" font-size="12" letter-spacing="2"><text x="419" y="21">DEF</text><text x="419" y="427">ATK</text></g>';
}
const svgNS='http://www.w3.org/2000/svg';
const add=(parent,tag,attrs,text)=>{
 const n=document.createElementNS(svgNS,tag);
 for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
 if(text!=null)n.textContent=text;
 parent.appendChild(n);return n;
};
// Keep the full-map coordinate scale uniform. Zoom crops around the active
// circle, shifting the crop at an edge so we never invent space outside bounds.
function viewport(map,active,zoom,labelWidth,compact){
 const [x0,y0,x1,y1]=map.bounds,w=x1-x0,h=y1-y0;
 const width=840-2*labelWidth-(compact?114:140),height=compact?570:348;
 const full=Math.min(width/w,height/h);
 const target=map.zones.find(z=>z.name===active);
 const scale=zoom&&target?Math.max(full,Math.min(full*24,height/(target.r*3.25))):full;
 const crop=(a,b,c,range)=>Math.max(a,Math.min(b-range,c-range/2));
 const dx=Math.min(width/scale,w),dy=Math.min(height/scale,h);
 const xmin=crop(x0,x1,target?.x??x0,dx),ymin=crop(y0,y1,target?.y??y0,dy);
 const left=(compact?457:450)-dx*scale/2,top=(compact?397:225)-dy*scale/2;
 const right=left+dx*scale,bottom=top+dy*scale;
 const project=p=>[left+(p.x-xmin)*scale,bottom-(p.y-ymin)*scale];
 const visible=(x,y)=>x>=left-1e-5&&x<=right+1e-5&&y>=top-1e-5&&y<=bottom+1e-5;
 return {compact,left,top,right,bottom,xmin,ymin,dx,dy,scale,project,visible};
}

function axes(svg,{compact,left,top,right,bottom,xmin,ymin,dx,dy}){
 const grid=add(svg,'g',{'pointer-events':'none','aria-hidden':'true'});
 add(grid,'rect',{x:left,y:top,width:right-left,height:bottom-top,fill:'url(#xy-field)',stroke:'#557080','stroke-width':compact?2:1});
 for(let i=1;i<16;i++){
  const x=left+(right-left)*i/16,y=bottom-(bottom-top)*i/16;
  add(grid,'path',{d:'M'+x+' '+top+'V'+bottom+'M'+left+' '+y+'H'+right,stroke:'#7399b5','stroke-opacity':i%4?'.075':'.22','stroke-width':compact?1.8:1});
 }
 const ticks=add(svg,'g',{'pointer-events':'none'});
 for(const horizontal of [true,false]){
  const span=horizontal?right-left:bottom-top,step=(horizontal?dx:dy)/4;
  const digits=Math.max(0,Math.min(16,Math.ceil(-Math.log10(step))+1));
  const values=Array.from({length:5},(_,i)=>String(Number(((horizontal?xmin:ymin)+i*step).toFixed(digits))));
  const longest=Math.max(...values.map(t=>t.length));
  const font=compact?23:13;
  const space=horizontal?longest*font*.64+14:font+10;
  const stride=span>=space*4?1:span>=space*2?2:span>=space?4:0;
  for(let i=0;i<5;i++){
   const x=horizontal?left+span*i/4:left-10,y=horizontal?bottom+(compact?38:24):bottom-span*i/4+font*.33;
   const show=stride?i%stride===0:i===2;
   const tick=add(ticks,'g',{class:'axis',visibility:show?'visible':'hidden'});
   add(tick,'path',{d:horizontal?'M'+x+' '+bottom+'v6':'M'+left+' '+(bottom-span*i/4)+'h-6',stroke:'#7a9aae','stroke-width':compact?2:1});
   add(tick,'text',{x,y,'font-size':font,'text-anchor':horizontal?'middle':'end',
     stroke:'#0f1b27','stroke-width':4,'paint-order':'stroke',
     ...(values[i].length*font*.62>(horizontal?160:65)?{textLength:horizontal?160:65,lengthAdjust:'spacingAndGlyphs'}:{})},values[i]);
  }
 }
 return ticks;
}

// The bar and glyphs are screen-space guides, with the length calculated
// from the actual transform each time the selected zone or viewport changes.
function guides(svg,scale,compact,lv){
 const group=add(svg,'g',{class:'map-guides',fill:'#c0d5df','pointer-events':'none','font-family':'monospace','font-weight':600,'font-size':compact?25:15});
 const maxUnits=(compact?154:112)/scale;
 const mag=10**Math.floor(Math.log10(maxUnits));
 const units=Number((([5,2].find(n=>n*mag<=maxUnits)??1)*mag).toPrecision(8));
 const px=units*scale;
 const bar=add(group,'g',{class:'map-scale',transform:compact?'translate(22 80)':'translate(34 37)'});
 const label=units+' XY';
 add(bar,'title',{},(lv?'Mērogs · ':'Scale · ')+label+(lv?' vienības':' units'));
 add(bar,'line',{x1:0,x2:px,y1:0,y2:0,stroke:'#b4cbd8','stroke-width':compact?5:3,'data-units':units});
 add(bar,'path',{d:'M0 0H'+px/2+'M0 0v-7M'+px/2+' 0v-5M'+px+' 0v-7',fill:'none',stroke:'#76f3cb','stroke-width':compact?5:3});
 add(bar,'text',{x:compact?px+18:0,y:compact?7:-12},label);
 const axes=add(group,'g',{transform:compact?'translate(718 78) scale(1.7)':'translate(743 38)'});
 add(axes,'title',{},lv?'X aug pa labi, Y aug uz augšu':'X increases rightwards, Y upwards');
 add(axes,'path',{d:'M-4 -16l4 -6 4 6M0 -22V0H30l-6 -4M30 0l-6 4',fill:'none',stroke:'#92b4c9','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'});
 add(axes,'text',{x:-8,y:-14,'text-anchor':'end','font-size':14},'+Y');
 add(axes,'text',{x:35,y:4,'font-size':14},'+X');
}

// Render halos in separate paths by local occupancy. The exact plotted
// positions are never replaced with bin centres, even in the background.
function backdrop(layer,view,context){
 const bins=new Map();
 for(const point of context){
  const [x,y]=view.project(point);
  if(!view.visible(x,y))continue;
  const cell=Math.floor(x/12)+','+Math.floor(y/12);
  if(!bins.has(cell))bins.set(cell,[]);
  bins.get(cell).push('M'+x.toFixed(2)+' '+y.toFixed(2)+'h0');
 }
 if(!bins.size)return;
 const g=add(layer,'g',{'aria-hidden':'true','pointer-events':'none',stroke:'#89bee7','stroke-linecap':'round'});
 const levels=[[],[],[]];
 for(const bin of bins.values())levels[bin.length>5?2:bin.length>1?1:0].push(bin.join(''));
 levels.forEach((paths,i)=>{
  if(!paths.length)return;
  const d=paths.join('');
  add(g,'path',{d,'stroke-width':view.compact?12:9,opacity:[.06,.10,.15][i]});
  add(g,'path',{d,'stroke-width':view.compact?4.8:3.3,opacity:[.29,.43,.58][i]});
 });
}

// Visual only. Never count these positions in the foreground totals, heat,
// hit targets or keyboard traversal. Preserve coincident positions.
function references(layer,view,project,points,lv){
 const marks=[],r=view?.compact?12:8;
 for(const p of points){
  if(!Number.isFinite(p?.x)||!Number.isFinite(p.y))continue;
  const [x,y]=project(p);
  if(view&&!view.visible(x,y))continue;
  marks.push('M'+x+' '+(y-r)+'l'+r+' '+r+' -'+r+' '+r+' -'+r+' -'+r+'Z');
 }
 if(!marks.length)return;
 const label=(lv?'Atskaites pozīcijas · ':'Reference origins · ')+marks.length;
 const g=add(layer,'g',{class:'reference-points','pointer-events':'none',role:'img','aria-label':label,fill:'none','stroke-linejoin':'round'});
 add(g,'title',{},label);
 const d=marks.join('');
 add(g,'path',{d,stroke:'#130c24','stroke-width':view?.compact?6:4,opacity:.8});
 add(g,'path',{d,stroke:'#c6acff','stroke-width':view?.compact?3.5:2.2});
}

function control(node,label,pressed,action,tab=0){
 node.setAttribute('role','button');
 node.setAttribute('aria-label',label);
 node.setAttribute('aria-pressed',String(pressed));
 node.setAttribute('tabindex',tab);
 node.addEventListener('keydown',e=>{
  if(e.key==='Enter'||e.key===' '){e.preventDefault();action()}
 });
 add(node,'title',{},label);
}

function zonesXY(svg,layer,view,zones,active,width,selectZone,lv){
 const ordered=zones.map((zone,id)=>{
  const [x,y]=view.project(zone);
  return {x,y,id,zone,r:zone.r*view.scale,on:zone.name===active};
 }).sort((a,b)=>a.x-b.x);
 const lines=add(svg,'g',{'pointer-events':'none',fill:'none','aria-hidden':'true'});
 // Allocate independent side columns, preserving top-to-bottom order even
 // when several zone centres coincide. Off-screen zones remain navigable.
 const mid=Math.ceil(ordered.length/2);
 const {compact}=view,edge=compact?10:23,height=compact?68:34;
 const first=compact?143:66,last=compact?649:381,gap=height+10;
 for(const left of [true,false]){
  const group=(left?ordered.slice(0,mid):ordered.slice(mid)).sort((a,b)=>a.y-b.y);
  const x=left?edge+width/2:840-edge-width/2;
  let next=first;
  for(const [i,{zone,y,x:cx,r,on,id}] of group.entries()){
   const cy=Math.min(last-gap*(group.length-i-1),Math.max(next,y));
   next=cy+gap;
   const visible=view.visible(cx,y);
   if(visible){
    const start=x+(left?1:-1)*width/2;
    const length=Math.hypot(start-cx,cy-y),ratio=Math.min(.95,r/length);
    add(lines,'path',{d:'M'+start+' '+cy+'L'+(cx+(start-cx)*ratio)+' '+(y+(cy-y)*ratio),
     stroke:on?'#76f3cb':'#7d9db4','stroke-width':(on?1.6:1)*(compact?1.55:1),opacity:on ? .8 : .5});
   }
   const g=add(svg,'g',{class:'zone-tag'+(on?' current':''),opacity:visible?1:.75,'data-zone':id});
   const label=(lv?'Izvēlēties zonu ':'Select zone ')+zone.name;
   const choose=()=>{selectZone(zone.name);svg.querySelector('[data-zone="'+id+'"]')?.focus({preventScroll:true})};
   control(g,label,on,choose);
   g.addEventListener('click',()=>selectZone(zone.name));
   add(g,'rect',{x:x-width/2,y:cy-height/2,width,height,rx:compact?13:7});
   const name=Array.from(zone.name),short=name.length>13?name.slice(0,12).join('')+'…':zone.name;
   const text=add(g,'text',{x,y:cy+(compact?9:5),'text-anchor':'middle'});
   if(compact)add(text,'tspan',{'font-size':26},short);
   else text.textContent=short;
   if(text.getComputedTextLength?.()>width-14){
    text.setAttribute('textLength',width-14);text.setAttribute('lengthAdjust','spacingAndGlyphs');
   }
  }
 }
 for(const {zone,x,y,r,on} of ordered.sort((a,b)=>Number(a.on)-Number(b.on))){
  const ring=add(layer,'circle',{cx:x,cy:y,r,class:on?'ring active':'ring'});
  ring.addEventListener('click',()=>selectZone(zone.name));
  add(ring,'title',{},zone.name);
  if(on){
   const outline=add(layer,'g',{transform:'translate('+x+' '+y+')',fill:'none',stroke:'#76f3cb','pointer-events':'none'});
   add(outline,'circle',{r:r+4,'stroke-opacity':.27});
   const ticks=[0,90,180,270];
   for(const a of ticks)add(outline,'path',{d:'M0 '+(r+1)+'v6',transform:'rotate('+a+')','stroke-width':compact?3:2});
  }
 }
}

function roundCaption(svg,row,visible,lv,compact){
 if(!row)return;
 const hits=row.hits;
 const parts=[(lv?'Raunds ':'Round ')+row.round,(lv?'Lietojumi ':'Casts ')+hits.length];
 const seconds=h=>String(Number(h.t.toFixed(2)))+' s';
 if(hits.length)parts.push(seconds(hits[0])+(hits.length>1?' – '+seconds(hits.at(-1)):''));
 if(visible<hits.length)parts.push((lv?'Ārpus skata ':'Outside view ')+(hits.length-visible));
 const title=add(svg,'text',{x:420,y:compact?30:28,'text-anchor':'middle',fill:'#a5f8df','font-size':compact?25:16,'font-weight':600},parts.join('   ·   '));
 const max=compact?790:490;
 if(title.getComputedTextLength?.()>max){
  title.setAttribute('textLength',max);title.setAttribute('lengthAdjust','spacingAndGlyphs');
 }
}

// Use a taller chart on phones. Reproject only when crossing the width
// threshold. Never alter the user's selection or the underlying coordinates.
const mapViews=new WeakMap();
const resizer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(entries=>{
 for(const {target,contentRect} of entries){
  const state=mapViews.get(target);
  if(state&&contentRect.width>0&&state.compact!==(target.clientWidth<=554))draw(target,state.options);
 }
});
export function draw(svg,options){
 const {map,demo,active,rows,focus,chosen,density,selectZone,pickPoint,lv,context=[],zoom=false,referencePoints=[]}=options;
 const compact=!demo&&svg.clientWidth>0&&svg.clientWidth<=554;
 if(!demo){
  if(!mapViews.has(svg))resizer?.observe(svg);
  mapViews.set(svg,{compact,options});
 }else if(mapViews.delete(svg))resizer?.unobserve(svg);
 svg.setAttribute('viewBox',compact?'0 0 840 744':'0 0 840 440');
 const zones=map.zones;
 const chars=Math.max(...zones.map(z=>Array.from(z.name).length));
 const labelWidth=compact?Math.max(76,Math.min(162,chars*16+20)):Math.max(56,Math.min(144,chars*10+22));
 const view=demo?null:viewport(map,active,zoom,labelWidth,compact);
 const [x0,y0,x1,y1]=map.bounds;
 const scale=demo?Math.min(840/(x1-x0),440/(y1-y0)):view.scale;
 const proj=demo?p=>[420+(p.x-(x0+x1)/2)*scale,220-(p.y-(y0+y1)/2)*scale]:view.project;
 // No data strings in markup. Dynamic labels use textContent.
 svg.innerHTML='<defs><pattern id="grid" width="21" height="21" patternUnits="userSpaceOnUse"><path d="M21 0H0V21" fill="none" stroke="#88adc6" stroke-opacity=".16"/></pattern><pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="#15222f"/><path d="M0 7L7 0" stroke="#243440" stroke-width="1"/></pattern><radialGradient id="xy-field"><stop stop-color="#142d3e"/><stop offset="1" stop-color="#0d1b29"/></radialGradient><radialGradient id="warm"><stop stop-color="#ffdf73" stop-opacity=".85"/><stop offset=".38" stop-color="#ff8d48" stop-opacity=".46"/><stop offset="1" stop-color="#ff5833" stop-opacity="0"/></radialGradient></defs>'+(demo?'<rect width="840" height="440" fill="url(#grid)"/>'+architecture(map.name==='Relay'):'');
 let marks=svg;
 if(!demo){
  add(svg,'desc',{},lv?'Ar bultiņām pārvietojies starp punktiem. Ar Enter izvēlies raundu.':'Use arrow keys to navigate points. Press Enter to select a round.');
  const ticks=axes(svg,view);
  const clip=add(svg,'clipPath',{id:'xy-frame'});
  add(clip,'rect',{x:view.left,y:view.top,width:view.right-view.left,height:view.bottom-view.top});
  const layer=add(svg,'g',{'clip-path':'url(#xy-frame)'});
  backdrop(layer,view,context);
  zonesXY(svg,layer,view,zones,active,labelWidth,selectZone,lv);
  svg.appendChild(ticks);
  marks=add(svg,'g',{});
 }
 guides(svg,scale,compact,lv);
 const positions=new Map();
 if(demo)for(const zone of zones){
   const [cx,cy]=proj(zone),r=zone.r*scale;
   const on=zone.name===active;
   const ring=add(svg,'circle',{cx,cy,r,class:on?'ring active':'ring'});
   ring.addEventListener('click',()=>selectZone(zone.name));
 }
 const points=[];
 for(const [i,row] of rows.entries()){
   if(focus&&i!==chosen)continue;
   for(const hit of row.hits){
    const [x,y]=proj(hit);
    if(view&&!view.visible(x,y))continue;
    points.push({x,y,hit,row,i,index:points.length});
    const k=Math.round(x/8)+','+Math.round(y/8);if(!positions.has(k))positions.set(k,{x,y,n:0});
    positions.get(k).n++;
   }
 }
 if(!demo)roundCaption(svg,rows[chosen],points.filter(p=>p.i===chosen).length,lv,compact);
 if(density){
  const heat=demo?svg:add(marks,'g',{'clip-path':'url(#xy-frame)'});
  for(const p of positions.values())add(heat,'circle',{cx:p.x,cy:p.y,r:36,opacity:Math.min(.9,.38*Math.sqrt(p.n)),fill:'url(#warm)','pointer-events':'none'});
 }
 references(marks,view,proj,referencePoints,lv);
 const dots=[],selected=Math.max(0,points.findIndex(p=>p.i===chosen));
 const mark=(p,highlight)=>{
   const {x,y,row,i,hit}=p;
   if(highlight){
    add(marks,'circle',{cx:x,cy:y,r:compact?18:12,fill:'#96f9da','fill-opacity':'.19',stroke:'#b9ffdf','stroke-width':'1.4','pointer-events':'none'});
    add(marks,'path',{d:'M-18 0h8m20 0h8M0 -18v8m0 20v8',transform:'translate('+x+' '+y+') scale('+(compact?1.5:1)+')',stroke:'#b9ffdf','stroke-width':'1.4','pointer-events':'none'});
   }
   const dot=add(marks,'circle',{cx:x,cy:y,r:(highlight?5:density?4:5)*(compact?1.5:1),fill:highlight?'#92ffdc':'#ffd385',class:'event-point'});
   const label=row.matchId+' / R'+row.round+' · '+hit.t+' s · X '+hit.x+'  Y '+hit.y;
   if(demo)add(dot,'title',{},label);
   else{
    dots[p.index]=dot;
    dot.setAttribute('data-point',p.index);
    control(dot,label,highlight,()=>{
     pickPoint(i);svg.querySelector('[data-point="'+p.index+'"]')?.focus({preventScroll:true});
    },p.index===selected?0:-1);
    dot.addEventListener('keydown',e=>{
     const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1}[e.key];
     if(!delta)return;
     e.preventDefault();
     const next=dots[(p.index+delta+dots.length)%dots.length];
     dot.setAttribute('tabindex',-1);next.setAttribute('tabindex',0);next.focus({preventScroll:true});
    });
   }

   dot.addEventListener('click',()=>pickPoint(i));
 };
 for(const point of points)if(point.i!==chosen)mark(point,false);
 for(const point of points)if(point.i===chosen)mark(point,true);
 if(!demo)return;
 for(const zone of zones){
  const [px,py]=proj(zone);
  const x=Math.min(763,Math.max(77,px)),y=Math.max(21,Math.min(416,py-zone.r*scale-22));
  const g=add(svg,'g',{class:'zone-tag'+(zone.name===active?' current':'')});
  const name=zone.name.length>16?zone.name.slice(0,14)+'…':zone.name,w=name.length*8.6+27;
  add(g,'rect',{x:x-w/2,y:y-13,width:w,height:25,rx:5});
  add(g,'text',{x,y:y+4,'text-anchor':'middle'},name);
  add(g,'title',{},(lv?'Izvēlēties zonu ':'Select zone ')+zone.name);
  g.addEventListener('click',()=>selectZone(zone.name));
 }
}
