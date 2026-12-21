import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { zstdCompressSync } from 'node:zlib';
import { readPilot } from '../tools/grid.mjs';
import { readSeries } from '../tools/series.mjs';
import { scout } from '../app/metrics.mjs';
import { eventFeed } from '../app/scouting.mjs';

const filter={map:'Field',team:'Green',player:'Ivy',ability:'Trip Wire',side:'defense',from:0,to:20,zone:'Z1'};

// Artificial archives with stable keys and deliberately misleading display labels.
async function save(t,series, games=[{}], {revision='fixture-v1',corrupt=false}={}){
  const dir=await mkdtemp(fileURLToPath(new URL('./.series-test-',import.meta.url)));
  const files=[], created=[];
  t.after(async()=>{
    for(const path of created) await unlink(path);
    await rmdir(dir);
  });
  const put=async(name,bytes)=>{
    const path=join(dir,name);
    await writeFile(path,bytes,{flag:'wx'});
    created.push(path);
  };
  const events=[],links=[];
  const seriesId='secret-series-'+series;
  const stamp=ms=>new Date(Date.UTC(2026,0,1)+ms).toISOString();
  const emit=(ms,type,fields={})=>events.push({seriesId,sequenceNumber:events.length+1,
    occurredAt:stamp(ms),events:[{type,...fields}]});
  emit(0,'grid-started-feed');
  let base=1000;
  for(const [i,opt] of games.entries()){
    const id='secret-game-'+(opt.id??series+'-'+i);
    const map={name:opt.map??'field',bounds:{min:{x:0,y:0},max:{x:opt.width??100,y:100}}};
    emit(base,'series-started-game',{target:{id,state:{id,map,titleVersion:opt.patch}}});
    for(const [j,activations] of (opt.rounds??[[{x:25}]]).entries()){
      const teams=['Green','Blue'].map((team,n)=>({
        id:'secret-team-'+(n || opt.teamKey || 'first'),
        name:!n && opt.rename?'Renamed':team,
        side:n===Number(!!opt.swap)?'defender':'attacker',
        players:Array.from({length:5},(_,k)=>({
          id:'secret-player-'+n+'-'+k+(!n&&!k&&opt.replace?'-sub':''),
          name:!n&&!k?(opt.rename?'New nickname':'Ivy'):team+k,
          participationStatus:'active',abilities:[{name:!n&&!k&&opt.ability || 'trip-wire'}]
        }))
      }));
      const rid=id+'-round-'+j;
      emit(base,'game-started-round',{actor:{id,state:{id,teams}},
        target:{id:rid,state:{id:rid,sequenceNumber:j+1,teams}}});
      const live=base+5000;
      emit(live,'round-ended-freezetime',{actor:{id:rid}});
      for(const {x=25,ms=0,other=false,bad=false} of activations){
        const p=teams[Number(other)].players[0], ability=p.abilities[0].name;
        const eventId=id+'-event-'+links.length;
        emit(live+ms,'player-used-ability',{id:eventId,actor:{id:p.id},target:{state:{name:ability}}});
        links.push({series_id:seriesId,game_id:id,player_id:p.id,ability,quality:bad?'bad':'ok',
          grid_event_id:eventId,in_grid:true,occurred_at:stamp(live+ms),interpolated:{position:{x,y:30}}});
      }
      emit(live+30000,'game-ended-round',{actor:{id},target:{id:rid,state:{finished:true}}});
      base+=40000;
    }
    emit(base,'series-ended-game',{target:{id,state:{finished:true}}});
    base+=1000;
  }
  emit(base,'grid-ended-feed');
  for(const [local,rows] of [['events.jsonl.zst',events],['abilities.jsonl.zst',links]]){
    const bytes=zstdCompressSync(Buffer.from(rows.map(row=>JSON.stringify(row)).join('\n')));
    await put(local,bytes);
    files.push({local,bytes:bytes.length,sha256:corrupt?'bad':createHash('sha256').update(bytes).digest('hex')});
  }
  await put('provenance.json',JSON.stringify({revision,files}));
  return dir;
}

