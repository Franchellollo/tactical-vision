import test from 'node:test';
import assert from 'node:assert/strict';
import {checkGame} from '../tools/check-series.mjs';
import {compareGames} from '../app/compare.mjs';
import {validate} from '../app/metrics.mjs';

// Synthetic rounds only. The expected clock uses integer milliseconds.
function fixture(){
 const filter={map:'Field',team:'Blue',player:'Cyan',ability:'Wire',side:'defense',from:0,to:20,zone:'Gate'};
 const map={name:filter.map,bounds:[0,0,100,100],zones:[{name:'Gate',x:10,y:10,r:5}]};
 const cast=(t,x=10)=>({t,x,y:10});
 const events=[null,[cast(-1),cast(20)],[cast(4,22)],[cast(0)],[cast(1,19),cast(12),cast(5)],
  [cast(10)],[cast(15)],[cast(19.999)]];
 const rounds=events.map((casts,i)=>({...filter,matchId:'A',round:i+1,valid:casts!==null,casts:casts??[]}));
 const data=validate({version:1,maps:[map],rounds});
 const shown=compareGames(data,[],filter,true).entries[0];
 const list=[{round:1,kind:'excluded'},{round:2,kind:'none'},{round:3,kind:'else'},
  ...[0,5000,10000,15000,19999].map((ms,i)=>({round:i+4,kind:'in',ms}))];
 return {list,shown};
}

test('audit checks integer time boundaries and first in-zone cast per eligible round',()=>{
 const {list,shown}=fixture();
 assert.doesNotThrow(()=>checkGame(list,shown));
});

test('same bar heights with swapped rounds fail the opening audit',()=>{
 const {list,shown}=fixture();
 [list[3].ms,list[4].ms]=[list[4].ms,list[3].ms];
 assert.throws(()=>checkGame(list,shown),/first cast intervals/);
});

test('audit rejects a denominator that drops rounds with no cast',()=>{
 const {list,shown}=fixture();
 shown.sample.total-=shown.empty;
 assert.throws(()=>checkGame(list,shown),/denominator/);
});
