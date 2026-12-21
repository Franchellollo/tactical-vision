import {replayOptions} from './replay.mjs';
import {contains} from './metrics.mjs';
import {draw} from './map.mjs';
import {teamHabits,lateEvidence} from './insights.mjs';

const ui=(tag,cls='',text)=>{
 const el=document.createElement(tag);el.className=cls;
 if(text!==undefined)el.textContent=text;
 return el;
};
const action=(text,fn,cls='outline')=>{
 const el=ui('button',cls,text);el.onclick=fn;return el;
};
const copy=lv=>(a,b)=>lv?a:b;
const code=r=>r.matchId+' / R'+String(r.round).padStart(2,'0');
const time=(t,lv)=>t.toLocaleString(lv?'lv-LV':'en-US',{maximumFractionDigits:2})+' s';
function prescription(x,f,lv){
 const t=copy(lv);
 if(!x.quiet)return t('Nav salīdzināmu raundu bez agras aktivizācijas.','No comparison rounds without an early cast here.');
 if(x.strength==='limited')return t('Maza izlase. Pirms taktikas maiņas pārbaudi vēl vienu sēriju.','Limited sample. Review another series before changing the call.');
 if(x.strength==='mixed')return t('Saglabā pašreizējo plānu. Salīdzini sākumus sērijās ar atšķirīgu biežumu.','Keep your current plan. Compare openings in the highest and lowest rate series.');
 if(!x.late)return t('Vēlāka aktivizācija šeit netika novērota. Pārbaudi arī citas zonas.','No later cast here in this sample. Review other zones too.');
 if(x.recommend)return t('Ja pirmajās 5 s aktivizācijas nav, pirms virzības pārbaudi '+f.zone+' vēlreiz. Piesedz otru pieeju.','If the first 5 s are quiet, recheck '+f.zone+' before committing. Keep the second lane covered.');
 return t('Pārskati vēlos gadījumus, pirms maini taktiku zonā '+f.zone+'.','Review the late exceptions before changing your plan for '+f.zone+'.');
}
function strengthLabel(x,lv){
 const t=copy(lv);
 return t('Datu pamatojums','Evidence')+' · '+({
  limited:t('nepietiekams','Limited'),mixed:t('pretrunīgs','Mixed'),
  moderate:t('vidējs','Moderate'),strong:t('spēcīgs','Strong')
 })[x.strength];
}
function context(x,lv){
 const t=copy(lv);
 const parts=[];
 if(x.concentrated)parts.push(t('Vēlie gadījumi tikai vienā sērijā.','Late casts in just one series.'));
 else if(x.strength==='mixed'&&!x.drift)parts.push(t('Vēlie gadījumi neatkārtojās divās sērijās ar vismaz 3 klusiem sākumiem katrā.','Fewer than two series had both a late cast and at least 3 quiet openings.'));
 if(x.drift)parts.push(t('Krasas atšķirības starp sērijām.','Rates vary sharply across series.'));
 if(x.strength==='limited')parts.push(t('Vajag vismaz 10 klusus sākumus kopā un vismaz 3 katrā no divām sērijām.','Need 10 quiet openings overall and at least 3 in each of two series.'));
 if(x.spread!==null)parts.push(t('Sērijas ar ≥3 klusiem sākumiem','Series with ≥3 quiet openings')+' · '+x.qualified+'  /  '+t('starpība','range')+' '+x.spread+t(' p. p.',' pp'));
 return parts.join(' ');
}
function seriesLabel(g,lv){
 return g.ids.length===1?g.ids[0]:copy(lv)('Sērija ','Series ')+g.series;
}
function seriesBreakdown(x,lv){
 const t=copy(lv),section=ui('section','late-proof');
 const summary=ui('div','late-summary');
 summary.append(ui('b','late-grade',strengthLabel(x,lv)),ui('span','',context(x,lv)));
 const rules=ui('details','late-rules');
 rules.append(ui('summary','',t('Kā vērtējam?','How we grade')),
  ui('p','',t('Vērtējam izlases lielumu un sēriju saskaņu. Nākamo raundu neprognozējam. Vajag vismaz 10 klusus sākumus kopā un divas sērijas ar vismaz 3 katrā. Mazākas sērijas iekļaujam kopējā biežumā.','We rate sample size and consistency, without predicting the next round. We need 10 quiet openings overall and two series with at least 3 each. Smaller series still count toward the pooled rate.')),
  ui('p','',t('Ja biežums šajās sērijās atšķiras par vismaz 30 procentpunktiem pirms noapaļošanas vai vēlie gadījumi ir, taču tie neatkārtojas vismaz divās šādās sērijās, dati ir pretrunīgi. Citādi pamatojums ir vidējs, bet no 20 klusiem sākumiem un trim šādām sērijām tas ir spēcīgs. Atkārtotu pārbaudi iesakām no 50% ar vismaz vidēju pamatojumu.','Evidence is mixed if the rates in these series differ by at least 30 percentage points before rounding, or if late casts occur but fail to recur in two such series. Otherwise it is moderate, rising to strong at 20 quiet openings and three qualifying series. A recheck needs at least moderate evidence and a pooled rate of 50% or more.')));
 const list=ui('div','late-series');
 const step=4;
 let offset=0;
 function page(){
  list.replaceChildren();
  const turn=(d,label)=>{
   const a=action(d<0?'←':'→',()=>{offset+=step*d;page()});
   a.setAttribute('aria-label',label);
   return a;
  };
  if(offset)list.append(turn(-1,t('Iepriekšējās sērijas','Previous series')));
  for(const g of x.bySeries.slice(offset,offset+step)){
   const item=ui('div','late-split');
   const title=ui('b','',seriesLabel(g,lv));
   title.title=g.ids.join(', ');
   item.append(title);
   if(g.quiet){
    const value=g.late+'/'+g.quiet+' · '+g.rate+'%';
    const meter=ui('progress');meter.max=g.quiet;meter.value=g.late;
    meter.setAttribute('aria-label',title.textContent+' · '+value);
    item.append(ui('span','',value),meter);
   }else item.append(ui('span','',g.total?t('Tikai agrīni','All early'):t('Nav datu','No data')));
   list.append(item);
  }
  if(offset+step<x.bySeries.length)list.append(turn(1,t('Nākamās sērijas','Next series')));
 }
 page();
 section.append(summary,list,rules);
 return section;
}
function explain(x,f,lv){
 const t=copy(lv);
 return t('Pirmajās 5 sekundēs no zonas '+f.zone+' spēju neaktivizēja '+x.quiet+' raundos. No tiem '+x.late+' raundos to tur aktivizēja nākamajās 15 sekundēs.',
 'In '+x.late+' of '+x.quiet+' rounds with no '+f.ability+' from '+f.zone+' in the first 5 s, the player cast from there in the next 15 s.');
}
export function latePanel(box,{study,filter,lv,pick,play}){
 const t=copy(lv),x=lateEvidence(study,filter);
 box.hidden=!x.opening||!x.total||!study.baselineGame?.sample.total;box.replaceChildren();
 if(box.hidden)return;
 const score=ui('div','late-score'),tag=ui('div','lab-tag',t('5–20 s · vēlu','5–20 s · late'));
 score.append(tag,ui('strong','',x.rate==null?'—':x.rate+'%'));
 const words=ui('div','late-text');
 words.append(ui('b','',prescription(x,filter,lv)));
 if(x.quiet)words.append(ui('p','',explain(x,filter,lv)));
 words.append(ui('small','',t('Salīdzinājums','Comparison only')+' · '+x.total+t(' raundi',' rounds')+' − '+x.early.length+t(' agrīni',' early')+' = '+x.quiet+t(' bez agras aktivizācijas',' without an early cast')));
 const buttons=ui('div','late-actions');
 if(play&&x.examples.length){const a=action(t('Skatīt paralēli','Watch side by side')+'  ▷',play,'accent');a.id='watchPair';buttons.append(a)}
 if(x.examples.length){
  const button=action(t('Vēlie raundi','Late rounds')+'  ·  '+x.late,()=>{
   const pane=box.querySelector('.late-rows');pane.hidden=!pane.hidden;
   button.setAttribute('aria-expanded',String(!pane.hidden));
  },'outline');button.id='lateList';button.setAttribute('aria-expanded','false');buttons.append(button);
 }
 const rows=ui('div','late-rows');rows.hidden=true;
 box.dataset.strength=x.strength;
 box.append(score,words,buttons,seriesBreakdown(x,lv),rows);
 const area=study.baselineGame.sample.area;
 let offset=0;
 function page(){
   const slice=x.examples.slice(offset,offset+12);
   rows.replaceChildren();
   if(offset>0)rows.append(action(t('← Iepriekšējie','← Previous'),()=>{offset-=12;page()}));
   for(const r of slice){
    const stamp=r.hits.find(c=>contains(area,c)).t;
    rows.append(action(code(r)+'  ·  '+time(stamp,lv),()=>pick(r),'late-round'));
   }
   if(offset+12<x.late)rows.append(action(t('Nākamie →','Next →'),()=>{offset+=12;page()}));
 }
 page();
}
function miniature(parent,map,active,rows,demo,lv){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('role','img');svg.setAttribute('aria-label',map.name+' / '+active);
 parent.append(svg);
 draw(svg,{map,active,rows,demo,lv,density:false,chosen:-1,focus:false,selectZone:()=>{},pickPoint:()=>{},zoom:false,context:[],referencePoints:[]});
 // Each SVG owns its paint servers, even with other map views in the DOM.
 for(const node of svg.querySelectorAll('[id]')){
  const old=node.id;node.id='review-'+old;
  for(const key of ['clip-path','fill','stroke'])for(const el of svg.querySelectorAll('['+key+'="url(#'+old+')"]'))el.setAttribute(key,'url(#'+node.id+')');
 }
 for(const node of svg.querySelectorAll('[tabindex]')){node.removeAttribute('tabindex');node.removeAttribute('role')}
}
export function selfPanel(box,{data,filter,lv,demo,inspect,habits}){
 const t=copy(lv);
 const entries=habits??teamHabits(data,filter);
 const intro=ui('div','self-header');
 intro.append(ui('div','lab-tag',t('Mūsu komanda','Our team')+'   /   '+filter.team),ui('h2','',t('Ko pretinieks var paredzēt?','What can they read about us?')),
  ui('p','',habits?t('Katra spēlētāja biežāko zonu nosakām pirmajā sērijā un pārbaudām pārējās sērijās.','We take each player’s most frequent zone in the reference series and check it in the other series.'):t('Izvēlies savu komandu. Katram spēlētājam pirmās spēles biežāko zonu pārbaudām pārējās spēlēs.','Choose your team. We take each player’s most frequent zone in game one and check it in the other games.')));
 box.replaceChildren(intro);
 if(!entries.length){
  box.append(ui('p','self-empty',habits?t('Vajag aktivizāciju pirmajā sērijā un salīdzināmu sēriju ar to pašu spēlētāju un spēju.','We need a cast in the reference series and another series with the same player and ability.'):t('Šai atlasei vajag vismaz divas saderīgas spēles ar vienu spēlētāju un spēju un lietojumu pirmajā spēlē.','Choose another team, map or side. We need an opening cast in the first game and a second game with the same player and ability.')));return;
 }
 const pane=ui('div','self-grid'),list=ui('div','habit-list card'),detail=ui('div','habit-detail card');
 list.append(ui('h2','',t('Sākuma paradumi','Opening habits')+'  ·  0–20 s'),ui('small','',habits?t('Spēlētājs / spēja / zona · pārējās sērijas','Player / ability / origin · other series'):t('Spēlētājs / spēja / zona · pārējās spēles','Player / ability / origin · other games')));
 const title=ui('div','habit-buttons');list.append(title);pane.append(list,detail);box.append(pane);
 const select=h=>{
  for(const b of title.children)b.setAttribute('aria-pressed',String(b.value===String(entries.indexOf(h))));
  detail.replaceChildren();const head=ui('div','habit-head'),tag=ui('div');
  tag.append(ui('div','lab-tag',h.recurrent?t('Atkārtojas','Recurring'):t('Jāpārbauda','Investigate')),ui('h2','',h.player+' · '+h.ability+' / '+h.zone));
  head.append(tag,ui('strong','',h.rate+'%'));detail.append(head);
  const proof=ui('div','habit-proof');
  const metrics=[[h.rounds?t('Pirmā sērija','First series'):t('Pirmā spēle','First game'),h.base+'/'+h.baseTotal],[t('Pārējie raundi','Other rounds'),h.count+'/'+h.total],[h.rounds?t('Sērijas ar lietojumu','Series with a cast'):t('Spēles ar lietojumu','Games with a cast'),h.seen+'/'+h.games]];
  for(const [label,v] of metrics){const g=ui('div');g.append(ui('strong','',v),ui('small','',label));proof.append(g)}
  detail.append(proof);
  const map=data.maps.find(m=>m.name===filter.map),area=map.zones.find(z=>z.name===h.zone);
  const plot=ui('div','habit-map');detail.append(plot);
  const rounds=(h.rounds??data.rounds.filter(r=>r.valid&&r.team===filter.team&&r.map===filter.map&&r.side===filter.side&&r.player===h.player&&r.ability===h.ability&&r.matchId!==h.first))
   .map(r=>({...r,hits:(r.hits??r.casts).filter(c=>c.t>=0&&c.t<20&&contains(area,c))}));
  miniature(plot,map,h.zone,rounds,demo,lv);
  const text=h.recurrent?t('Pārbaudi citādu sākumu. Treniņā maini '+h.ability+' lietošanas laiku vai vietu. Salīdzini, vai pretinieks joprojām pārbauda '+h.zone+' tikpat agri.','Try a variation. In practice, change when or where '+h.player+' uses '+h.ability+'. Check whether opponents still clear '+h.zone+' as early.'):
   h.total<10||h.games<2?t('Par maz spēļu vai raundu. Pārbaudi vēl vienu sēriju pirms taktikas maiņas.','Limited sample. Review another series before changing the setup.'):t('Stabils paradums nav konstatēts. Pārskati raundus ar atšķirīgu sākumu.','No consistent pattern here. Look at the rounds that broke the opening.');
  detail.append(ui('h3','lab-tag',t('Treniņam','Practice call')),ui('p','',text),action(h.rounds?t('Skatīt sērijas →','Inspect series →'):t('Skatīt spēles →','Inspect games →'),()=>inspect(h),'accent'));
 };
 entries.forEach((h,i)=>{
  const row=action('',()=>select(h),'habit-row');row.value=String(i);
  const label=ui('div');label.append(ui('b','',h.player+'  ·  '+h.ability),ui('small','',h.zone+'   /   '+h.count+' '+t('no','of')+' '+h.total));
  const pct=ui('b','habit-pct',h.rate+'%'),bar=ui('progress');bar.max=h.total;bar.value=h.count;
  bar.setAttribute('aria-label',h.zone);row.append(label,pct,bar);title.append(row);
 });
 list.append(ui('p','habit-note',habits?t('Atkārtojas = vismaz 60% no 10 vai vairāk salīdzinājuma raundiem un lietojums vismaz divās citās sērijās.','Recurring means at least 60% across 10 or more comparison rounds, with a cast in at least two other series.'):t('Atkārtojas = vismaz 60% no 10 vai vairāk salīdzinājuma raundiem un lietojums vismaz divās citās spēlēs. Tā ir apskates prioritāte.','Recurring means at least 60% across 10 or more comparison rounds, with a cast in at least two other games. Use this to prioritize review.')));
 select(entries.find(h=>h.player===filter.player&&h.ability===filter.ability)||entries[0]);
}

