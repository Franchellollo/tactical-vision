// Local, offline audit of every ranked opening against the reference and holdouts.
// Only aggregate counts go to stdout. Never print input labels or raw records.
import fs from 'node:fs/promises';
import {join} from 'node:path';
import {zstdDecompressSync} from 'node:zlib';
import {readSeries} from './series.mjs';
import {patterns} from '../app/coach.mjs';
import {compareGames,openingTiming} from '../app/compare.mjs';
const requireTrue=(ok,code)=>{if(!ok)throw Error('Local series check: '+code)};
const pretty=text=>text.trim().replace(/[-_]+/g,' ').replace(/(^| )([a-z])/g,(_,gap,c)=>gap+c.toUpperCase());
const ts=s=>Date.parse(s);
async function parse(folder,name){
 const body=await fs.readFile(join(folder,name+'.jsonl.zst'));
 const text=zstdDecompressSync(body,{maxOutputLength:268435456}).toString('utf8').trim();
 return text ? text.split(/\r?\n/).map(line=>JSON.parse(line)) : [];
}
// Decode one verified source at a time. Reuse its index for every ranked filter.
async function rawSource(folder){
 const supplements=await parse(folder,'abilities');
 const linked=new Map(supplements.filter(p=>p.in_grid).map(p=>[p.grid_event_id,p]));
 const extras=supplements.filter(p=>!p.in_grid);
 const packets=await parse(folder,'events');
 const feed=packets.flatMap(p=>p.events.map(e=>({e,t:ts(p.occurredAt)})));
 const get=kind=>feed.filter(({e})=>e.type===kind);
 const ends=get('game-ended-round'),lives=get('round-ended-freezetime'),uses=get('player-used-ability');
 const games=new Map(get('series-started-game').map(({e},i)=>[e.target.id,'G'+String(i+1).padStart(2,'0')]));
 return {starts:get('game-started-round'),ends,lives,uses,linked,extras,games};
}
function independent(source,f,zone,target){
 const {starts,ends,lives,uses,linked,extras,games}=source;
 const results=new Map();
 for(const start of starts){
  const g=start.e.actor.state,r=start.e.target.state,m=g.map;
  const team=r.teams.find(t=>target?t.id===target.team:t.name.trim()===f.team);
  if(team?.side!==(f.side==='defense'?'defender':'attacker')||pretty(m.name)!==f.map)continue;
  const player=team.players.find(p=>target?p.id===target.player:p.name.trim()===f.player);
  if(!player)continue;
  const unit=g.teams.find(t=>t.id===team.id).players.find(p=>p.id===player.id);
  const a=unit.abilities.find(x=>target?x.name===target.ability:pretty(x.name)===f.ability);
  if(!a)continue;
  const bounds=[m.bounds.min.x,m.bounds.min.y,m.bounds.max.x,m.bounds.max.y];
  if(!target)target={team:team.id,player:player.id,map:m.name,ability:a.name,bounds};
  if(target.map!==m.name||bounds.some((n,i)=>target.bounds[i]!==n))continue;
  const stop=ends.find(p=>p.e.actor.id===g.id&&p.e.target.id===r.id);
  requireTrue(stop,'missing end');
  const inside=t=>t>=start.t&&t<=stop.t;
  const live=lives.filter(p=>p.e.actor.id===r.id&&inside(p.t));
  requireTrue(live.length===1,'live boundary');
  const zero=live[0].t;
  const related=c=>c.game_id===g.id&&c.player_id===player.id&&c.ability===a.name&&inside(ts(c.occurred_at));
  const signals=uses.filter(u=>inside(u.t)&&u.e.actor.id===player.id&&u.e.target.state.name===a.name)
     .map(u=>linked.get(u.e.id));
  const invalid=extras.some(related)||signals.some(c=>{
   if(!c||!related(c)||c.quality!=='ok')return true;
   const p=c.interpolated?.position,[l,b,h,t]=bounds;
   return !p||!(p.x>=l&&p.x<=h&&p.y>=b&&p.y<=t);
  });
  const game=games.get(g.id),round=r.sequenceNumber;
  const list=results.get(game)||[];
  results.set(game,list);
  if(invalid){list.push({round,kind:'excluded'});continue}
  const opening=signals.filter(c=>ts(c.occurred_at)>=zero&&ts(c.occurred_at)<zero+20000);
  // Use integer milliseconds and the squared radius independently of the UI.
  const insideMs=opening.filter(c=>{
   const {x,y}=c.interpolated.position;
   return (x-zone.x)**2+(y-zone.y)**2<=zone.r**2;
  }).map(c=>ts(c.occurred_at)-zero);
  const kind=insideMs.length?'in':opening.length?'else':'none';
  list.push({round,kind,ms:insideMs.length?Math.min(...insideMs):null});
 }
 return {target,results};
}

