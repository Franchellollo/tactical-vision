import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validate} from '../app/metrics.mjs';
import {example} from '../app/demo.mjs';
import {compareGames} from '../app/compare.mjs';
import {replayOptions,replayLane,replayClock} from '../app/replay.mjs';

const f={map:'Foundry',team:'Northstar',player:'Vesper',ability:'Tripwire',side:'defense',from:0,to:20,zone:'A Gate'};
const data=validate(example());
const study=compareGames(data,[],f);
const {choices,left,right}=replayOptions(data,f,study);

test('Replay opens on the late setup and nearest exception in the same comparison',()=>{
 const rows=[choices[left],choices[right]];
 assert.deepEqual(rows.map(r=>[r.matchId,r.round]),[['S02',12],['S02',11]]);
 const pair=rows.map(r=>replayLane(data,r,f,true));
 assert.deepEqual(pair.map(p=>[p.featured.area,p.featured.t]),[['A Gate',15.8],['B Hall',11.7]]);
 const c=replayClock(pair,f);
 assert.deepEqual([c.lo,c.initial,c.hi],[0,15.8,20]);
 assert.deepEqual(c.times,[...new Set(pair.flatMap(p=>p.events.map(e=>e.t)))].sort((a,b)=>a-b));
});

test('Only valid, matching game, map, round and side context enters each lane',()=>{
 const row=choices[left];
 const origin={x:219,y:270};
 const events=[-1,0,4.1,19.5,20].map(t=>({...origin,t}));
 const rival={...row,team:'Opponent',side:'attack',player:'One',casts:events};
 const others=[{...row,casts:events},{...rival,player:'Two',valid:false},{...rival,map:'Relay'},
  {...rival,matchId:'Other'},{...rival,round:2},{...rival,side:'defense'}];
 const d={maps:data.maps,rounds:others,replayRounds:[rival]};
 const own=replayLane(d,row,f,false);
 assert.equal(own.both,false);assert.equal(own.excluded,1);
 assert.deepEqual(own.events.map(e=>e.t),[0,4.1,19.5]);
 const paired=replayLane(d,row,f,true);
 assert.equal(paired.both,true);
 assert.deepEqual(paired.events.map(e=>e.role),['rival','target','rival','target','rival','target']);
 assert.deepEqual(replayClock([paired],f).times,[0,4.1,19.5]);
 const imported=replayLane({maps:d.maps,rounds:[...others,rival]},row,f,false);
 assert.deepEqual(imported,paired);
});

test('Keeps explicit zero-cast rounds and handles missing comparisons',()=>{
 const row={...choices[left],casts:[]};
 const d={maps:data.maps,rounds:[row]};
 const single=replayOptions(d,f,null);
 assert.equal(single.left,0);assert.equal(single.right,-1);
 assert.deepEqual(replayLane(d,row,f,false).events,[]);
 const empty=replayOptions({...d,rounds:[]},f,null);
 assert.deepEqual([empty.left,empty.right],[-1,-1]);
});

test('Earlier and later casts keep absolute time, including preparation',()=>{
 const row=choices[left],d={maps:data.maps,rounds:[row]};
 for(const [from,to] of [[-600,0],[0,20],[20,40],[40,600],[-600,600]]){
  const filter={...f,from,to};
  const lane=replayLane(d,row,filter,false);
  const c=replayClock([lane],filter);
  assert.ok(c.lo<c.hi&&c.lo>=from&&c.hi<=to);
  assert.deepEqual(c.times,row.casts.map(e=>e.t).filter(t=>t>=from&&t<to));
  assert.ok(c.times.every(t=>c.lo<=t&&t<=c.hi));
 }
});

test('The late alert still opens a delayed cast if only a subsequent comparison has one',()=>{
 const row=choices[left];
 const rows=[['S01',1,[9]],['S02',1,[2,16]],['S03',1,[5]],['S03',2,[]]].map(
  ([matchId,round,times])=>({...row,matchId,round,casts:times.map(t=>({x:219,y:270,t}))}));
 const d={maps:data.maps,rounds:rows};
 const o=replayOptions(d,f,compareGames(d,[],f));
 assert.deepEqual([o.choices[o.left].matchId,o.choices[o.left].hits[0].t],['S03',5]);
 assert.deepEqual([o.choices[o.right].matchId,o.choices[o.right].round],['S03',2]);
});