export function coachSheet(box,{data,study,filter,lv,demo,map,source,side,period,onClose,selected}){
 const t=copy(lv),x=lateEvidence(study,filter),ref=study.baselineGame;
 const toolbar=ui('div','paper-tools');
 const print=action(t('Drukāt / saglabāt PDF','Print / Save PDF'),()=>window.print(),'accent');print.id='printSheet';
 toolbar.append(action(t('← Atpakaļ','← Back'),onClose),print);
 const sheet=ui('article','paper');
 box.replaceChildren(toolbar,sheet);
 const mast=ui('div','sheet-mast');mast.append(ui('b','','TACTICAL VISION    /    05'),ui('span','',source+'    •    '+period));
 sheet.append(mast,ui('h2','',filter.team+'   /   '+filter.map+'   ·   '+filter.zone),
   ui('p','',filter.player+'   ·   '+filter.ability+'   ·   '+side));
 const layout=ui('div','sheet-layout'),left=ui('div','sheet-chart'),right=ui('div','sheet-numbers');
 layout.append(left,right);sheet.append(layout);
 const rows=study.entries.filter(e=>e.series>0).flatMap(e=>e.sample.rounds);
 const sample=rows.length?rows:ref?.sample.rounds||[];
 const mapBox=ui('div','sheet-map');
 left.append(mapBox,ui('small','',t('Dzeltenie punkti rāda spēlētāja pozīciju lietošanas brīdī.','Gold dots mark the player at activation. Landing positions are unknown.')));
 miniature(mapBox,map,filter.zone,sample,demo,lv);
 const add=(name,value)=>{const a=ui('div');a.append(ui('span','',name),ui('b','',value));right.append(a)};
 add(t('Pirmā spēle','Reference')+' · '+(ref?.id||'—'),ref?.sample.total?ref.sample.count+' / '+ref.sample.total:'—');
 add(t('Pārējās spēles','Other games')+' · '+study.sets,study.total?study.count+' / '+study.total:'—');
 add(t('Izslēgti visās spēlēs','Excluded across games'),study.entries.reduce((n,e)=>n+e.sample.excluded,0));
 if(x.opening&&study.total){add(t('Pirmās 5 s','First 5 s'),x.early.length+' / '+x.total);add(t('Pēc klusām 5 s','After a quiet 5 s'),x.quiet?x.late+' / '+x.quiet+'  ·  '+x.rate+'%':'—')}
 right.append(ui('small','',t('Karte','Map')+' · '+(rows.length?t('Pārējās spēles','Other games'):t('Pirmā spēle','Reference'))));
 const drill=ui('div','sheet-call');drill.append(ui('h3','',t('Treniņa uzdevums','Practice call')));
 if(x.opening&&study.total&&ref?.sample.total){
  drill.dataset.strength=x.strength;
  drill.querySelector('h3').textContent+='  /  '+strengthLabel(x,lv);
  drill.append(ui('b','',prescription(x,filter,lv)),ui('p','',context(x,lv)));
  const parts=x.bySeries.slice(0,4).map(g=>{
   const name=seriesLabel(g,lv);
   const id=name.length>16?t('Sērija ','Series ')+g.series:name;
   return id+' '+(g.quiet?g.late+'/'+g.quiet:'—');
  });
  if(x.bySeries.length>4)parts.push('+'+(x.bySeries.length-4));
  drill.append(ui('p','sheet-split',t('Vēli / bez agras aktivizācijas','Late / quiet openings')+'  ·  '+parts.join('   ·   ')));
 }else drill.append(ui('b','',t('Pārbaudi šo sākumu citā spēlē ar tiem pašiem filtriem.','Check this selection against another match with the same filters.')));
 if(x.opening&&study.total){
  const b=[0,0,0,0];
  for(const r of rows){
   const c=r.hits.find(p=>contains(ref.sample.area,p));
   if(c)b[Math.floor(c.t/5)]++;
  }
  sheet.append(ui('h3','',t('Pirmā aktivizācija zonā · pārējās spēles','First cast from the zone · other games')));
  const bars=ui('div','sheet-bars');
  b.forEach((v,i)=>{
   const item=ui('div'),pct=ui('progress');pct.max=study.total;pct.value=v;
   const it=i*5+'–'+(i+1)*5+' s';
   pct.setAttribute('aria-label',it);
   item.append(ui('span','',it),ui('b','',v+' / '+study.total),pct);bars.append(item);
  });
  sheet.append(bars,ui('small','',t('Bez aktivizācijas zonā pirmajās 20 sekundēs','No cast from here in the first 20 s')+'  ·  '+(x.total-x.early.length-x.late)+' / '+x.total));
 }
 sheet.append(drill,ui('h3','',t('Raundi pārskatīšanai','Review queue')));
 const area=map.zones.find(z=>z.name===filter.zone);
 const unique=new Set();
 const pair=replayOptions(data,filter,study,selected);
 const titles=ui('div','sheet-row sheet-titles');
 for(const heading of [t('Spēle / raunds','Game / round'),t('Laiks','Time'),t('Vieta','Origin'),t('Rezultāts','Result')])titles.append(ui('span','',heading));
 sheet.append(titles);
 const picks=[pair.choices[pair.left],pair.choices[pair.right],x.early[0],sample.find(r=>r.match),sample.find(r=>!r.match),...sample.slice(0,3)];
 for(const r of picks){
   if(!r||unique.size>=3)continue;
   const key=JSON.stringify([r.matchId,r.round]);
   if(unique.has(key))continue;
   unique.add(key);
   const p=ui('div','sheet-row'),match=r.hits.find(c=>contains(area,c)),at=match||r.hits[0];
   const place=match?area.name:at?(map.zones.find(z=>contains(z,at))?.name||t('Ārpus apļa','Outside circle')):t('Nav lietojumu','No cast');
   p.append(ui('b','',code(r)),ui('span','',at?time(at.t,lv):'—'),ui('span','',place),ui('span','',match?t('Zonā','In zone'):t('Izņēmums','Exception')));sheet.append(p);
 }
 if(!unique.size)sheet.append(ui('p','',t('Nav derīgu raundu.','No valid rounds.')));
 sheet.append(ui('small','sheet-end',t('Katrs derīgais raunds skaitīts vienreiz. Biežums raksturo tikai izlasi. Tas neprognozē nākamo raundu.','Each eligible round counts once. These frequencies describe the sample only. They do not predict the next round.')));
}
