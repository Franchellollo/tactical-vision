import {test} from 'node:test';
import assert from 'node:assert/strict';
import {example} from '../app/demo.mjs';
import {validate} from '../app/metrics.mjs';
import {pregameProfiles} from '../app/pregame.mjs';
import {replayOptions,replayLane} from '../app/replay.mjs';
import {compareGames} from '../app/compare.mjs';
import {boardEvidence} from '../app/board.mjs';
const f={map:'Foundry',team:'Northstar',player:'Vesper',ability:'Tripwire',side:'defense',from:0,to:20,zone:'A Gate'};
const data=validate(example());
test('match prep keeps two different denominators, timing and side',()=>{
 const h=pregameProfiles(data,[],f)[0];
 assert.deepEqual([h.player,h.zone,h.ability,h.base,h.baseTotal,h.count,h.total,h.median,h.delta],['Vesper','A Gate','Tripwire',10,12,17,24,7.9,-12.5]);
 assert.deepEqual([h.x.late,h.x.quiet,h.x.strength,h.x.recommend],[12,19,'moderate',true]);
 assert.deepEqual(h.x.bySeries.map(g=>[g.late,g.quiet]),[[5,9],[7,10]]);
 assert.ok(h.recurrent);
 assert.deepEqual(pregameProfiles(data,[],{...f,team:'unknown'}),[]);
});
const subset=(...ids)=>({maps:data.maps,rounds:data.rounds.filter(r=>ids.includes(r.matchId))});
test('two games in a single comparison series remain limited, including for self-scout',()=>{
 const h=pregameProfiles(subset('S01'),[subset('S02','S03')],f,true).find(h=>h.player===f.player&&h.ability===f.ability);
 assert.deepEqual([h.games,h.total,h.count,h.x.strength,h.x.recommend,h.recurrent],[1,24,17,'limited',false,false]);
});
test('separate private inputs can replay only supplied events from the matching game',()=>{
 const base=subset('S01'),other=subset('S02'),study=compareGames(base,[other],f,true);
 const pair=replayOptions(base,f,study,{...study.entries[1].sample.rounds[2]});
 const row=pair.choices[pair.left];
 assert.equal(row.matchId,'S02');assert.equal(row.round,3);
 assert.equal(replayLane(base,row,f,false).events.length,0);
 const lane=replayLane({maps:base.maps,rounds:[...base.rounds,...other.rounds]},row,f,false);
 assert.equal(lane.featured.t,5.1);assert.ok(!lane.both);
});
test('a later game cannot pick the reference zone and a player without comparison data is never rated',()=>{
 const one=subset('S01'),h=pregameProfiles(one,[],f)[0];
 assert.equal(h.x.strength,'limited');assert.equal(h.rate,null);assert.equal(h.recurrent,false);
 const k=pregameProfiles(data,[],f).find(k=>k.ability===h.ability&&k.player===h.player);
 assert.equal(k.zone,h.zone);
});
test('a late sample and a pair of windows count repeated activation differently',()=>{
 const study=compareGames(data,[],f),zone=study.baselineGame.sample.area;
 const windows=boardEvidence(study,zone,0,15);
 assert.equal(windows.comparison.total,24);
 assert.equal(windows.comparison.windows[0].count,5);
 assert.ok(windows.comparison.both>0);
 const h=pregameProfiles(data,[],f)[0];assert.equal(h.x.late,12);
});
