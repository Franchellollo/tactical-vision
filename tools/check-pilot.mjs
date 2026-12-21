// Independent raw-to-ranked-result cross-check. Prints totals, never match records.
import fs from 'node:fs';
import {join} from 'node:path';
import {zstdDecompressSync} from 'node:zlib';
import {readPilot} from './grid.mjs';
import {patterns} from '../app/coach.mjs';
import {scout} from '../app/metrics.mjs';
const folder=process.argv[2];
if(!folder)throw Error('Missing local folder');
const {data,audit}=await readPilot(folder);
const parse=name=>zstdDecompressSync(fs.readFileSync(join(folder,name+'.jsonl.zst')),{maxOutputLength:268435456})
 .toString('utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x));
const stamp=x=>Date.parse(x);
const canon=text=>text.trim().replace(/[-_]+/g,' ').toLowerCase();
const links=parse('abilities');
const positions=new Map(links.filter(a=>a.in_grid).map(a=>[a.grid_event_id,a]));
const unlinked=links.filter(a=>!a.in_grid);
const records=parse('events').flatMap(p=>p.events.map(e=>({e,t:stamp(p.occurredAt)})));
const ofType=type=>records.filter(r=>r.e.type===type);
const starts=ofType('game-started-round'), stops=ofType('game-ended-round'), live=ofType('round-ended-freezetime'), uses=ofType('player-used-ability');
const check=(condition,why)=>{if(!condition)throw Error(why)};
check(starts.length===audit.rounds && uses.length===audit.uses,'source counts');
const plays=patterns(data,10000);
check(plays.length>0,'no recurrent plays');
for(const {filter:f,count,total,percent} of plays){
 const z=data.maps.find(m=>m.name===f.map).zones.find(z=>z.name===f.zone);
 const verified=[];
 for(const start of starts){
  const g=start.e.actor.state,r=start.e.target.state;
  if(canon(g.map.name)!==canon(f.map))continue;
  const team=r.teams.find(t=>t.name===f.team);
  if(!team||team.side!==(f.side==='attack'?'attacker':'defender'))continue;
  const player=team.players.find(p=>p.name===f.player);
  if(!player)continue;
  const unit=g.teams.flatMap(t=>t.players).find(p=>p.id===player.id);
  if(!unit.abilities.some(a=>canon(a.name)===canon(f.ability)))continue;
  const stop=stops.find(p=>p.e.actor.id===g.id&&p.e.target.id===r.id);
  const t0=live.find(p=>p.e.actor.id===r.id&&p.t>=start.t&&p.t<=stop.t).t;
  const matches=a=>a.game_id===g.id&&a.player_id===player.id&&canon(a.ability)===canon(f.ability)&&
   stamp(a.occurred_at)>=start.t&&stamp(a.occurred_at)<=stop.t;
  if(unlinked.some(matches))continue;
  // Match by time and identifiers, not by walking the adapter state machine.
  const signals=uses.filter(u=>u.t>=start.t&&u.t<=stop.t&&u.e.actor.id===player.id&&canon(u.e.target.state.name)===canon(f.ability)).map(u=>positions.get(u.e.id));
  if(signals.some(a=>!a||!matches(a)||a.quality!=='ok'))continue;
  const opening=signals.filter(a=>stamp(a.occurred_at)>=t0&&stamp(a.occurred_at)<t0+20000);
  const hit=opening.some(a=>{
   const {x,y}=a.interpolated.position;
   return (x-z.x)**2+(y-z.y)**2<=z.r*z.r;
  });
  verified.push([r.sequenceNumber,hit,opening.length]);
 }
 const hits=verified.filter(r=>r[1]).length;
 const detail=scout(data,f).rounds.map(row=>[row.round,row.match,row.hits.length]);
 check(verified.length===total&&hits===count&&Math.round(100*hits/total)===percent,'ranked percentage');
 check(JSON.stringify(verified)===JSON.stringify(detail),'individual round coverage');
}
const first=plays[0];
console.log({validatedPatterns:plays.length,firstCount:first.count,firstTotal:first.total,firstRate:first.percent,
 earlyRangeSec:[first.filter.from,first.filter.to],zone:first.filter.zone,side:first.filter.side,
 firstMatches:scout(data,first.filter).breakdown.length,excludedInFirst:scout(data,first.filter).excluded});
