import {scout,contains} from './metrics.mjs';

// Each index points to a valid round in scout() order. Keep the denominator
// in result.total, since rounds without an in-zone opening cast have no bin.
export function openingTiming(result){
 const bins=[[],[],[],[]];
 result.rounds.forEach(({hits},index)=>{
  let first=20;
  for(const cast of hits){
   if(cast.t>=0&&cast.t<first&&contains(result.area,cast))first=cast.t;
  }
  if(first<20)bins[Math.floor(first/5)].push(index);
 });
 return bins;
}

// For comparison imports, allow only the first matching game to choose a
// circle. Later results must not change the default under test.
export function suggestZone(data,filter,firstOnly=false){
 let source=data;
 if(firstOnly){
  const first=data.rounds.find(row=>['map','team','player','side','ability'].every(k=>row[k]===filter[k]));
  source={maps:data.maps,rounds:data.rounds.filter(row=>row.matchId===first?.matchId)};
 }
 const zones=data.maps.find(m=>m.name===filter.map).zones;
 return zones.map(z=>[z.name,scout(source,{...filter,zone:z.name}).count]).sort((a,b)=>b[1]-a[1])[0][0];
}

// Each source has its own identity checks upstream. Compare by game and retain
// invalid observations for coverage. Do not mix the discovery and test samples.
export function compareGames(baseline, additional, filter, privateView=false) {
 const map=baseline.maps.find(m=>m.name===filter.map);
 if(!map)throw Error('Missing reference map');
 const entries=[];
 const seen=new Set();
 const fields=['map','player','team','side','ability'];
 for(const [index,source] of [baseline,...additional].entries()){
  const m=source.maps.find(o=>o.name===map.name);
  const agrees=m && map.bounds.every((n,i)=>n===m.bounds[i]);
  const games=new Map();
  if(agrees)for(const r of source.rounds){
   if(r.map!==map.name)continue;
   // For imports, create each game only at its first matching observation.
   // Preserve missing games in private mode for the series coverage report.
   const match=fields.every(k=>r[k]===filter[k]);
   if(!match&&!privateView)continue;
   if(!games.has(r.matchId))games.set(r.matchId,[]);
   if(match)games.get(r.matchId).push(r);
  }
  // Imported/synthetic files can contain many independent rosters on one
  // map. Only count the games for the requested lineup in those files.
  const before=entries.length;
  for(const [id,rows] of games){
   if(seen.has(id)||(!privateView&&!rows.length))continue;
   seen.add(id);
   const sample=scout({maps:[map],rounds:rows},filter);
   const empty=sample.rounds.filter(r=>!r.hits.length).length;
   const difference=sample.total-sample.count;
   const series=privateView?index:entries.length;
   entries.push({source,series,id,sample,empty,difference,other:difference-empty,
    reason:!rows.length?'missing':!sample.total?'excluded':null});
  }
  if(privateView&&before===entries.length){
   entries.push({source,series:index,id:null,reason:!agrees?'map':'duplicate',
    sample:scout({maps:[map],rounds:[]},filter),difference:0,other:0,empty:0});
  }
 }
 const baselineGame=entries.find(e=>e.series===0 && e.sample.total)||entries[0];
 const held=entries.filter(e=>e.series>0 && e.sample.total);
 const sets=new Set(held.map(e=>e.series)).size;
 const covered=new Set(held.filter(e=>e.sample.count).map(e=>e.series)).size;
 const count=held.reduce((n,e)=>n+e.sample.count,0);
 const total=held.reduce((n,e)=>n+e.sample.total,0);
 return {entries,baselineGame,sets,covered,count,total};
}

// A descriptive comparison, not a significance test or a forecast.
export function comparisonNote(study,lv){
 const {baselineGame,sets,covered,count,total}=study;
 const tr=(a,b)=>lv?a:b;
 if(!baselineGame?.sample.total)return tr('Pirmajā spēlē nav derīgu raundu. Izvēlies citu atlasi.','No valid reference rounds. Try a different selection.');
 if(!sets)return tr('Nav salīdzināmu spēļu. Ar vienu avotu nepietiek, lai pārbaudītu atkārtošanos.','No comparable games. One source is insufficient to check for recurrence.');
 const stats=tr((sets===1?'Otrā sērijā':'Citās sērijās')+' spēju no šīs zonas lietoja '+count+' no '+total+' raundiem.','In the other series the player cast from here in '+count+' of '+total+' rounds.');
 if(!baselineGame.sample.count)return stats+' '+tr('Pirmajā spēlē šāda lietojuma nebija.','There was no such cast in the reference game.');
 if(sets<2||total<10)return stats+' '+tr('Izlase vēl ir par mazu pārliecinošam secinājumam.','The sample is still too small for a firm conclusion.');
 if(!covered)return stats+' '+tr('Šajā izlasē sākotnējais novērojums neatkārtojās.','The opening observation did not recur in this sample.');
 return stats+' '+tr('Šāds raunds bija '+covered+' no '+sets+' citām sērijām. Biežums var mainīties.','Observed at least once in '+covered+' of '+sets+' other series. Frequency can change.');
}

export function gameCards(container,study,selected,tr,choose){
 const tag=(type,cls,txt)=>{
  const e=document.createElement(type);
  if(cls)e.className=cls;
  if(txt!==undefined)e.textContent=txt;
  return e;
 };
 const previous=container.scrollLeft;
 const buttons=study.entries.map((entry,i)=>{
  const {id,sample:s,series,difference,other,empty,reason}=entry;
  const btn=tag('button','gameCard'+(series===0?' ref':''));
  btn.setAttribute('aria-pressed',String(entry===selected));
  const top=tag('span','gameTop');
  const label=series===0?tr('Pirmā spēle','Reference'):tr('Salīdzinājums ','Comparison ')+series;
  top.append(tag('b','',label),tag('span','gameCode',id||'—'));
  const detail=tag('span','gameFigures');
  detail.append(tag('strong','',s.total?s.percent+'%':'—'));
  if(!s.total){
   const why=reason==='map'?tr('Nav šīs kartes','No matching map'):
    reason==='excluded'?tr('Visi raundi izslēgti','All rounds excluded'):
    reason==='duplicate'?tr('Nav jaunas spēles','No distinct game'):
    tr('Atlase nesakrīt','No matching lineup');
   detail.append(tag('span','',why));
  }else{
   detail.append(tag('span','',s.count+' / '+s.total+' '+tr('zonā','in zone')));
   const meter=tag('progress');meter.value=s.count;meter.max=s.total;
   meter.setAttribute('aria-label',label+' · '+s.count+'/'+s.total);
   detail.append(meter);
  }
  const metrics=tag('span','gameMetrics');
  const append=(key,n)=>{
   const p=tag('span','',key+' ');p.append(tag('b','',n));metrics.append(p);
  };
  if(s.total){
   append(tr('Izņēmumi','Exceptions'),difference);
   append(tr('Citviet','Elsewhere'),other);
   append(tr('Bez lietojuma','No cast'),empty);
  }
  if(s.total||s.excluded)append(tr('Izslēgti','Excluded'),s.excluded);
  btn.append(top,detail,metrics);
  btn.disabled=!s.total;
  btn.onclick=()=>choose(i);
  return btn;
 });
 container.replaceChildren(...buttons);
 container.scrollLeft=previous;
 const cur=buttons[study.entries.indexOf(selected)];
 if(cur&&container.scrollWidth>container.clientWidth){
  const pos=cur.getBoundingClientRect(),box=container.getBoundingClientRect();
  if(pos.left<box.left||pos.right>box.right)container.scrollLeft+=pos.left-box.left;
 }
}
