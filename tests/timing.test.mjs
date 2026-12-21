import test from 'node:test';
import assert from 'node:assert/strict';
import {compareGames,openingTiming} from '../app/compare.mjs';
import {scout,validate} from '../app/metrics.mjs';
import {example} from '../app/demo.mjs';

const filter={map:'Field',team:'Blue',player:'Cyan',ability:'Wire',side:'defense',from:0,to:20,zone:'Gate'};
const map={name:filter.map,bounds:[0,0,100,100],zones:[{name:'Gate',x:10,y:10,r:5}]};
const cast=(t,x=10,y=10)=>({t,x,y});
function sample(rows){
 const rounds=rows.map((casts,i)=>({...filter,matchId:'A',round:i+1,valid:casts!==null,casts:casts??[]}));
 return scout(validate({version:1,maps:[map],rounds}),filter);
}

test('include left time edges and exclude the right edges and preparation',()=>{
 const result=sample([-1,0,4.999,5,9.999,10,14.999,15,19.999,20].map(t=>[cast(t)]));
 assert.deepEqual(openingTiming(result),[[1,2],[3,4],[5,6],[7,8]]);
 assert.equal(result.total,10);
});

test('first cast inside the circle wins once, even after earlier casts elsewhere',()=>{
 const result=sample([null,[],[cast(1,14,14)],[cast(1,30),cast(16),cast(6,13,14),cast(6,13,14)],[cast(-1),cast(15)]]);
 const before=structuredClone(result);
 assert.deepEqual(openingTiming(result),[[],[2],[],[3]]);
 assert.deepEqual([result.excluded,result.count,result.total],[1,2,4]);
 assert.deepEqual(result,before);
});

test('missing samples and zero-use games preserve distinct denominators',()=>{
 const missing=sample([null]), zero=sample([[],[cast(3,30)]]);
 assert.deepEqual(openingTiming(missing),[[],[],[],[]]);
 assert.deepEqual(openingTiming(zero),[[],[],[],[]]);
 assert.equal(missing.total,0);
 assert.equal(zero.total,2);
});

test('each synthetic game uses its own round indexes, including when a cast repeats',()=>{
 const study=compareGames(validate(example()),[],{
  map:'Foundry',team:'Northstar',player:'Vesper',ability:'Tripwire',side:'defense',from:0,to:20,zone:'A Gate'
 });
 const timings=study.entries.map(e=>openingTiming(e.sample));
 assert.deepEqual(timings.map(bins=>bins.map(bin=>bin.length)),[[2,3,3,2],[3,2,2,1],[2,4,2,1]]);
 assert.deepEqual(timings[1][0],[1,6,9]);
 study.entries.forEach(({sample:s},i)=>{
  assert.deepEqual(timings[i].flat().sort((a,b)=>a-b),s.rounds.flatMap((r,n)=>r.match?[n]:[]));
  assert.equal(s.total,12);
 });
});
