import {validate,scout,contains} from './metrics.mjs';
import {compareGames,comparisonNote,gameCards,suggestZone,openingTiming} from './compare.mjs';
import {example} from './demo.mjs';
import {demoOpposition} from './insights.mjs';
import {latePanel,selfPanel,coachSheet} from './review.mjs';
import {mountReplay} from './replay.mjs';
import {draw} from './map.mjs';
import {mountBoard} from './board.mjs';
import {pregameProfiles,prepPanel} from './pregame.mjs';
import {readout,patterns} from './coach.mjs';
import {loadLocal,localInfo,rankingBlock,preparation,inspectRound} from './scouting.mjs';
const $=s=>document.querySelector(s);
const element=(tag,cls='',txt)=>{
 const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;
};
const click=(s,fn)=>{$(s).onclick=fn};
const demoData=validate(example());
const initial=new URLSearchParams(location.search).get('view');
let panel=['prep','board','self','replay'].includes(initial)?initial:'',beforeSheet='',stopReplay=null,pinned=null;
const boards=new Map();
function leaveExtra(){
 if(stopReplay)stopReplay();
 stopReplay=null;
 const host=$('#extra');if(host)host.replaceChildren();
 const wasSelf=panel==='self'||panel==='prep';
 panel='';
 if(wasSelf)syncOptions();
}
function jumpPanel(name){
 if(privateView&&name==='brief')return;
 const prev=panel;
 leaveExtra();panel=name;
 if(name==='brief')beforeSheet=prev;
 if(name==='self'||name==='prep'){view='scout';syncOptions()}
 render();
 if(name)window.scrollTo(0,0);
}
function pickLate(row){
 const e=study.entries.find(x=>x.sample.rounds.includes(row));
 if(!e)return;
 pinned=row;selectedGame=e;result=e.sample;focus=true;zoom=false;chosen=e.sample.rounds.indexOf(row);
 render();$('#mapTitle').scrollIntoView({block:'center'});
}
function boardFor(h){
 const key=JSON.stringify([filter.team,filter.map,filter.side,h.player,h.ability]);
 if(!boards.has(key))boards.set(key,{});
 return boards.get(key);
}
function boardRound(row){
 leaveExtra();mode=1;view='scout';comparing=true;filter.zone=row.zone;manualZone=true;
 focus=false;chosen=-1;page=0;selectedGame=null;update();
 const entry=study.entries.find(e=>e.id===row.matchId&&e.sample.total);
 const chosenRow=entry?.sample.rounds.find(r=>r.round===row.round);
 if(chosenRow)pickLate(chosenRow);
}
function setProfile(h){
 mode=1;Object.assign(filter,{player:h.player,ability:h.ability,zone:h.zone});manualZone=true;
 focus=false;chosen=-1;page=0;selectedGame=null;zoom=false;pinned=null;
}
function openHabit(h,where='compare'){
 leaveExtra();view='scout';comparing=true;setProfile(h);update();
 if(where==='board')boardFor(h).zone=h.zone;
 if(where!=='compare')jumpPanel(where);
 window.scrollTo(0,0);
}
const privateView=!!document.querySelector('meta[name="local-pilot"][content="grid"]');
let manualZone=false;
let comparing=new URLSearchParams(location.search).get('view')==='compare';
let comparisons=[],patches=[],screening=null,study,selectedGame,overlay=true;
const gameData=()=>comparing&&selectedGame?selectedGame.source:data;
let audit=null,zoom=false,contextOn=true,leaders=[];
const backgrounds=new WeakMap();
let data=demoData,filter={},result,chosen=-1,focus=false,density=true,view='scout';
let lv=new URLSearchParams(location.search).get('lang')==='lv';
const tr=(a,b)=>lv?a:b;
const modes=[[-600,0],[0,20],[20,40],[40,600],[0,600],[-600,600]];
let mode=1;
function period(i){return [tr('Pirms sākuma','Pre-round'),'0–20 s','20–40 s','40+ s',tr('Viss raunds','All live'),tr('Ar sagatavošanos','Incl. pre-round')][i]}
const side=s=>s==='defense'?tr('Aizsardzība','Defense'):tr('Uzbrukums','Attack');
const paths={
 play:'M7 4v16l13-8Z',
 compare:'M3 19V8h4v11H3Zm7 0V3h4v16h-4Zm7 0v-8h4v8h-4Z',
 scout:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 log:'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 11v5m0-9v.5',
 folder:'M3 18V5h6l2 3h10v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
 report:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
 target:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 1v5m0 12v5M1 12h5m12 0h5M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 grid:'M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3V6Zm7-3v15m6-12v15',
 dot:'M5 5h.02M11 8h.02M6 17h.02M17 16h.02M19 6h.02M11 14h.02',
 left:'M14 6l-6 6 6 6',right:'M9 6l6 6-6 6',close:'M6 6l12 12M6 18 18 6',
 bolt:'m14 2-11 12h8l-1 8 11-12h-8l1-8Z', reset:'M4 11a8 8 0 1 1 2 7M4 4v7h7',
 layers:'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5'
};
const ico=k=>'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(k==='dot'?4:1.75)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
const original=()=>data===demoData;
function setup(){
 if(stopReplay){stopReplay();stopReplay=null}
 document.documentElement.lang=lv?'lv':'en';
 $('#app').innerHTML=`
 <header><div class="page bar">
  <div class="brand"><img src="/mark.svg" alt="" width="39" height="39"><div>Tactical Vision<small>ARLANIKO</small></div></div>
  <nav aria-label="${tr('Skati','Views')}">
    <button id="prep">${ico('report')}${tr('Plāns','Match prep')}</button>
    <button id="scout">${ico('scout')}${tr('Analīze','Scout')}</button>
    <button id="compare">${ico('compare')}${tr('Salīdzināt','Compare')}</button>
    <button id="replay">${ico('play')}${tr('Atkārtot','Replay')}</button>
    <button id="board">${ico('grid')}${tr('Simulators','Simulator')}</button>
    <button id="selfScout">${ico('target')}${tr('Mūsu komanda','Self-scout')}</button>
    <button id="log">${ico('log')}${tr('Raundi','Round log')}</button>
  </nav>
  <div class="util"><button id="how" title="${tr('Metode','Method')}" aria-label="${tr('Metode','Method')}">${ico('info')}</button><button id="lang" aria-label="${tr('Switch to English','Pārslēgt latviski')}">${tr('EN','LV')}</button><button class="outline" id="open">${ico('folder')}${tr('Dati','Data')}</button></div>
 </div></header>
 <main class="page">
  <section class="headline"><div><div class="eyebrow"><span class="game">VALORANT</span><span class="slash">/</span><span id="perspective"></span></div>
  <h1 id="pageTitle"></h1></div>
  <div class="headActions"><span class="badge" id="source"></span><button class="outline" id="export">${ico('report')}${tr('TXT dati','Round TXT')}</button><button class="accent" id="sheet">${ico('report')}${tr('Trenera PDF','Coach brief')}</button></div></section>
  <section id="explore" hidden aria-label="${tr('Atkārtotas pozīcijas','Recurring positions')}"></section>
  <section class="filters" aria-label="${tr('Filtri','Filters')}">
   ${[['team','Komanda','Team'],['map','Karte','Map'],['player','Spēlētājs','Player'],['ability','Spēja','Ability'],['side','Puse','Side'],['time','Laiks','Time window']].map(([id,a,b])=>'<label>'+tr(a,b)+'<select id="'+id+'"></select></label>').join('')}
   <button id="reset" title="${tr('Sākuma izvēle','Reset filters')}" aria-label="${tr('Sākuma izvēle','Reset filters')}">${ico('reset')}</button>
  </section>
  <section id="extra" hidden></section>
  <section id="mainView">
   <section id="comparison" hidden aria-label="${tr('Salīdzināmās spēles','Game comparison')}">
    <div class="compareHead"><h2>${ico('compare')}<span id="studyName"></span></h2>
    <span id="studySummary" aria-live="polite"></span></div>
    <div id="gameList"></div>
    <section id="lateRead" hidden aria-live="polite"></section>
    <div class="studyWarnings"><span id="smallNote" hidden></span><span id="patchNote" hidden></span>
     <span id="slideHint" hidden>${tr('Velc, lai skatītu citas spēles →','Swipe to see more games →')}</span>
    </div>
   </section>
   <div class="workspace">
    <article class="card plan">
     <div class="cardbar"><h2>${ico('grid')}<span id="mapTitle"></span></h2>
      <div class="switch"><button id="zoom">${ico('target')}${tr('Tuvināt','Zoom')}</button><button id="heat">${ico('layers')}${tr('Blīvums','Density')}</button><button id="dots">${ico('dot')}${tr('Punkti','Points')}</button></div>
     </div>
     <div class="field"><svg viewBox="0 0 840 440" id="plot" role="group" aria-label="${tr('Spēju lietošanas pozīcijas','Cast positions')}"></svg></div>
     <div id="missingOrigin" role="status" hidden></div>
     <div class="legend"><span><i></i>${tr('Spējas lietojums','Cast origin')}</span><span><i class="selected"></i>${tr('Atlasītais raunds','Selected round')}</span><button id="context" hidden><i></i>${tr('Fons · visas spējas','All casts · background')}</button><button id="reference" hidden><i></i>${tr('Pirmās spēles punkti','Reference casts')}</button><span id="mapType"></span></div>
    </article>
    <article class="card insight">
      <h2>${ico('target')}${tr('Zonas analīze','Zone breakdown')}</h2>
      <div id="zones" class="switch"></div>
      <div id="summary" aria-live="polite"></div><div id="details" hidden></div>
      <div id="contrast" hidden></div>
      <div class="caps" id="breakTitle"></div><div id="breakdown"></div>
      <section id="openingTiming" aria-labelledby="timingTitle" hidden>
       <h3 id="timingTitle">${tr('Pirmā aktivizēšana no zonas','First cast from the zone')}</h3>
       <p class="timingNote">${tr('Daļa no visiem derīgajiem raundiem','Share of all valid rounds')}</p>
       <div class="timingKey"><span class="timingGame"></span><span class="timingBase"></span></div>
       <div id="timingBins"></div>
       <p id="timingHint" role="status"></p>
      </section>
      <div class="cue"><b>${ico('bolt')}${tr('Trenera piezīme','Coach’s read')}</b><p id="cue"></p><button id="exception"></button></div>
    </article>
   </div>
   <article class="card evidence">
     <div class="eviHead"><h2>${ico('log')}${tr('Raundu pārbaude','Round evidence')}</h2>
      <div class="evActions"><button id="timeline" class="outline" hidden>${tr('Raunda gaita','Round sequence')} ▸</button><button id="single"></button><button id="prev" title="${tr('Iepriekšējais','Previous')}" aria-label="${tr('Iepriekšējais','Previous')}">${ico('left')}</button><button id="next" title="${tr('Nākamais','Next')}" aria-label="${tr('Nākamais','Next')}">${ico('right')}</button></div>
     </div>
     <div id="strip"></div><div id="current"></div>
   </article>
  </section>
  <section id="logView" class="card" hidden>
   <div class="cardbar"><h2 id="logTitle"></h2><button class="outline" id="back">${ico('grid')}${tr('Uz karti','Back to map')}</button></div>
   <div class="scroll"><table><thead><tr>${[tr('Spēle','Match'),tr('Raunds','Round'),tr('Atlasītā zona','Selected zone'),tr('Lietošanas brīdis un pozīcija','Time and cast coordinates'),''].map(t=>'<th>'+t+'</th>').join('')}</tr></thead><tbody id="records"></tbody></table></div>
   <div class="cardbar"><button id="earlier">${ico('left')}${tr('Atpakaļ','Previous')}</button><span id="page"></span><button id="later">${tr('Tālāk','Next')}${ico('right')}</button></div>
  </section>
  <footer><span id="foot"></span><span>TACTICAL VISION &nbsp; / &nbsp; 0.6.0</span></footer>
 </main>
 <dialog id="modal" aria-labelledby="modalHeading"><div class="cardbar"><h2 id="modalHeading"></h2><button id="close" aria-label="${tr('Aizvērt','Close')}">${ico('close')}</button></div><div id="body"></div></dialog>`;
 click('#lang',()=>{lv=!lv;const u=new URL(location.href);u.searchParams.set('lang',lv?'lv':'en');if(location.protocol==='http:')history.replaceState(null,'',u);setup()});
 click('#how',method);click('#open',manage);click('#close',()=>$('#modal').close());
 click('#export',brief);click('#prep',()=>jumpPanel('prep'));click('#board',()=>jumpPanel('board'));
 click('#replay',()=>jumpPanel('replay'));click('#selfScout',()=>jumpPanel('self'));click('#sheet',()=>jumpPanel('brief'));
 click('#reset',()=>{density=true;contextOn=true;overlay=true;selectedGame=null;applyPattern(leaders[0]?.filter||{})});
 click('#reference',()=>{overlay=!overlay;plot()});
 click('#zoom',()=>{zoom=!zoom;plot()});
 click('#context',()=>{contextOn=!contextOn;plot()});
 $('#export').hidden=privateView;
 if(privateView){
  document.body.classList.add('pilot');
  $('#open').title=tr('Pārbaudīt GRID datu kvalitāti','Check GRID data quality');
  $('#source').classList.add('verified');
  $('#context').hidden=false;
 }
 click('#scout',()=>switchComparison(false));click('#compare',()=>switchComparison(true));click('#back',showScout);
 click('#log',()=>{leaveExtra();view='log';page=Math.max(0,Math.floor(chosen/per));render()});
 click('#heat',()=>{density=true;plot()});click('#dots',()=>{density=false;plot()});
 click('#exception',()=>{
  let idx=result.rounds.findIndex((r,i)=>i>chosen&&!r.match);
  if(idx<0)idx=result.rounds.findIndex(r=>!r.match);
  if(idx<0)return;
  focus=true;zoom=false;selectRound(idx);
  if(matchMedia('(max-width:900px)').matches)$('#mainView').scrollIntoView({block:'start'});
 });
 if(privateView){
  $('#timeline').hidden=false;
  click('#timeline',()=>{
   const r=result.rounds[chosen];
   if(r)inspectRound(dialog(tr('Raunda gaita','Round sequence')+'  ·  '+r.map+' / '+roundKey(r)),gameData(),r,activeZone(),tr);
  });
 }
 click('#single',()=>{focus=!focus;if(focus)zoom=false;render()});
 click('#prev',()=>selectRound(chosen-1));click('#next',()=>selectRound(chosen+1));
 click('#earlier',()=>{page--;log()});click('#later',()=>{page++;log()});
 for(const name of ['team','map','player','ability','side','time']){
  $('#'+name).onchange=e=>{
   if(name==='time')mode=Number(e.target.value);else filter[name]=e.target.value;
   pinned=null;manualZone=false;filter.zone=null;selectedGame=null;chosen=-1;focus=false;zoom=false;page=0;update();
  };
 }
 update();
}
function applyPattern(f){
 pinned=null;manualZone=false;filter={...f};mode=1;chosen=-1;view='scout';focus=false;zoom=false;page=0;
 if($('#modal').open)$('#modal').close();
 update();
}
function showFindings(){
 const b=dialog(tr('Pirmās 20 sekundes','First 20 seconds'));
 b.append(element('p','',tr('Visas sērijas biežākās spēju izmantošanas pozīcijas pēc spēlētāja un zonas. Katrā rindā redzama viena spēja. Nospied rindu, lai pārbaudītu raundus.','Recurring opening casts across the series, one ability per player, side and zone on each map. Select a row to inspect the rounds.')));
 b.append(rankingBlock(leaders,filter,tr,side,applyPattern,true));
}
function explore(){
 const box=$('#explore');
 box.hidden=comparing||!privateView||view!=='scout'||!leaders.length;
 if(box.hidden)return;
 const lead=element('div','playIntro');
 lead.append(element('b','',tr('Pirmās 20 sekundes','First 20 seconds')),choice(tr('Visi paradumi','All patterns')+'  ('+leaders.length+') →',showFindings,'showPlays'));
 const offset=box.querySelector('.quickPlays')?.scrollLeft||0;
 const quick=rankingBlock(leaders.slice(0,3),filter,tr,side,applyPattern);
 box.replaceChildren(lead,quick);
 quick.scrollLeft=offset;
 const picked=quick.querySelector('[aria-pressed=true]');
 if(picked&&quick.scrollWidth>quick.clientWidth)quick.scrollLeft=picked.offsetLeft-quick.offsetLeft;
}
function showScout(){view='scout';render()}
function switchComparison(enable){
 leaveExtra();
 if(enable===comparing){showScout();return}
 if(!manualZone&&!privateView)filter.zone=null;
 pinned=null;comparing=enable;selectedGame=null;overlay=true;focus=false;chosen=-1;page=0;view='scout';
 if(location.protocol==='http:'){
  const u=new URL(location.href);
  if(comparing)u.searchParams.set('view','compare');else u.searchParams.delete('view');
  history.replaceState(null,'',u);
 }
 update();
}
function chooseGame(i){
 const entry=study.entries[i];
 if(!entry?.sample.total)return;
 pinned=null;selectedGame=entry;result=entry.sample;
 chosen=Math.max(0,result.rounds.findIndex(r=>r.match));page=0;focus=false;
 render();
 const current=$('#gameList [aria-pressed=true]');
 current?.focus({preventScroll:true});
}
function showTiming(){
 const panel=$('#openingTiming');
 panel.hidden=!comparing||filter.from!==0||filter.to!==20||!result.total;
 if(panel.hidden)return;
 const reference=study.baselineGame;
 const base=reference?.sample;
 const compare=selectedGame!==reference&&base?.total;
 const baseline=compare?openingTiming(base):null;
 const gameName=selectedGame===reference?tr('Pirmā spēle','Reference'):tr('Atlasītā','Selected');
 const baseName=tr('Pirmā spēle','Reference');
 $('.timingGame').textContent=gameName+' · '+selectedGame.id;
 $('.timingBase').hidden=!compare;
 $('.timingBase').textContent=compare?baseName+' · '+reference.id:'';
 const fraction=(cls,count,total)=>{
  const row=element('span',cls,count+'/'+total);
  const bar=element('progress');
  bar.max=total;bar.value=count;bar.setAttribute('aria-hidden','true');
  row.append(bar);
  return row;
 };
 const bins=openingTiming(result);
 const active=focus?bins.findIndex(indices=>indices.includes(chosen)):-1;
 $('#timingBins').replaceChildren(...bins.map((indices,i)=>{
  const label=(i*5)+'–'+(i*5+5)+' s';
  const position=active===i?indices.indexOf(chosen):-1;
  const next=indices[position+1]??indices[0];
  const button=choice('',()=>{
   zoom=false;focus=true;selectRound(next);
   $('#timingBins').children[i].focus({preventScroll:true});
  },'timingBin');
  button.disabled=!indices.length;
  button.dataset.bin=i;button.dataset.count=indices.length;button.dataset.total=result.total;
  button.setAttribute('aria-pressed',String(active===i));
  button.append(element('b','',label),fraction('timingSelected',indices.length,result.total));
  const parts=[label,gameName+' '+selectedGame.id+' · '+indices.length+'/'+result.total];
  if(compare){
   const count=baseline[i].length;
   button.append(fraction('timingRef',count,base.total));
   parts.push(baseName+' '+reference.id+' · '+count+'/'+base.total);
  }
  parts.push(tr('No visiem derīgajiem raundiem','Out of all valid rounds'));
  if(indices.length)parts.push(tr('Skatīt ','Review ')+roundKey(result.rounds[next]));
  button.title=parts.join(' · ');
  button.setAttribute('aria-label',button.title);
  return button;
 }));
 const hint=active>=0?roundKey(result.rounds[chosen])+(bins[active].length>1?' · '+tr('Spied vēlreiz, lai skatītu nākamo raundu.','Select again for the next round.'):''):
  result.count?tr('Izvēlies intervālu, lai skatītu raundu.','Select an interval to review a round.'):
  tr('Atlasītajā spēlē zonā nav lietojumu.','No in-zone casts in this game.');
 $('#timingHint').textContent=hint;
}
function showComparison(){
 showTiming();
 $('#comparison').hidden=!comparing;
 $('#contrast').hidden=!comparing;
 if(!comparing)return;
 $('#studyName').textContent=tr('Fiksēta zona','Fixed zone')+' · '+filter.zone+'  /  '+period(mode);
 $('#studySummary').textContent=study.sets?tr('Papildu sērijas','Other series')+' · '+study.sets+'   /   '+study.count+' '+tr('no','of')+' '+study.total+' '+tr('raundiem zonā','rounds in zone'):tr('Vajadzīga cita salīdzināma sērija','Another comparable series is needed');
 gameCards($('#gameList'),study,selectedGame,tr,chooseGame);
 $('#slideHint').hidden=study.entries.length<3;
 const small=$('#smallNote');
 small.hidden=!study.sets||(study.sets>=2&&study.total>=10);
 small.textContent=tr('Maza izlase. Viena raunda rezultāta maiņa ietekmētu kopējo rādītāju par ','Small sample. Changing one round would shift the comparison rate by ')+(100/Math.max(study.total,1)).toLocaleString(lv?'lv-LV':'en-US',{maximumFractionDigits:1})+tr(' procentpunktiem.',' percentage points.');
 const changes=study.entries.filter(e=>e.series>0&&e.sample.total).map(e=>patches[e.series-1]?.find(p=>p.name===filter.map)?.changed);
 const note=$('#patchNote');
 note.hidden=!privateView||!changes.some(v=>v!==false);
 note.textContent=changes.includes(true)?tr('Sērijas spēlētas dažādās spēles versijās.','The game patch changed between series.'):tr('Ne visām spēlēm zināma versija.','Patch information is incomplete.');
 const ref=study.baselineGame?.sample;
 const panel=$('#contrast');
 panel.replaceChildren();
 if(!ref?.total){
  panel.append(element('b','delta',tr('Pirmajā spēlē nav derīgu raundu.','No valid reference rounds.')));
 }else if(result.total&&selectedGame!==study.baselineGame){
  const delta=Math.round((result.count/result.total-ref.count/ref.total)*1000)/10;
  const number=delta.toLocaleString(lv?'lv-LV':'en-US',{signDisplay:'exceptZero',maximumFractionDigits:1});
  panel.append(element('b','delta',number+' '+tr('procentpunkti','pp')),element('span','',tr('pret pirmo spēli','vs. reference')+' · '+ref.count+'/'+ref.total));
 }else{
  panel.append(element('b','delta',tr('Pirmā spēle','Reference game')),element('span','',tr('Zonas centrs un rādiuss ir fiksēti.','Zone center and radius stay locked.')));
 }
}
function refreshComparison(){
 if(!comparing){study=null;selectedGame=null;result=scout(data,filter);return}
 const old=selectedGame;
 study=compareGames(data,comparisons,filter,privateView);
 selectedGame=study.entries.find(e=>e.id===old?.id&&e.series===old?.series&&e.sample.total)
    ||study.entries.find(e=>e.series>0&&e.sample.total)||study.baselineGame;
 result=selectedGame?.sample??scout(data,filter);
}
const mapNow=()=>data.maps.find(m=>m.name===filter.map);
const activeZone=()=>mapNow().zones.find(z=>z.name===filter.zone);
let page=0;const per=15;
function syncOptions(){
 let pool=data.rounds;
 // Self-scout chooses a side for the full team, before any hidden player filters.
 const order=(panel==='self'||panel==='prep')?['team','map','side','player','ability']:['team','map','player','ability','side'];
 for(const k of order){
  const values=[...new Set(pool.map(r=>r[k]))];
  if(!values.includes(filter[k]))filter[k]=values[0];
  const el=$('#'+k);el.replaceChildren(...values.map(t=>new Option(k==='side'?side(t):t,t)));el.value=filter[k];
  pool=pool.filter(r=>r[k]===filter[k]);
 }
}
function update(){
 syncOptions();
 $('#time').replaceChildren(...modes.map((m,i)=>new Option(period(i),String(i))));
 $('#time').value=mode;
 [filter.from,filter.to]=modes[mode];
 if(!activeZone()){
  filter.zone=suggestZone(data,filter,comparing&&!privateView);
 }
 refreshComparison();
 if(chosen<0||chosen>=result.total)chosen=result.total?Math.max(0,result.rounds.findIndex(r=>r.match)):-1;
 if(chosen<0)focus=false;
 render();
}
function selectZone(z){pinned=null;manualZone=true;filter.zone=z;if(!focus)chosen=-1;focus=false;page=0;update()}
function selectRound(i){if(i>=0&&i<result.total){chosen=i;pinned=result.rounds[i];render()}}
function press(q,on){$(q).setAttribute('aria-pressed',String(on))}
function plot(){
 press('#heat',density);press('#dots',!density);
 $('#zoom').hidden=original();press('#zoom',zoom);press('#context',contextOn);
 const selectedRow=result.rounds[chosen],empty=$('#missingOrigin');
 empty.hidden=!focus||!selectedRow||selectedRow.hits.length!==0;
 empty.replaceChildren();
 if(!empty.hidden){
  const next=selectedRow.casts.find(c=>c.t>=filter.to);
  const title=tr('Šajā intervālā spēju neaktivizēja.','No cast in this time window.');
  const detail=next?tr('Nākamā aktivizēšana','Next cast')+' · '+next.t.toLocaleString(lv?'lv-LV':'en-US',{maximumFractionDigits:3})+' s':
   selectedRow.casts.length?tr('Spēju izmantoja jau pirms intervāla.','The ability was used earlier.'):tr('Visā raundā nav reģistrēta neviena šīs spējas lietojuma.','No cast of this ability was recorded in the whole round.');
  empty.append(element('b','',title),element('span','',detail));
  if(privateView)empty.append(choice(tr('Skatīt raunda gaitu ▸','Review sequence ▸'),()=>$('#timeline').click()));
 }
 const scope=gameData();
 const useContext=privateView&&contextOn&&!focus;
 let context=[];
 if(useContext){
  if(!backgrounds.has(scope))backgrounds.set(scope,new Map());
  const cached=backgrounds.get(scope);
  const match=selectedGame?.id, key=JSON.stringify([filter.map,match]);
  if(!cached.has(key))cached.set(key,scope.rounds.filter(r=>r.valid&&r.map===filter.map&&(!match||match===r.matchId)).flatMap(r=>r.casts));
  context=cached.get(key);
 }
 $('#context').disabled=focus;press('#context',useContext);
 const reference=study?.baselineGame;
 const canShow=comparing&&!focus&&selectedGame!==reference&&reference?.sample.total;
 const points=canShow?reference.sample.rounds.flatMap(r=>r.hits):[];
 $('#reference').hidden=!points.length;
 press('#reference',overlay);
 draw($('#plot'),{map:mapNow(),demo:original(),active:filter.zone,rows:result.rounds,focus,chosen,density,selectZone,pickPoint:selectRound,lv,context,zoom,referencePoints:overlay?points:[]});
}
function choice(label,fn,cls=''){
 const e=element('button',cls,label);e.onclick=fn;return e;
}
const rangeText=()=>filter.team+' / '+filter.map+' / '+filter.player+' / '+filter.ability+' / '+side(filter.side)+' / '+period(mode);
const sourceLabel=()=>privateView?tr('GRID · Lokāli','GRID · Local'):original()?tr('Simulēti dati','Simulated data'):tr('Lokāls imports','Local import');
function cue(){
 if(comparing)return comparisonNote(study,lv);
 const o=readout(result,filter,lv);
 const suggestion=privateView?preparation(result,filter,lv):'';
 return suggestion?suggestion+' '+tr('Apstiprini citā spēlē.','Verify in a second game.'):o.note;
}
function addBoardOutput(extra,state){
 const overlay=element('div','tv-out');
 overlay.append(element('span','badge',sourceLabel()));
 extra.querySelector('.tb-head').append(overlay);
 if(privateView)return;
 const btn=choice(tr('Plāna PDF','Plan PDF'),()=>window.print(),'outline');btn.id='planPdf';overlay.append(btn);
 const caption=element('div','tv-plan-notes');
 const refresh=()=>{
  const text=(state.notes||'').trim();
  caption.replaceChildren(element('b','',tr('Komandas piezīmes','Team notes')),document.createTextNode(text||'___________________________________________________'));
 };
 extra.querySelector('.tb').append(caption);
 extra.querySelector('.tb-notes textarea').addEventListener('input',refresh);refresh();
}
function extraView(){
 const group=panel==='self'||panel==='prep',extra=$('#extra');
 extra.hidden=!panel;extra.replaceChildren();
 const prep=panel==='prep',board=panel==='board';
 $('#perspective').textContent=panel==='self'?tr('Pašu analīze','Self-scouting'):prep?tr('Pirmās 20 sekundes','First 20 seconds'):tr('Pretinieku izpēte','Opponent scouting');
 $('.filters').classList.toggle('team-mode',group);
 $('.filters').hidden=!!panel&&!group;
 $('.headline').hidden=!!panel&&!group;
 $('#sheet').hidden=privateView||!!panel;
 press('#selfScout',panel==='self');press('#prep',prep);press('#board',board);press('#replay',panel==='replay');
 const label=sourceLabel();$('#source').textContent=label;
 $('#foot').textContent=privateView?tr('GRID · Tikai šajā datorā','GRID · Local only'):original()?tr('Simulēti dati','Simulated data'):tr('Lokāls imports','Local import');
 if(!panel)return;
 for(const id of ['#mainView','#logView','#explore','#export'])$(id).hidden=true;
 for(const id of ['#compare','#scout','#log'])press(id,false);
 if(group){
   $('#pageTitle').textContent=prep?tr('Spēles plāns','Match prep'):tr('Komandas paradumi','Team tendencies');
   const profiles=pregameProfiles(data,comparisons,filter,privateView);
   if(prep){
    const active=profiles.find(h=>h.player===filter.player&&h.ability===filter.ability)??profiles[0];
    prepPanel(extra,{profiles,filter,lv,privateView,sourceLabel:label,
      select:h=>{setProfile(h);update()},open:(h,where)=>openHabit(h,where),state:active?boardFor(active):null});
   }else selfPanel(extra,{data,filter,lv,demo:original(),inspect:openHabit,habits:profiles.filter(h=>h.total)});
   return;
 }
 const currentStudy=study||compareGames(data,comparisons,filter,privateView);
 if(board){
   const state=boardFor(filter);
   if(state.map&&state.chosenZone!==filter.zone)state.zone=filter.zone;
   state.chosenZone=filter.zone;
   const allData=privateView?{...data,rounds:[data,...comparisons].flatMap(d=>d.rounds)}:data;
   stopReplay=mountBoard(extra,{data,allData,filter:{...filter},lv,demo:original(),privateView,study:currentStudy,state,onPick:boardRound});
   addBoardOutput(extra,state);
 }else if(panel==='replay'){
   const source=original()?{...data,replayRounds:demoOpposition(data)}:privateView?{...data,rounds:[data,...comparisons].flatMap(d=>d.rounds)}:data;
   stopReplay=mountReplay(extra,{data:source,filter:{...filter},study:currentStudy,lv,demo:original(),privateView,selected:pinned,onSelect:r=>{pinned=r},onClose:()=>jumpPanel('')});
 }else if(panel==='brief'&&!privateView)coachSheet(extra,{data,study:currentStudy,filter,lv,demo:original(),map:mapNow(),source:label,side:side(filter.side),period:period(mode),onClose:()=>jumpPanel(beforeSheet),selected:pinned});
}
function render(){
 if(stopReplay){stopReplay();stopReplay=null}
 extraView();
 if(panel)return;
 $('#pageTitle').textContent=comparing?tr('Salīdzinājums pa spēlēm','Game comparison'):tr('Spēju izmantošana','Ability patterns');
 $('#export').hidden=privateView||comparing;
 $('#mainView').classList.toggle('comparing',comparing);
 $('#source').textContent=sourceLabel();$('#foot').textContent=original()?tr('Izdomātas komandas un kartes · GRID dati nav izmantoti','Fictional teams and maps · No GRID data used'):tr('Lietotāja dati · Tikai šajā cilnē','User data · Only in this tab');
 if(privateView)$('#foot').textContent=tr('Sērijas','Series')+' · '+(comparisons.length+1)+'   /   '+tr('Tikai hakatonam','Hackathon use only');
 explore();
 press('#scout',view==='scout'&&!comparing);press('#compare',view==='scout'&&comparing);press('#log',view==='log');
 $('#mainView').hidden=view!=='scout';$('#logView').hidden=view!=='log';
 if(view==='log'){log();return}
 showComparison();
 if(comparing)latePanel($('#lateRead'),{study,filter,lv,pick:pickLate,play:()=>jumpPanel('replay')});
 $('#mapTitle').textContent=filter.map+(focus&&result.rounds[chosen]?'  ·  '+roundKey(result.rounds[chosen]):selectedGame?.id?'  ·  '+selectedGame.id:'');
 $('#mapType').textContent=focus&&result.rounds[chosen]?status(result.rounds[chosen]):original()?tr('Shematiska karte','Schematic map'):tr('Spēlētāja pozīcija · mērķis nav zināms','Player position · target unknown');
 $('#zones').replaceChildren(...mapNow().zones.map(z=>{
  const e=choice(z.name,()=>selectZone(z.name));e.setAttribute('aria-pressed',String(z.name===filter.zone));return e;
 }));
 const v=element('div','metric');
 v.append(element('strong','',result.percent==null?'—':result.percent+'%'),element('span','',result.count+' / '+result.total+tr(' raundi',' rounds')));
 const sentence=result.count===0?tr('Šajā zonā un laikā spēja netika lietota.','No casts recorded in this zone and window.'):tr(filter.player+' izmantoja spēju “'+filter.ability+'” zonā '+filter.zone+' · '+period(mode),filter.player+' used '+filter.ability+' in '+filter.zone+' · '+period(mode));
 $('#summary').replaceChildren(v,element('p','',result.total?sentence:tr('Nav datu','No data')));
 $('#breakTitle').hidden=comparing;$('#breakdown').hidden=comparing;
 $('#breakTitle').textContent=tr('Pa spēlēm','By match')+'  ·  '+result.breakdown.length;
 $('#breakdown').replaceChildren(...result.breakdown.map(g=>{
   const e=choice('',()=>{const i=result.rounds.findIndex(r=>r.matchId===g.matchId&&r.match);selectRound(i===-1?result.rounds.findIndex(r=>r.matchId===g.matchId):i)},'group');
   const bar=element('progress');bar.max=g.total;bar.value=g.count;bar.setAttribute('aria-label',g.matchId);
   e.append(element('span','',g.matchId),bar,element('b','',g.count+' / '+g.total));return e;
 }));
 const details=$('#details');details.hidden=!privateView&&!comparing;
 if(privateView||comparing){
  const read=readout(result,filter,lv);
  details.replaceChildren(element('b','',read.timing),element('span','',read.evidence));
 }
 $('#cue').textContent=cue();
 const ex=$('#exception'),left=result.total-result.count;
 ex.hidden=!left||(!result.count&&!comparing);
 ex.textContent=tr('Skatīt izņēmumu','Review exception')+' ('+left+')  →';
 plot();evidence();
}
const roundKey=r=>r.matchId+' / R'+String(r.round).padStart(2,'0');
const coords=c=>c.t+' s   ·   X '+Number(c.x.toFixed(2))+'   Y '+Number(c.y.toFixed(2));
const status=r=>r.match?tr('Zonā','In zone'):r.hits.length?tr('Citviet','Elsewhere'):tr('Nav lietojumu','No casts');
function evidence(){
 $('#timeline').disabled=!result.total;
 press('#single',focus);$('#single').textContent=tr('Tikai šis raunds','Isolate round');$('#single').disabled=!result.total;
 $('#prev').disabled=chosen<=0;$('#next').disabled=chosen>=result.total-1;
 const r=result.rounds[chosen],strip=$('#strip'),current=$('#current'),scrollLeft=strip.scrollLeft;strip.replaceChildren();current.replaceChildren();
 if(!r){current.textContent=tr('Nav derīgu raundu.','No valid rounds.');return}
 const a=Math.max(0,Math.min(result.total-48,chosen-24)),b=Math.min(a+48,result.total);
 let last,group;
 for(let i=a;i<b;i++){
   const row=result.rounds[i];
   if(row.matchId!==last){last=row.matchId;group=element('div','pack');group.append(element('b','',last));strip.append(group)}
   const p=choice(String(row.round),()=>selectRound(i),row.match?'hit':row.hits.length?'other':'empty');
   p.title=roundKey(row)+' · '+status(row);p.setAttribute('aria-label',p.title);p.setAttribute('aria-pressed',String(i===chosen));group.append(p);
 }
 if(focus)$('#single').textContent=tr('Rādīt visus','Show all rounds');
 const active=strip.querySelector('[aria-pressed=true]');
 if(active){
  strip.scrollLeft=scrollLeft;
  const pos=active.getBoundingClientRect(),scroll=strip.getBoundingClientRect();
  if(pos.left<scroll.left||pos.right>scroll.right)strip.scrollLeft+=pos.left-scroll.left-scroll.width/2;
 }
 current.append(element('b','',roundKey(r)),element('span',r.match?'highlight':'',status(r)));
 for(const hit of r.hits)current.append(element('span',contains(activeZone(),hit)?'event highlight':'event',coords(hit)));
 current.append(element('span','omit',tr('Izslēgti raundi','Excluded rounds')+' · '+result.excluded));
}
function log(){
 $('#logTitle').textContent=(selectedGame?.id?selectedGame.id+' · ':'')+filter.zone+'   /   '+result.count+' '+tr('no','of')+' '+result.total;
 const tbody=$('#records');tbody.replaceChildren();
 const last=Math.max(0,Math.ceil(result.total/per)-1);
 page=Math.max(0,Math.min(page,last));
 for(const [j,row] of result.rounds.slice(page*per,(page+1)*per).entries()){
   const line=element('tr'),action=element('td');
   action.append(choice(tr('Kartē →','Locate →'),()=>{chosen=page*per+j;pinned=result.rounds[chosen];focus=true;zoom=false;showScout();$('#mainView').scrollIntoView({block:'start'})},'locate'));
   line.append(element('td','',row.matchId),element('td','','R'+row.round),element('td',row.match?'highlight':'',status(row)),element('td','',row.hits.map(coords).join('   /   ')||'—'),action);tbody.append(line);
 }
 $('#page').textContent=(page+1)+' / '+(last+1);$('#earlier').disabled=page===0;$('#later').disabled=page===last;
}
function download(name,content,type='text/plain'){
 const a=element('a'),url=URL.createObjectURL(new Blob([content],{type:type+';charset=utf-8'}));a.href=url;a.download=name;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
}
function brief(){
 if(privateView)return;
 const z=activeZone();
 const lines=['TACTICAL VISION  •  '+sourceLabel(),rangeText(),filter.zone+'  (X '+z.x+' Y '+z.y+' R '+z.r+')',
  result.total?result.percent+'% ('+result.count+'/'+result.total+')':tr('Nav datu','No data'),cue(),
  tr('Novērota spēlētāja pozīcija spējas lietošanas brīdī.','Observed player position at cast time.'),
  tr('Izslēgti nederīgi raundi','Invalid rounds excluded')+' '+result.excluded,'',
  ...result.breakdown.map(g=>g.matchId+'   '+g.count+'/'+g.total),'',
  ...result.rounds.map(r=>roundKey(r)+'   '+status(r)+'   '+r.hits.map(coords).join('   |   '))];
 download('tactical-vision-'+(original()?'demo':'local')+'.txt',lines.join('\r\n'));
}
function dialog(title){
 const b=$('#body');b.replaceChildren();$('#modalHeading').textContent=title;$('#modal').showModal();return b;
}
function method(){
 const b=dialog(tr('Kā lasīt rezultātus','How to read this view'));
 const sections=lv?[
  ['Ko rāda punkts?','Tā ir spēlētāja pozīcija spējas aktivizēšanas brīdī. Spējas galamērķis var atšķirties. Blīvuma slānis izceļ tuvus punktus.'],
  ['Kā rēķina procentus?','Skaita derīgos raundus ar vismaz vienu lietojumu izvēlētajā aplī un laika logā. Dala ar visiem derīgajiem šī spēlētāja un spējas raundiem atlasē, arī ar tiem, kuros spēju nelietoja. Apļa robeža ir ieskaitīta.'],
  ['Kā pārbaudīt?','Mainot filtrus, sākumā atlasa zonu ar lielāko raundu skaitu. Vari izvēlēties citu. Nospied punktu vai raunda numuru. Gaiši zaļš apzīmē trāpījumu zonā, pelēks — lietojumu citur, raustīta līnija — nav lietojumu.'],
  ['Kā rēķina laiku?','0 s ir aktīvās spēles sākums. Intervāls 0–20 s sākas ar 0 un beidzas tieši pirms 20. Sagatavošanās ir atsevišķi.'],
  ['Kad paradums ir pārliecinošs?','Piezīme izceļ vismaz 60% noapaļotu īpatsvaru, ja ir 10 vai vairāk raundu, vismaz divas spēles un vairākumā spēļu īpatsvars pārsniedz pusi. Tā ir orientējoša pārbaude.'],
  ['Avots',original()?'Šis ir imitēts piemērs. Komandas, spēlētāji un shēmas ir izdomāti.':'Importēta vietējā datne. Pārbaudi avota pilnīgumu un lietošanas tiesības.']
 ]:[
  ['What is a point?','The player’s position when casting. The ability may land elsewhere. The density layer highlights nearby casts.'],
  ['What is counted?','Valid player rounds with at least one cast inside the selected circle and time window divided by all eligible rounds for this player and ability, including rounds without casts. Radius boundary included.'],
  ['How to verify','The highest round-count zone is preselected when filters change. Click any zone, point or round. Green marks coverage, grey shows casts elsewhere and dashed outlines indicate no casts.'],
  ['Time','0 s marks the start of live play. Each interval includes its start and excludes its end. Preparation is separate.'],
  ['Reading the tendency','The note highlights a rounded share of at least 60% over at least 10 rounds in two or more matches with a majority of matches above 50%. This is a descriptive heuristic.'],
  ['Source',original()?'Synthetic example. Teams, players and floor plans are fictional.':'Local import. Check coverage and usage rights.']
 ];
 if(privateView){
  sections.splice(4,2,
   [tr('Kā atlasītas zonas?','How are zones chosen?'),tr(
   'Z1–Z6 ir aprēķinātas zonas. Katra apļa rādiuss ir 7% no kartes īsākās malas. Priekšroka ir vietām, kur pirmajās 20 sekundēs bija vairāk atšķirīgu spēlētāju un raundu kombināciju. Apļi nepārklājas. Zilie fona punkti rāda abu komandu lietojumus visā kartē un laikā. Tie neietekmē atlases procentu.',
   'Z1–Z6 are non-overlapping circles with a radius of 7% of the shorter map dimension. Centers favor distinct player-rounds in the first 20 seconds. Faint blue context covers both teams and all periods on this map. It does not change the filtered rate.')],
   [tr('Kā izvēlēti paradumi?','How are plays ranked?'),tr(
   'Izlase aptver visu sēriju. Katram spēlētājam, pusei un spējai atlasīta biežākā zona ar vismaz diviem atbilstošiem raundiem. Katrā pozīcijā rādīta augstāk novērtētā spēja. Priekšroka plašākām izlasēm vairākās spēlēs, tad lielākam īpatsvaram. Pārbaudi citā spēlē.',
   'Ranked across the series using the most frequent opening zone per player, side and ability. At least two matching rounds are required. The best ranked ability is shown per position. Larger multi-game samples take priority, then higher shares. Validate in another game.')],
   [tr('Ieteikumi un laiks','Timing and tips'),tr(
   'Trenera ieteikums parādās, ja no vismaz 6 raundiem spēja zonā izmantota vismaz 3 raundos un vismaz pusē izlases. Norādītais intervāls aptver aptuveni vidējos 50% no pirmajiem aktivizēšanas brīžiem zonā. Rezultāts raksturo šo izlasi. Skatā “Dati” ir avota pārbaude.',
   'With at least 6 rounds, casts from the zone in 3 rounds and 50% coverage, the note suggests a practice check. Its time range covers roughly the middle half of first casts from the zone. This is exploratory. Open Data to inspect coverage.')]);
 }
 sections.splice(2,0,[tr('Spēļu salīdzinājums','Comparing games'),tr(
 'Violetie rombi rāda pirmās spēles aktivizēšanas vietas. Pārslēdzot spēli, karte, zona, spēlētājs, komanda, puse, spēja un laiks paliek tie paši. Izņēmumi ietver lietojumus tikai citviet un raundus bez lietojuma šajā intervālā. Nederīgi raundi procentos neietilpst. Starpību rēķina no nenoapaļotām daļām.',
 'Reference diamonds show cast origins in the reference game. Switching games keeps the map, circle, player, team, side, ability and time window fixed. Exceptions include casts elsewhere only and rounds without casts in that interval. Invalid rounds are excluded. Differences use unrounded fractions.')]);
 sections.splice(3,0,[tr('Pirmā aktivizēšana no zonas','First cast from the zone'),tr(
 'Pirmajās 20 sekundēs katru raundu ieskaita vienreiz pēc pirmās aktivizēšanas izvēlētajā aplī. Piecu sekunžu intervāla sākumu ieskaita, beigas neieskaita. Joslas rāda daļu no visiem derīgajiem spēles raundiem atlasē, arī tiem, kuros spēju nelietoja vai lietoja tikai citviet. Aktivizēšanas vieta neatklāj spējas galamērķi vai iedarbību.',
 'Each round counts once, at the first cast from inside the circle during the opening 20 seconds. Each five-second interval includes its start and excludes its end. Bars use all valid filtered rounds in each game, including rounds without casts or with casts elsewhere only. The cast origin does not tell us where the ability landed or what effect it had.')]);
 if(!privateView)sections.push([tr('Spēļu secība','Game order'),tr('Sākotnējo zonu nosaka pirmā atbilstošā spēle failā. Katrai nākamajai spēlei pieņem atsevišķu sēriju. Pārbaudi identitātes un noņem dublikātus pirms importa.','The first matching game in file order is the reference. Each subsequent match ID is treated as a separate series. Verify identities and deduplicate before importing.')]);
 sections.push([tr('Vēlā aktivizācija','Late activation'),tr(
 'Tikai salīdzinājuma spēlēs un tikai 0–20 s logā. Izslēdz raundus ar lietojumu aplī pirmajās 5 sekundēs. No atlikušajiem saskaita tos ar lietojumu aplī no 5 s līdz 20 s, 20 s neieskaitot. Ieteikumam vajag vismaz 10 šādus sākotnēji klusus raundus no vismaz divām papildu sērijām. Pie 50% vai vairāk iesakām atkārtotu pārbaudi.',
 'Only in the 0–20 s view. Leave out the reference game. Among valid rounds with no cast from the circle in the first 5 seconds, count those with one from 5 s up to but excluding 20 s. We suggest a recheck at 50% or above, with at least ten initially quiet rounds across two or more other series. This is a practice rule.')]);
 sections.push([tr('Divi raundi','Replay'),tr('Punkti parāda spēlētāju pozīcijas aktivizācijas brīdī. Demo pretējās puses notikumi ir simulēti tikai atskaņošanai. Importētām spēlēm attēlo tikai failā iekļautos notikumus.','Dots mark cast origins. In the demo the opposing events are staged for replay only. Imported games show only events supplied in the file.')]);
 sections.push([tr('Treniņa plāns','Rehearsal'),tr(
  'Izvēlies spēlētāja numuru un atzīmē punktus. Pārvieto kursoru ar bulttaustiņiem, izmanto Enter punktam un [ vai ] punkta izvēlei. Ar + un − maini laiku. Maršruti ir trenera zīmējums. Programma nepārbauda sienas, kustības ātrumu vai trāpījumus.',
  'Choose a player number and mark points. Use arrows to move, Enter to add a point, [ or ] to select one and + or − to adjust timing. Routes are coach sketches. The board does not check walls, movement speed or hits.')]);
 sections.push([tr('Plānu glabāšana','Plan storage'),tr(
  'Bibliotēkā ir izvēlētās kartes, komandas, puses, spēlētāja un spējas plāni. Demonstrācijā tie glabājas pārlūkā, ja pieejama krātuve. Importētajos un privātajos datos plāni pazūd, pārlādējot lapu vai mainot datu kopu.',
  'The library follows the selected map, team, side, player and ability. Demo saves use browser storage when available. Plans for imports and private data disappear on reload or dataset replacement.')]);
 for(const [title,txt] of sections)b.append(element('h3','',title),element('p','',txt));
}
function reset(d){
 leaveExtra();
 pinned=null;boards.clear();manualZone=false;selectedGame=null;data=d;zoom=false;filter={};mode=1;chosen=-1;view='scout';focus=false;page=0;density=true;$('#modal').close();update();
}
function manage(){
 const b=dialog(tr('Datu avots','Data source'));
 if(privateView){
  localInfo(b,audit,tr);
  const skipped=screening?screening.requested-comparisons.length:0;
  b.append(element('h3','',tr('Salīdzinājuma avoti','Comparison sources')),element('p','',
   tr('Papildu sērijas','Additional series')+' · '+comparisons.length+'   /   '+tr('Izlaistas','Skipped')+' · '+skipped+'. '+tr('Vienādi komandas un spēlētāja identifikatori, karte, mērogs, puse un spēja. Pārbaudi kartes versiju un izmaiņas starp spēlēm.','Same team and player IDs, map, scale, side and ability. Check for patch changes between games.')));
  return;
 }
 b.append(element('h3','',sourceLabel()+'   ·   '+data.rounds.length+tr(' ieraksti',' observations')),
  element('p','',tr('Izvēlies Tactical Vision JSON v1 datni līdz 8 MiB. Tā paliek pārlūka atmiņā līdz lapas pārlādei. GRID arhīvi tieši netiek atbalstīti.','Open a Tactical Vision JSON v1 file up to 8 MiB. It stays in this tab until reload. Raw GRID archives are unsupported.')));
 const inp=element('input');inp.type='file';inp.accept='application/json,.json';inp.id='file';inp.setAttribute('aria-label','JSON');
 const error=element('p','err');error.role='alert';
 inp.onchange=async()=>{
  const f=inp.files[0];if(!f)return;
  try{
   if(f.size>8388608)throw Error('size');
   const d=validate(JSON.parse((await f.text()).replace(/^\uFEFF/,'')));
   if(!d.rounds.length)throw Error('empty');
   if(b.contains(inp)&&$('#modal').open)reset(d);
  }catch(e){inp.value='';error.textContent=tr('Neizdevās ielasīt datus. Pārbaudi parauga struktūru un datnes izmēru.','Could not open data. Check file size and the example structure.')+' ('+(e instanceof SyntaxError?'JSON':String(e.message).slice(0,35))+')'}
 };
 b.append(inp,error,choice(tr('Lejupielādēt JSON paraugu','Download example JSON'),()=>download('example.json',JSON.stringify({version:1,maps:demoData.maps.slice(0,1),rounds:demoData.rounds.slice(0,36)},null,2),'application/json'),'outline'));
 if(!original())b.append(choice(tr('Atgriezties demonstrācijā','Restore demo'),()=>reset(demoData),'accent'));
}
async function start(){
 if(privateView){
  $('#app').textContent=tr('Ielādē lokālo sēriju…','Loading local series…');
  try{
   const report=await loadLocal();
   data=validate(report.data);
   audit=report.audit;
   if(!data.rounds.length||data.rounds.length!==audit.observations)throw Error('Local report incomplete');
   comparisons=(report.comparisons||[]).map(item=>validate(item.data));
   patches=(report.comparisons||[]).map(item=>item.patchByMap||[]);
   screening=report.screening;
   leaders=patterns(data,Number.MAX_SAFE_INTEGER);
   // For match preparation prefer a reference pattern with another eligible series.
   const compatible=(initial==='prep'||initial==='board')&&leaders.find(({filter:f})=>compareGames(data,comparisons,f,true).total>0);
   filter={...(compatible||leaders[0])?.filter};
  }catch{
   $('#app').replaceChildren(element('p','loadError',tr('Neizdevās nolasīt lokālos GRID datus. Pārbaudi vietējo serveri un pārlādē lapu.','Local GRID data unavailable. Check the local server and reload.')));
   return;
  }
 }
 setup();
}
start();
