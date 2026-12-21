import test from 'node:test';
import assert from 'node:assert/strict';
import {validate} from '../app/metrics.mjs';
import {example} from '../app/demo.mjs';
import {compareGames} from '../app/compare.mjs';
import {replayOptions} from '../app/replay.mjs';

const data=validate(example());
const f={map:'Foundry',team:'Northstar',player:'Vesper',ability:'Tripwire',side:'defense',from:0,to:20,zone:'A Gate'};
const study=compareGames(data,[],f);

test('Replay retains every explicit selection across a fresh calculation including zero-cast rounds',()=>{
 for(const r of study.entries.flatMap(e=>e.sample.rounds)){
  const {choices,left,right}=replayOptions(data,f,study,{...r});
  assert.equal(choices[left],r);
  assert.notEqual(left,right);
 }
});
test('a stale observation from another player cannot change the default pair',()=>{
 const r=study.entries[1].sample.rounds[2];
 const {choices,left,right}=replayOptions(data,f,study,{...r,player:'someone else'});
 assert.equal(choices[left].round,12);
 assert.equal(choices[right].round,11);
});
