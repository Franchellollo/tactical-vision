// Input: one observation per eligible player / ability / round. Zero events are explicit.
const fail=(code)=>{throw new TypeError(code)};
const finite=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e8;
const label=s=>typeof s==='string'&&s===s.trim()&&s.length>0&&s.length<=60&&!/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(s);
function list(x,max,min=1){
  if(!Array.isArray(x)||x.length<min||x.length>max)fail('list');
  return x;
}
function unique(set,v){
  if(set.has(v))fail('duplicate');
  set.add(v);
}
export function validate(data){
  if(data?.version!==1)fail('schema');
  const lookup=new Map(), seen=new Set(), ids=new Set();
  const maps=list(data.maps,30).map(m=>{
    if(!m||!label(m.name)||lookup.has(m.name))fail('map');
    const [l,b,r,t]=list(m.bounds,4,4);
    if(!m.bounds.every(finite)||r-l<0.0001||t-b<0.0001||Math.max((r-l)/(t-b),(t-b)/(r-l))>16)fail('bounds');
    const inside=({x,y})=>finite(x)&&finite(y)&&x>=l&&x<=r&&y>=b&&y<=t;
    const names=new Set();
    const zones=list(m.zones,12).map(z=>{
      if(!z||!label(z.name)||!inside(z)||!finite(z.r)||z.r<=0||z.r>Math.hypot(r-l,t-b))fail('zone');
      unique(names,z.name);
      return {name:z.name,x:z.x,y:z.y,r:z.r};
    });
    lookup.set(m.name,inside);
    return {name:m.name,bounds:[l,b,r,t],zones};
  });
  let size=0;
  const rounds=list(data.rounds,25000,0).map(row=>{
    if(!row||![row.matchId,row.map,row.team,row.player,row.ability].every(label)||!lookup.has(row.map))fail('row');
    const {matchId,map,round,team,player,ability,side,valid}=row;
    if(!Number.isInteger(round)||round<1||round>200||!['defense','attack'].includes(side)||typeof valid!=='boolean')fail('round');
    unique(seen,JSON.stringify([matchId,map,round,team,player,ability]));
    const casts=[],keys=new Set();
    for(const c of list(row.casts,100,0)){
      if(!c||!finite(c.t)||c.t< -600||c.t>=600||!lookup.get(map)(c))fail('cast');
      const id=JSON.stringify([c.t,c.x,c.y]);
      if(keys.has(id))continue;
      keys.add(id);
      if(++size>75000)fail('events');
      casts.push({t:c.t,x:c.x,y:c.y});
    }
    ids.add(map);
    return {matchId,map,round,team,player,ability,side,valid,casts:casts.sort((a,b)=>a.t-b.t)};
  });
  if(rounds.length&&ids.size!==maps.length)fail('unusedMap');
  return {version:1,maps,rounds};
}
export function contains(zone,point){
  return Math.hypot(point.x-zone.x,point.y-zone.y)<=zone.r;
}
export function scout(data,filter){
  const map=data.maps.find(m=>m.name===filter.map);
  const target=map?.zones.find(z=>z.name===filter.zone);
  if(!target||!Number.isFinite(filter.from)||!Number.isFinite(filter.to)||filter.from>=filter.to)fail('filter');
  const groups=new Map(),rounds=[];
  let excluded=0,count=0;
  const fields=['map','team','player','side','ability'];
  for(const row of data.rounds){
    if(!fields.every(field=>filter[field]===row[field]))continue;
    if(!row.valid){excluded++;continue}
    const hits=row.casts.filter(c=>c.t>=filter.from&&c.t<filter.to);
    const match=hits.some(p=>contains(target,p));
    let g=groups.get(row.matchId);
    if(!g){g={matchId:row.matchId,count:0,total:0};groups.set(row.matchId,g)}
    g.total++;if(match){count++;g.count++}
    rounds.push({...row,hits,match});
  }
  const total=rounds.length;
  return {rounds:rounds.sort((a,b)=>a.matchId.localeCompare(b.matchId,undefined,{numeric:true})||a.round-b.round),total,count,
    percent:total?Math.round(count*100/total):null,excluded,area:target,zone:target.name,breakdown:[...groups.values()]};
}
