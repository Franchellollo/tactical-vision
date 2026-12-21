import {contains} from './metrics.mjs';
import {compareGames} from './compare.mjs';
import {lateEvidence} from './insights.mjs';

// Each ability gets a zone using only its first game (or discovery series).
// Narrow the input first. Extra rosters, sides and maps cannot add evidence.
export function pregameProfiles(data,comparisons,filter,privateView=false){
 const map=data.maps.find(m=>m.name===filter.map);
 if(!map)return [];
 const pairs=new Map(),sources=[data,...(privateView?comparisons:[])];
 sources.forEach((s,i)=>{
  const area=s.maps.find(m=>m.name===map.name);
  if(!area||!area.bounds.every((n,j)=>n===map.bounds[j]))return;
  for(const row of s.rounds){
   if(row.team!==filter.team||row.map!==map.name||row.side!==filter.side)continue;
   const key=JSON.stringify([row.player,row.ability]);
   if(i===0&&!pairs.has(key))pairs.set(key,{player:row.player,ability:row.ability,first:row.matchId,groups:sources.map(()=>({maps:[map],rounds:[]}))});
   pairs.get(key)?.groups[i].rounds.push(row);
  }
 });
 const profiles=[];
 for(const {player,ability,first,groups} of pairs.values()){
  const discovery=groups[0].rounds.filter(r=>r.valid&&(privateView||r.matchId===first));
  if(!discovery.length)continue;
  const [zone,base]=map.zones.map(z=>[z.name,discovery.reduce((n,r)=>n+Number(r.casts.some(c=>c.t>=0&&c.t<20&&contains(z,c))),0)]).sort((a,b)=>b[1]-a[1])[0];
  if(!base)continue;
  const f={...filter,player,ability,zone,from:0,to:20};
  const study=compareGames(groups[0],groups.slice(1),f,privateView);
  const x=lateEvidence(study,f);
  const held=study.entries.filter(e=>e.series>0&&e.sample.total);
  const rounds=held.flatMap(e=>e.sample.rounds);
  const {count,total,sets:games,covered:seen}=study;
  const series=new Map();
  for(const e of held){
   if(!series.has(e.series))series.set(e.series,{ids:[],total:0,count:0,series:e.series});
   const s=series.get(e.series);s.ids.push(e.id);s.total+=e.sample.total;s.count+=e.sample.count;
  }
  const distribution=[...series.values()];
  const measured=distribution.filter(s=>s.total>=3);
  const freq=measured.map(s=>s.count/s.total);
  const spread=freq.length>=2?Math.max(...freq)-Math.min(...freq):null;
  const mixed=spread!==null&&spread+1e-10>=.30;
  const recurrent=!mixed&&measured.filter(s=>s.count).length>=2&&total>=10&&count*5>=3*total;
  const delta=total?Math.round(1000*(count/total-base/discovery.length))/10:null;
  const timed=rounds.filter(r=>r.match).map(r=>r.hits.find(c=>contains(map.zones.find(z=>z.name===zone),c)).t).sort((a,b)=>a-b);
  const mid=Math.floor(timed.length/2),median=timed.length?(timed[mid]+timed[Math.floor((timed.length-1)/2)])/2:null;
  profiles.push({first,base,baseTotal:discovery.length,player,ability,zone,count,total,games,seen,
   rate:total?Math.round(100*count/total):null,recurrent,rounds,distribution,mixed,spread,delta,median,x,ref:study.entries.filter(e=>!e.series).flatMap(e=>e.sample.rounds)});
 }
 return profiles.sort((a,b)=>Number(b.recurrent)-Number(a.recurrent)||Number(!!b.total)-Number(!!a.total)||b.count*a.total-a.count*b.total||b.total-a.total||b.base-a.base);
}