// Verify exact ordered round numbers, not only bar heights. A misplaced
// observation can change the map drill-down without changing any bar count.
export function checkGame(list,shown){
 const s=shown.sample;
 const valid=list.filter(x=>x.kind!=='excluded');
 const current=s.rounds.map(r=>[r.round,r.match?'in':r.hits.length?'else':'none']);
 const expected=valid.map(({round,kind})=>[round,kind]);
 requireTrue(JSON.stringify(expected)===JSON.stringify(current),'per-round classifications');
 requireTrue(s.total===valid.length && list.length-valid.length===s.excluded,'denominator');
 const byKind=kind=>valid.filter(item=>item.kind===kind);
 const matches=byKind('in');
 requireTrue(s.count===matches.length && shown.other===byKind('else').length &&
  shown.empty===byKind('none').length,'card counts');
 const expectedBins=[0,5000,10000,15000].map(start=>
  matches.filter(({ms})=>start<=ms&&ms<start+5000).map(({round})=>round));
 const actual=openingTiming(s).map(bin=>bin.map(index=>s.rounds[index].round));
 requireTrue(JSON.stringify(expectedBins)===JSON.stringify(actual),'first cast intervals');
}

async function check(folders){
 requireTrue(folders.length>=2,'pass the reference and at least one other directory');
 const {data,comparisons}=await readSeries(folders);
 requireTrue(comparisons.length===folders.length-1,'screened input');
 const others=comparisons.map(x=>x.data);
 const plays=patterns(data,Number.MAX_SAFE_INTEGER).map(({filter})=>{
  requireTrue(filter.from===0&&filter.to===20,'time window');
  const map=data.maps.find(m=>m.name===filter.map);
  const zone=map.zones.find(z=>z.name===filter.zone);
  const study=compareGames(data,others,filter,true);
  return {filter,zone,study};
 });
 requireTrue(plays.find(p=>p.filter.side==='defense')?.study.sets>0,'no matching comparison series');
 const coverage=[];
 for(const [index,folder] of folders.entries()){
  const source=await rawSource(folder);
  const prefix=index?'S'+String(index+1).padStart(2,'0')+'-':'';
  let views=0;
  for(const play of plays){
   const {filter,zone,study}=play;
   const raw=independent(source,filter,zone,play.identity);
   if(!index){
    requireTrue(raw.target && raw.results.size,'reference identity');
    play.identity=raw.target;
   }
   const ui=study.entries.filter(e=>e.series===index&&e.sample.total+e.sample.excluded>0);
   requireTrue(raw.results.size===ui.length,'matched games');
   for(const [game,list] of raw.results){
    const shown=ui.find(entry=>entry.id===prefix+game);
    requireTrue(shown && JSON.stringify(shown.sample.area)===JSON.stringify(zone),'game and circle');
    checkGame(list,shown);
    if(shown.sample.total)views++;
   }
  }
  coverage.push(views);
 }
 console.log('PASS | exact roster, circle, clock, denominator and round membership in four first-cast intervals',
  '| ranked openings',plays.length,'| reference views',coverage[0],
  '| comparison views',coverage.slice(1).reduce((a,b)=>a+b,0));
}
if(import.meta.main)check(process.argv.slice(2)).catch(()=>{
 console.error('Series audit failed. Check local pairing, screening, round classifications and opening intervals.');
 process.exitCode=1;
});
