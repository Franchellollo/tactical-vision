import test from 'node:test';
import assert from 'node:assert/strict';
import {compareGames,comparisonNote,suggestZone} from '../app/compare.mjs';
import {validate} from '../app/metrics.mjs';
import {example} from '../app/demo.mjs';

const f={map:'Vale',team:'Fox',player:'Cyan',ability:'Shade',side:'defense',from:0,to:20,zone:'Z1'};
const m={name:f.map,bounds:[-100,-100,100,100],zones:[{name:f.zone,x:40,y:20,r:10}]};
const hit=(t=0,x=40)=>({x,y:20,t});
function fixture(id,rows,map=m){
 return validate({version:1,maps:[map],rounds:rows.map((entry,i)=>({
    ...f,matchId:id,round:i+1,valid:true,casts:[],...entry
 }))});
}
const a=fixture('R',[{casts:[hit()]},{casts:[]},{valid:false}]);
const b=fixture('T',[{casts:[hit(.25,50),hit(1,50),hit(2,-40)]},{casts:[hit(0,-40)]},{casts:[hit(20),hit(-1)]},{valid:false}],{...m,zones:[{...m.zones[0],x:-40}]});
test('freeze baseline radius and origin, count rounds once, include t=0 and exclude t=20',()=>{
 const study=compareGames(a,[b],f,true),e=study.entries[1];
 assert.deepEqual(e.sample.area,m.zones[0]);
 assert.deepEqual([e.sample.count,e.sample.total,e.difference,e.other,e.empty,e.sample.excluded],[1,3,2,1,1,1]);
 assert.equal(e.sample.rounds[0].match,true);
 assert.equal(e.sample.rounds[1].match,false);
 assert.equal(study.baselineGame.sample.count,1);
 assert.equal(study.total,3);
 assert.match(comparisonNote(study,false),/too small/);
});
test('exclude missing, incompatible, invalid and duplicate samples without inventing zero rates',()=>{
 const wrong=fixture('N',[{}],{...m,bounds:[-100,-100,101,100]});
 const invalid=fixture('I',[{valid:false}]);
 const absent=fixture('M',[{team:'Other'},{player:'Other'},{side:'attack'},{ability:'Other'}]);
 const study=compareGames(a,[wrong,invalid,absent,a],f,true);
 assert.deepEqual(study.entries.slice(1).map(e=>e.reason),['map','excluded','missing','duplicate']);
 assert.equal(study.entries[2].sample.excluded,1);
 assert.ok(study.entries.slice(1).every(e=>e.sample.percent===null));
 assert.deepEqual([study.sets,study.count,study.total],[0,0,0]);
 assert.match(comparisonNote(study,true),/Nav salīdzināmu/);
});
test('zero use in eligible holdouts is an observed zero, not missing data',()=>{
 const u=fixture('U',Array.from({length:6},()=>({})));
 const v=fixture('V',Array.from({length:6},()=>({casts:[hit(2,-40)]})));
 const study=compareGames(a,[u,v],f,true);
 assert.deepEqual([study.sets,study.total,study.count,study.covered],[2,12,0,0]);
 assert.equal(study.entries[1].sample.percent,0);
 assert.equal(study.entries[1].empty,6);
 assert.match(comparisonNote(study,true),/neatkārtojās/);
});
test('one additional series with more than one game cannot count as two series',()=>{
 const series={...b,rounds:[...b.rounds,...b.rounds.map(r=>({...r,matchId:'T2'}))]};
 const study=compareGames(a,[series],f,true);
 assert.deepEqual([study.sets,study.entries.length,study.total,study.covered],[1,3,6,1]);
});
test('synthetic holdouts use games in file order and keep a separate denominator',()=>{
 const sample=validate(example());
 const study=compareGames(sample,[],{map:'Foundry',team:'Northstar',player:'Vesper',ability:'Tripwire',side:'defense',from:0,to:20,zone:'A Gate'});
 assert.deepEqual(study.entries.map(e=>e.sample.count),[10,8,9]);
 assert.deepEqual([study.sets,study.count,study.total],[2,17,24]);
 assert.match(comparisonNote(study,false),/17 of 24/);
});

test('the first game alone chooses the default comparison circle',()=>{
 const map={...m,zones:[...m.zones,{name:'Z2',x:-40,y:20,r:10}]};
 const later=fixture('B',Array.from({length:8},()=>({casts:[hit(2,-40)]})),map);
 const all={...later,rounds:[...a.rounds,...later.rounds]};
 assert.equal(suggestZone(all,f,false),'Z2');
 assert.equal(suggestZone(all,f,true),'Z1');
 const invalid=fixture('First',[{valid:false}],map);
 all.rounds=[...invalid.rounds,...later.rounds];
 const study=compareGames(all,[],f);
 assert.equal(study.baselineGame.sample.total,0);
 assert.match(comparisonNote(study,false),/No valid reference/);
});