const el=(tag,c,txt)=>{const a=document.createElement(tag);if(c)a.className=c;if(txt!=null)a.textContent=txt;return a};
const button=(txt,fn,cls='outline')=>{const b=el('button',cls,txt);b.onclick=fn;return b};
export function prepPanel(box,{profiles,filter,lv,privateView,sourceLabel,select,open,state}){
 const t=(a,b)=>lv?a:b;
 const root=el('section','mp');
 box.replaceChildren(root);
 if(!profiles.length){
  root.append(el('div','mp-empty card',t('Šajā atlasē nav sākuma aktivizāciju. Nomaini komandu, karti vai pusi.','No opening casts in this selection. Try another team, map or side.')));return;
 }
 const current=profiles.find(h=>h.player===filter.player&&h.ability===filter.ability)??profiles[0];
 const roster=el('article','card mp-roster'),review=el('article','card mp-review');
 const eyebrow=(s)=>el('div','mp-tag',s);
 const intro=el('div','mp-intro');
 intro.append(eyebrow(t('Pretinieka profils','Opponent profile')),el('h2','',filter.team),el('p','',filter.map+'   /   '+(filter.side==='defense'?t('Aizsardzība','Defense'):t('Uzbrukums','Attack'))+'   /   0–20 s'));
 const label=el('div','mp-listtitle',t('Spēlētājs un spēja','Player and ability'));
 label.append(el('span','',t('Citās spēlēs','Other games')));
 roster.append(intro,label);
 const list=el('div','mp-rows');
 for(const h of profiles){
  const b=button('',()=>{select(h);if(matchMedia('(max-width:760px)').matches)document.querySelector('.mp-review')?.scrollIntoView({block:'start'})},'mp-person');
  b.setAttribute('aria-pressed',String(h===current));
  const names=el('span');names.append(el('b','',h.player),el('small','',h.ability+'   /   '+h.zone));
  const stat=el('span');stat.append(el('b','',h.rate===null?'—':h.rate+'%'),el('small','',h.total?h.count+'/'+h.total:t('Nav datu','No data')));
  b.append(names,stat);list.append(b);
 }
 roster.append(list,el('p','mp-note',t('Zonu izvēlas pēc biežākās aktivizācijas vietas pirmajā spēlē vai atskaites sērijā.','Each zone comes from the most frequent cast origin in the first game or reference series.')));
 root.append(roster,review);
 const h=current,x=h.x;
 const heading=el('div','mp-heading'),head=el('div');
 head.append(eyebrow(t('Pirms spēles','Match preparation')),el('h2','',h.player+'   /   '+h.ability));
 const flag=el('span','mp-flag '+(h.recurrent?'mint':'amber'),h.mixed?t('Atšķiras pa sērijām','Varies by series'):h.recurrent?t('Atkārtojas','Recurring'):t('Vēl jāpārbauda','Needs review'));
 heading.append(head,flag);review.append(heading);
 const stats=el('div','mp-stats');
 const metric=(title,val,hint)=>{const b=el('div');b.append(el('small','',title),el('strong','',val),el('small','',hint));stats.append(b)};
 metric(t('Sākuma zona','Opening zone'),h.zone,t('Atskaitē ','Reference ')+h.base+'/'+h.baseTotal);
 metric(t('Salīdzinājumā','Comparison'),h.total?h.rate+'%':'—',h.total?h.count+' / '+h.total+t(' raundi',' rounds'):t('Nav datu','No data'));
 metric(t('Pirmās aktivizācijas mediāna','Median first cast'),h.median==null?'—':h.median.toLocaleString(lv?'lv-LV':'en-US',{maximumFractionDigits:1})+' s',t('Zonā · ','In zone · ')+h.count+t(' raundi',' rounds'));
 review.append(stats);
 const row=(name,n,d,ref=false)=>{
  const line=el('div','mp-trace'+(ref?' mp-base':''));
  const axis=el('span','mp-axis');axis.title=name;axis.textContent=name;
  const p=el('progress');p.max=d;p.value=n;p.setAttribute('aria-label',name);
  line.append(axis,p,el('b','',n+'/'+d),el('span','',Math.round(n/d*100)+'%'));
  return line;
 };
 const graph=el('div','mp-graph');
 graph.append(eyebrow(t('Aktivizācijas zonā   /   0–20 s','Casts from zone   /   0–20 s')),row(t('Atskaite','Reference'),h.base,h.baseTotal,true));
 for(const s of h.distribution)graph.append(row(s.ids.join(' + '),s.count,s.total));
 const shift=h.mixed?t('Atšķirība starp sērijām sasniedz ','Across series the spread reaches ')+Math.round(h.spread*100)+t(' procentpunktus. Pārbaudi atsevišķās spēles.',' percentage points. Check individual games.'):
 h.delta===null?t('Nav derīga salīdzinājuma. Izvēlies citu spēlētāju vai karti.','No eligible comparison. Try another player or map.'):
 t('Atšķirība pret atskaiti ','Change from reference ')+(h.delta>0?'+':'')+h.delta.toLocaleString(lv?'lv-LV':'en-US')+t(' p. p. Spēles salīdzinātas avota secībā.',' pp. Games appear in source order.');
 graph.append(el('p','mp-note',shift));review.append(graph);
 const call=el('div','mp-call'),quiet=el('div','mp-quiet');
 quiet.append(eyebrow(t('Pēc klusām 5 s','After a quiet 5 s')),el('strong','',x.rate==null?'—':x.late+'/'+x.quiet),el('small','',t('Aktivizē 5–20 s','Cast at 5–20 s')));
 const copy=el('div');
 const plan=h.mixed||x.drift||x.concentrated?t('Trenē divus scenārijus','Practice both scenarios'):x.recommend?t('Pārbaudi zonu vēlreiz','Recheck the zone'):t('Vispirms pārbaudi piemērus','Review the evidence first');
 const why=h.mixed||x.drift||x.concentrated?t('Sērijas atšķiras. Izmēģini agru un vēlu ieeju zonā. Izvēli balsti katra raunda novērojumos.','The series disagree. Rehearse both early and late entries. Use fresh information to choose in each round.'):x.recommend?
 t('Pirms ieejas zonā '+h.zone+' pārbaudi to vēlreiz. Tikmēr piesedz otru pieeju.','Check '+h.zone+' again before committing. Keep the second lane covered.'):
 !x.supported?t('Pievieno vēl vienu neatkarīgu sēriju. Līdz tam salīdzini atsevišķus raundus un treniņā pārbaudi abus ieejas laikus.','Add independent series before relying on this read. Compare rounds and test two entry times in practice.'):
 t('Vēla aktivizācija nav dominējoša. Pārskati izņēmumus un treniņā salīdzini ieejas laikus.','Late activations are uncommon in this sample. Review exceptions and compare entry times in practice.');
 const grade=el('span','mp-grade');grade.dataset.kind=x.strength;
 const grades={limited:t('ierobežots','limited'),mixed:t('pretrunīgs','mixed'),moderate:t('vidējs','moderate'),strong:t('spēcīgs','strong')};
 grade.append(t('Pamatojums · ','Evidence · '),el('b','',grades[x.strength]));
 copy.append(el('h3','',plan),el('p','',why),grade);call.append(quiet,copy);review.append(call);
 const actions=el('div','mp-actions');
 actions.append(button(t('Atvērt simulatoru →','Open simulator →'),()=>open(h,'board'),'accent'),button(t('Salīdzināt','Compare'),()=>open(h,'compare')),button(t('Skatīt raundus','Replay rounds'),()=>open(h,'replay')));
 if(!privateView)actions.append(button(t('Trenera PDF','Coach brief'),()=>open(h,'brief')));
 review.append(actions);
 if(state?.notes?.trim()){
  const memo=el('div','mp-memo');
  memo.append(eyebrow(t('Piezīmes no simulatora','Simulator notes')),el('p','',state.notes));review.append(memo);
 }
 const info=el('details','mp-method');
 info.append(el('summary','',t('Kā lasīt skaitļus?','How to read these numbers')),el('p','',t('Sākuma paradums atkārtojas, ja tas novērots vismaz 60% no vismaz desmit salīdzinājuma raundiem vismaz divās sērijās ar trim vai vairāk raundiem katrā. Atšķirība vismaz 30 procentpunktu apmērā starp šādām sērijām tiek atzīmēta atsevišķi. Vēlo aktivizāciju daļā ieskaita tikai raundus bez aktivizācijas zonā pirmajās piecās sekundēs.','Recurring requires 60% across at least ten comparison rounds, with hits in two or more series of at least three eligible rounds each. A spread of 30 percentage points across qualifying series is flagged separately. The late fraction counts only rounds without a cast here in the first five seconds.')));
 review.append(info);
}
