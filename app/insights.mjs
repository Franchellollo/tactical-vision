import {contains} from './metrics.mjs';

// Evaluate only the held-out series. The first five seconds are a condition,
// never a claim that the site is safe. Count each eligible round once.
export function lateEvidence(study,filter){
 const examples=[],others=[],early=[],unused=[],groups=new Map();
 const opening=filter.from===0 && filter.to===20;
 let total=0, excluded=0;
 if(opening)for(const e of study.entries){
   if(e.series===0)continue;
   const {rounds,area}=e.sample;
   if(!groups.has(e.series))groups.set(e.series,{series:e.series,ids:[],total:0,early:0,quiet:0,late:0,rate:null});
   const group=groups.get(e.series);
   if(e.id)group.ids.push(e.id);
   group.total+=rounds.length;
   excluded+=e.sample.excluded;
   for(const r of rounds){
     total++;
     const first=r.hits.find(c=>contains(area,c));
     if(first && first.t<5){early.push(r);group.early++;continue}
     group.quiet++;
     if(first){examples.push(r);group.late++}
     else if(r.hits.length) others.push(r);
     else unused.push(r);
   }
 }
 const quiet=total-early.length, late=examples.length;
 const rate=quiet?Math.round(100*late/quiet):null;
 // Keep every comparison visible, including series with no eligible rounds.
 // Tiny series contribute to the pooled rate but cannot establish repetition.
 const bySeries=[...groups.values()];
 let series=0,seen=0,qualified=0,repeated=0,low,high;
 for(const g of bySeries){
   if(!g.quiet)continue;
   g.rate=Math.round(100*g.late/g.quiet);
   series++;
   if(g.late)seen++;
   if(g.quiet<3)continue;
   qualified++;
   if(g.late)repeated++;
   if(!low||g.late*low.quiet<low.late*g.quiet)low=g;
   if(!high||g.late*high.quiet>high.late*g.quiet)high=g;
 }
 // Compare exact fractions. A displayed gap of 30 pp may be just below 30.
 // Input order does not establish chronology, so report range, not a trend.
 const gap=qualified<2?0:100*(high.late*low.quiet-low.late*high.quiet);
 const denominator=qualified<2?1:high.quiet*low.quiet;
 const spread=qualified<2?null:Math.round(gap/denominator);
 const drift=gap>=30*denominator;
 const concentrated=seen===1&&series>=2;
 const limited=!study.baselineGame?.sample.total||quiet<10||qualified<2;
 const mixed=drift||concentrated||(late>0&&repeated<2);
 const strength=limited?'limited':mixed?'mixed':qualified>=3&&quiet>=20?'strong':'moderate';
 const supported=strength==='moderate'||strength==='strong';
 const recommend=supported&&late*2>=quiet;
 return {opening,total,excluded,quiet,late,rate,examples,others,unused,early,supported,series,
   bySeries,seen,qualified,concentrated,spread,drift,strength,recommend};
}

// Use the first matching game to pick a zone, then score it on the others.
// Scope before grouping to avoid repeated scans through unrelated rosters.
export function teamHabits(data,filter){
 const m=data.maps.find(o=>o.name===filter.map);
 if(!m)return [];
 const groups=new Map();
 for(const r of data.rounds){
   if(r.map!==filter.map||r.side!==filter.side||r.team!==filter.team)continue;
   const key=JSON.stringify([r.player,r.ability]);
   if(!groups.has(key))groups.set(key,{player:r.player,ability:r.ability,first:r.matchId,rows:[]});
   groups.get(key).rows.push(r);
 }
 const habits=[];
 for(const {player,ability,first,rows} of groups.values()){
   const ref=rows.filter(r=>r.matchId===first&&r.valid);
   const other=rows.filter(r=>r.matchId!==first&&r.valid);
   if(!ref.length||!other.length)continue;
   const castsFrom=(r,zone)=>r.casts.some(c=>c.t>=0&&c.t<20&&contains(zone,c));
   const [zone,base]=m.zones.map(z=>[z,ref.filter(r=>castsFrom(r,z)).length]).sort((a,b)=>b[1]-a[1])[0];
   if(!base)continue;
   const repeats=other.filter(r=>castsFrom(r,zone));
   const games=new Set(other.map(r=>r.matchId)).size;
   const seen=new Set(repeats.map(r=>r.matchId)).size;
   const count=repeats.length,total=other.length;
   habits.push({first,base,baseTotal:ref.length,player,ability,zone:zone.name,count,total,games,seen,
     rate:Math.round(100*count/total),recurrent:games>=2&&seen>=2&&total>=10&&count*5>=3*total});
 }
 return habits.sort((a,b)=>Number(b.recurrent)-Number(a.recurrent)||b.count*a.total-a.count*b.total||b.total-a.total);
}

// The two fictional sides have disjoint IDs in the source simulator. The
// opposing side is staged for replay only and never enters a scouting sample.
export function demoOpposition(data){
 return data.rounds.map(r=>{
   const n=Number(r.matchId.slice(1));
   const shift=n<=6?6:-6;
   return {...r,matchId:'S'+String(n+shift).padStart(2,'0'),round:r.round>12?r.round-12:r.round+12};
 });
}
