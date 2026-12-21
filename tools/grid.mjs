// Local adapter. Only the observations returned by validate() cross into the UI.
import { validate } from '../app/metrics.mjs';
import { readFile, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { zstdDecompressSync } from 'node:zlib';

function requireData(ok, reason) {
  if (!ok) throw new Error('GRID: ' + reason);
}
function time(s) {
  const ms = Date.parse(s);
  requireData(Number.isFinite(ms), 'invalid event clock');
  return ms;
}
function label(raw) {
  requireData(typeof raw === 'string' && raw.trim(), 'missing label');
  return raw.trim();
}
function pretty(text) {
  return label(text).replace(/[-_]+/g,' ').replace(/(^| )([a-z])/g, (_,gap,c)=>gap+c.toUpperCase());
}
const key = (playerId, ability) => JSON.stringify([playerId, ability]);
const sides = new Map([['defender','defense'],['attacker','attack']]);

// Each candidate is an actual early cast origin. Rank by distinct player-rounds
// in the area, using a fixed radius per map. Keep disjoint areas for comparison.
function chooseZones(bounds, observations) {
  const [l,b,r,t]=bounds, radius=.07*Math.min(r-l,t-b);
  const pts=[];
  for (const row of observations) if (row.valid) {
    for (const c of row.casts) if (c.t>=0 && c.t<20)
      pts.push({...c,k:JSON.stringify([row.matchId,row.round,row.team,row.player])});
  }
  // With no opening casts, base the spatial selection on the entire map sample.
  if (!pts.length) for (const row of observations) if (row.valid)
    for (const c of row.casts) pts.push({...c,k:JSON.stringify([row.matchId,row.round,row.team,row.player])});
  requireData(pts.length>0, 'map has no verified casts');
  const dist2=(p,q)=>(p.x-q.x)**2+(p.y-q.y)**2;
  const cells=new Set(), candidates=[];
  for(const p of pts) {
    const cell=Math.floor((p.x-l)/(radius/10))+','+Math.floor((p.y-b)/(radius/10));
    if(cells.has(cell)) continue;
    cells.add(cell);
    const distinct=new Set();
    for(const q of pts) if(dist2(p,q)<=radius**2) distinct.add(q.k);
    candidates.push({x:p.x,y:p.y,n:distinct.size});
  }
  candidates.sort((a,b)=>b.n-a.n||a.x-b.x||a.y-b.y);
  const zones=[];
  for(const p of candidates){
    if(zones.every(z=>dist2(p,z)>(2*radius)**2)) zones.push({name:'Z'+(zones.length+1),x:p.x,y:p.y,r:radius});
    if(zones.length===6)break;
  }
  return zones;
}
function roundStart(e, at, game, view) {
  const gs=e.actor.state, rs=e.target.state;
  requireData(gs.id===game.id && e.actor.id===game.id && rs.id===e.target.id &&
    rs.sequenceNumber===game.count+1 && rs.teams.length===2,'round identity or order');
  const obs = new Map(), participants=new Set(), teamSides=new Set();
  for(const t of rs.teams) {
    const team=gs.teams.find(a=>a.id===t.id), side=sides.get(t.side);
    requireData(team && side && team.side===t.side && t.players.length===5,'team or side');
    teamSides.add(side);
    for(const p of t.players) {
      const current=team.players.find(a=>a.id===p.id);
      requireData(p.participationStatus==='active' && !participants.has(p.id) && current?.abilities?.length,'incomplete starting lineup');
      participants.add(p.id);
      // Expand the actual round roster BEFORE joining events, so unused abilities
      // (including uncharged abilities) still contribute a zero round.
      for(const a of current.abilities) {
        const id=key(p.id,a.name);
        requireData(!obs.has(id),'repeated ability slot');
        const names={team:label(t.name),player:label(p.name),ability:pretty(a.name)};
        if(view && game.included) view.identify(names,t.id,p.id,a.name);
        obs.set(id, {matchId:game.matchId,map:game.map.name,...names,
          round:rs.sequenceNumber,side,valid:true,casts:[]});
      }
    }
  }
  requireData(teamSides.size===2,'side mismatch');
  game.count++;
  return {game,id:rs.id,at,live:null,end:null,obs,uses:[]};
}
// The optional server-only view binds source identities before validation strips
// metadata. Without a view the adapter continues to select zones on this series.
export function convert(events, supplements, view = undefined) {
  requireData(events.length>0 && events.length<=24000 && supplements.length<=12000,'input limits');
  const series=events[0].seriesId, byId=new Map(), seen=new Set(), extras=[];
  requireData(series && events[0].events?.[0]?.type==='grid-started-feed' &&
    events.at(-1).events?.at(-1)?.type==='grid-ended-feed','incomplete feed');
  view?.start(series);
  for(const a of supplements) {
    requireData(a.series_id===series && typeof a.in_grid==='boolean','different series');
    if(!a.in_grid){ extras.push(a);continue; }
    requireData(a.grid_event_id && !byId.has(a.grid_event_id),'ambiguous cast location');
    byId.set(a.grid_event_id,a);
  }
  const audit={games:0,rounds:0,uses:0,located:0,unreliable:0,missing:0,
    supplementalOnly:extras.length,extraInRound:0,excluded:0,observations:0,zero:0,plotted:0};
  let active=null, game=null, prev=null;
  const intervals=[],games=new Map(),maps=new Map(),roundKeys=new Set();
  let starts=0,stops=0;
  for (const packet of events) {
    requireData(packet.seriesId===series && Number.isInteger(packet.sequenceNumber) &&
      (prev===null || prev+1===packet.sequenceNumber),'feed gap or replay');
    prev=packet.sequenceNumber;
    const at=time(packet.occurredAt);
    // Keep source sequence order. Adjacent messages can be slightly out of
    // wall-clock order, particularly when events are batched.
    for(const e of packet.events) {
      switch(e.type) {
        case 'grid-started-feed':
          requireData(++starts===1, 'repeated feed marker');
          break;
        case 'grid-ended-feed':
          requireData(++stops===1, 'repeated feed marker');
          break;
        case 'series-started-game': {
          const g=e.target.state;
          requireData(!game && !active && g.id && g.id===e.target.id && !games.has(g.id),'unexpected game');
          const {min,max}=g.map.bounds;
          const map={name:pretty(g.map.name),bounds:[min.x,min.y,max.x,max.y]};
          requireData(map.bounds.every(Number.isFinite) && min.x<max.x && min.y<max.y,'map bounds');
          const aligned=view ? view.align(g.id,g.map.name,map,g.titleVersion) : map;
          if(aligned) {
            if (maps.has(map.name)) requireData(String(maps.get(map.name).bounds)===String(map.bounds),'map changed');
            else maps.set(map.name,aligned);
          }
          game={id:g.id,matchId:'G'+String(games.size+1).padStart(2,'0'),map,included:!!aligned,count:0};
          games.set(game.id,game);
          break;
        }
        case 'game-started-round':
          requireData(game && !active,'overlapping rounds');
          active=roundStart(e,at,game,view);
          requireData(active.id && !roundKeys.has(key(game.id,active.id)), 'repeated round id');
          roundKeys.add(key(game.id,active.id));
          break;
        case 'round-ended-freezetime':
          requireData(active && e.actor.id===active.id && active.live===null && at>=active.at,'live boundary');
          active.live=at;
          break;
        case 'player-used-ability':
          requireData(active && e.id && !seen.has(e.id),'unassigned or duplicate event');
          seen.add(e.id);
          active.uses.push({id:e.id,player:e.actor.id,ability:e.target.state.name,at});
          break;
        case 'game-ended-round': {
          requireData(active && e.actor.id===game.id && active.id===e.target.id &&
            e.target.state.finished && active.live!==null && at>active.live,'incomplete round');
          active.end=at;
          intervals.push(active);
          active=null;
          break;
        }
        case 'series-ended-game':
          requireData(game && game.count && !active && e.target.id===game.id && e.target.state.finished,'incomplete game');
          game=null;
          break;
      }
    }
  }
  requireData(!game && !active && intervals.length>0,'unclosed series');
  requireData([...byId.keys()].every(id=>seen.has(id)),'orphan GRID event');
  // Parse and check the whole feed, then restrict observations and quality
  // counters to games on compatible maps. This selection uses no cast outcomes.
  const selected=intervals.filter(r=>r.game.included);
  if(!selected.length) view?.noMaps();
  for(const r of selected){
    for(const u of r.uses) {
      const a=byId.get(u.id), row=r.obs.get(key(u.player,u.ability));
      requireData(row,'cast absent from starting roster');
      audit.uses++;
      if(!a){row.valid=false;audit.missing++;continue;}
      requireData(a.game_id===r.game.id && a.player_id===u.player && a.ability===u.ability &&
        time(a.occurred_at)===u.at,'conflicting event link');
      const p=a.interpolated?.position,[l,b,h,t]=r.game.map.bounds;
      const seconds=(u.at-r.live)/1000;
      if(a.quality!=='ok'||!Number.isFinite(p?.x)||!Number.isFinite(p?.y)||
        p.x<l||p.x>h||p.y<b||p.y>t||u.at<r.at||u.at>r.end||seconds< -600||seconds>=600) {
        row.valid=false;
        audit.unreliable++;
        continue;
      }
      audit.located++;
      row.casts.push({t:seconds,x:p.x,y:p.y});
    }
  }
  // A supplement alone is never a cast. If it falls inside a known round,
  // don't label the affected player/ability observation as a reliable zero.
  for(const a of extras){
    if(games.get(a.game_id)?.included===false){audit.supplementalOnly--;continue}
    const stamp=time(a.occurred_at);
    const relevant=selected.filter(r=>r.game.id===a.game_id && r.at<=stamp && stamp<=r.end);
    if(relevant.length)audit.extraInRound++;
    for(const r of relevant) {
      const row=r.obs.get(key(a.player_id,a.ability));
      if(row)row.valid=false;
    }
  }
  const rounds=selected.flatMap(r=>[...r.obs.values()]);
  for(const row of rounds) if(!row.valid)row.casts=[];
  const data=validate({version:1,rounds,maps:[...maps.values()].map(m=>({
    ...m,zones:m.zones ?? chooseZones(m.bounds,rounds.filter(o=>o.map===m.name))
  }))});
  audit.games=new Set(selected.map(r=>r.game.id)).size;
  audit.rounds=selected.length;
  audit.observations=data.rounds.length;
  for(const row of data.rounds) {
    if(!row.valid)audit.excluded++;
    else if(!row.casts.length)audit.zero++;
    else audit.plotted+=row.casts.length;
  }
  return {data,audit};
}

export async function readPilot(folder, {view} = {}) {
  const safeFile=async(name,max)=>{
    const file=join(folder,name);
    const stat=await lstat(file);
    requireData(stat.isFile() && stat.nlink===1 && stat.size<=max,'unexpected local file');
    return readFile(file);
  };
  const manifest=JSON.parse(await safeFile('provenance.json',65536));
  view?.checkRevision(manifest.revision);
  const open=async(name)=>{
    const file=manifest.files.find(f=>f.local===name);
    const bytes=await safeFile(name,12*1024*1024);
    requireData(file?.bytes===bytes.length && createHash('sha256').update(bytes).digest('hex')===file.sha256,'checksum mismatch');
    const text=zstdDecompressSync(bytes,{maxOutputLength:256*1024*1024}).toString('utf8');
    // A fully idle holdout may have a verified empty supplement. Any uses
    // in the event stream will still be marked missing and excluded.
    if(name==='abilities.jsonl.zst' && !text.trim()) return [];
    try{return text.trim().split(/\r?\n/).map(line=>JSON.parse(line))}
    catch{throw Error('GRID: invalid JSON line')}
  };
  return convert(await open('events.jsonl.zst'),await open('abilities.jsonl.zst'),view);
}