test('baseline stays identical, other games use its geometry and retain both teams',async t=>{
  const baseline=await save(t,'A');
  const holdout=await save(t,'B',[{map:'alternate'}, {rename:true,rounds:[
    [{x:90}], [{x:90}], [{x:26,ms:19999},{x:25,ms:20000}], [{other:true}], [{bad:true}]
  ]}]);
  const initial=await readPilot(baseline);
  const result=await readSeries([baseline,holdout]);
  assert.deepEqual({data:result.data,audit:result.audit},initial);
  assert.equal(result.comparisons.length,1);
  const {data,audit}=result.comparisons[0];
  assert.deepEqual(data.maps,initial.data.maps);
  assert.equal(data.maps[0].zones[0].x,25);
  assert.deepEqual([audit.games,audit.rounds,audit.uses,audit.excluded],[1,5,6,1]);
  const view=scout(data,filter);
  assert.deepEqual([view.count,view.total,view.excluded],[1,4,1]);
  assert.equal(view.rounds[2].hits.length,1);
  assert.deepEqual(view.rounds[3].hits,[]);
  assert.equal(view.rounds[3].matchId,'S02-G02');
  assert.equal(eventFeed(data,view.rounds[3]).items[0].team,'Blue');
  assert.ok(!JSON.stringify(result).includes('secret-'));
  assert.ok(!JSON.stringify(result).includes('New nickname'));
});

test('same names with different keys and side swaps cannot contaminate the selected slot',async t=>{
  const inputs=[await save(t,'A')];
  for(const [i,opt] of [{replace:true},{teamKey:'changed'},{ability:'trip_wire'},{swap:true}].entries()){
    inputs.push(await save(t,'B'+i,[opt]));
  }
  const {comparisons,screening}=await readSeries(inputs);
  assert.equal(comparisons.length,3); // the full side swap has no matching slot
  assert.equal(screening.incompatible,1);
  for(const {data} of comparisons){
    assert.equal(scout(data,filter).total,0);
    assert.equal(data.rounds.length,10);
  }
});

test('rejects repeated series, reused game keys, changed maps, revision drift and corrupt files',async t=>{
  const baseline=await save(t,'A',[{id:'one'}]);
  const other=await save(t,'B',[{id:'two'}]);
  const input=[baseline,baseline,other,
    await save(t,'B',[{id:'unseen'}]),
    await save(t,'C',[{id:'two'}]),await save(t,'D',[{id:'one'}]),
    await save(t,'E',[{width:101}]),await save(t,'F',[{map:'Field'}]),
    await save(t,'G',[{}],{revision:'other'}),await save(t,'H',[{}],{revision:null}),
    await save(t,'I',[{}],{corrupt:true}),
    await save(t,'J',[{id:'unseen'}])];
  const result=await readSeries(input);
  assert.deepEqual(result.screening,{requested:11,duplicates:4,revisionMismatch:2,incompatible:2,invalid:1});
  assert.equal(result.comparisons.length,2);
  assert.deepEqual(result.comparisons.map(c=>c.data.rounds[0].matchId),['S03-G01','S12-G01']);
  await assert.rejects(readSeries([input[10]]),/baseline unavailable/);
  await assert.rejects(readSeries([]),/baseline required/);
});

test('unused and wholly excluded comparison slots stay distinguishable without fitting new zones',async t=>{
  const result=await readSeries([await save(t,'A'),
    await save(t,'B',[{rounds:[[{other:true}],[]]}]),
    await save(t,'C',[{rounds:[[{bad:true}]]}]),
    await save(t,'D',[{rounds:[[],[]]}])]);
  assert.equal(result.comparisons.length,3);
  const [a,b,c]=result.comparisons.map(c=>scout(c.data,filter));
  assert.deepEqual([a.total,a.count,a.percent,a.excluded],[2,0,0,0]);
  assert.deepEqual([b.total,b.count,b.percent,b.excluded],[0,0,null,1]);
  assert.equal(result.comparisons[1].audit.plotted,0);
  assert.deepEqual([c.total,c.count,c.percent,c.excluded],[2,0,0,0]);
});

test('patch differences are map-specific and no version metadata leaves the adapter',async t=>{
  const initial=[
    {patch:'secret-release-a'},{map:'yard',patch:{name:'secret-release-b'}},
    {map:'quarry'},{map:'bend',patch:'secret-release-c'}
  ];
  const other=[
    {map:'yard',patch:'secret-release-z'}, {patch:'secret-release-a'},
    {map:'quarry',patch:'secret-release-b'}, {map:'other',patch:'secret-release-a'},
    {map:'bend',patch:'secret-release-c'}, {map:'bend',patch:'secret-release-d'}
  ];
  const report=await readSeries([await save(t,'A',initial),await save(t,'B',other)]);
  assert.deepEqual(report.comparisons[0].patchByMap,[
    {name:'Yard',changed:true},{name:'Field',changed:false},
    {name:'Quarry',changed:null},{name:'Bend',changed:null}
  ]);
  assert.ok(!JSON.stringify(report).includes('secret-release'));
});
