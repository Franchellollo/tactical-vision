import test from 'node:test';
import assert from 'node:assert/strict';
import {eventFeed,preparation} from '../app/scouting.mjs';
import {scout,validate} from '../app/metrics.mjs';
const a={map:'Field',round:2,team:'One',side:'defense',player:'Uno',ability:'Pulse',valid:true,matchId:'G01',casts:[{x:2,y:4,t:3}]};
const b={...a,side:'attack',player:'Duo',team:'Two',ability:'Echo',casts:[{x:2,y:4,t:-1},{x:2,y:4,t:4}]};
const z={name:'Z1',x:2,y:4,r:1};
const base=rounds=>validate({version:1,maps:[{name:a.map,bounds:[0,0,10,10],zones:[z]}],rounds});
test('round sequence spans teams but never mixes maps, games, rounds or unreliable actions',()=>{
 const data=base([a,b,{...b,round:3},{...a,matchId:'G02'},{...a,valid:false,ability:'Blind'}]);
 const before=structuredClone(data);
 const {items,omitted}=eventFeed(data,a);
 assert.deepEqual(items.map(p=>[p.t,p.team]),[[-1,'Two'],[3,'One'],[4,'Two']]);
 assert.equal(omitted,1);
 assert.deepEqual(data,before);
});
test('early tactical notes use only first zone hits in covered rounds and require sufficient evidence',()=>{
 const f={...a,zone:'Z1',from:0,to:20};
 const data=base(Array.from({length:6},(_,i)=>({...a,round:i+1,casts:i<3?[{t:i+2,x:2,y:4},{t:18,x:2,y:4}]:[]})));
 const result=scout(data,f);
 assert.match(preparation(result,f,false),/2 to 4 s/);
 assert.equal(preparation(result,{...f,to:40},false),'');
 assert.equal(preparation(scout(base(data.rounds.slice(0,5)),f),f,true),'');
 assert.equal(preparation(scout(base(data.rounds.map(r=>({...r,casts:[]}))),f),f,true),'');
});
