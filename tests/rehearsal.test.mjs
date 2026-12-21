import test from 'node:test';
import assert from 'node:assert/strict';
import {rehearsalExample,routePosition,addWaypoint,retimePoint} from '../app/rehearsal.mjs';
import {strategySnapshot} from '../app/playbook.mjs';
import {example} from '../app/demo.mjs';
import {boardEvidence} from '../app/board.mjs';
import {compareGames} from '../app/compare.mjs';
import {validate} from '../app/metrics.mjs';
const data=validate(example()),map=data.maps[0],filter={...data.rounds[0],zone:'A Gate',from:0,to:20};
const planned=()=>rehearsalExample(map,filter,true);

test('authored rehearsal belongs to one simulated profile and never to incoming data',()=>{
 assert.equal(planned().length,3);
 assert.deepEqual(rehearsalExample(map,filter,false),[]);
 assert.deepEqual(rehearsalExample(data.maps[1],filter,true),[]);
 for(const field of ['team','side','player','ability'])assert.deepEqual(rehearsalExample(map,{...filter,[field]:'other'},true),[]);
 const routes=planned();routes[0].points[0][0]=.99;
 assert.notEqual(planned()[0].points[0][0],.99);
});
test('single point holds, gaps hold, interpolation stays on the drawn segments',()=>{
 assert.equal(routePosition([],1),null);
 assert.deepEqual(routePosition([[.2,.7,1]],15),[.2,.7]);
 const points=[[0,0,2],[0,1,6],[1,1,10],[1,1,15]];
 for(const [t,pos] of [[-1,[0,0]],[2,[0,0]],[4,[0,.5]],[6,[0,1]],[8,[.5,1]],[10,[1,1]],[13,[1,1]],[22,[1,1]]]){
   routePosition(points,t).forEach((a,i)=>assert.ok(Math.abs(a-pos[i])<1e-10));
 }
 for(let i=0;i<600;i++){
  const [x,y]=routePosition(points,i/30);assert.ok(x===0||y===1);assert.ok(x>=0&&y>=0&&x<=1&&y<=1);
 }
});
test('each marker is separated from the others throughout the full example',()=>{
 const routes=planned();
 for(let i=0;i<=600;i++){
  const marks=routes.map(({points})=>routePosition(points,i/30));
  for(let a=0;a<marks.length;a++)for(let b=0;b<a;b++){
   const [x,y]=marks[a],[u,v]=marks[b];
   assert.ok(Math.hypot((x-u)*840,(y-v)*440)>29);
  }
 }
});
test('editing preserves strict timing and allows a delay, a stop and an earlier finish',()=>{
 const r={id:5,points:[]};
 for(let i=0;i<11;i++)assert.equal(addWaypoint(r,[-1,2]),true);
 assert.equal(addWaypoint(r,[.5,.4]),false);assert.equal(r.points.length,11);
 assert.deepEqual(r.points[10],[0,1,20]);
 assert.equal(retimePoint(r.points,0,4),true);assert.equal(r.points[0][2],1.5);
 assert.equal(retimePoint(r.points,1,0),false);
 assert.equal(retimePoint(r.points,10,19),true);
 assert.equal(addWaypoint(r,[.7,.3]),true);
 assert.equal(retimePoint(r.points,11,NaN),false);
 assert.equal(retimePoint(r.points,-1,1),false);
 assert.ok(r.points.every((p,i)=>!i||p[2]>r.points[i-1][2]));
});
test('route and note edits remain isolated from recorded observations at every time',()=>{
 const initial=boardEvidence(compareGames(data,[],filter),map.zones[0],0,10);
 const input={zone:'A Gate',start:0,alternative:10,lines:[],routes:planned(),notes:'Test'};
 const saved=strategySnapshot(input,map);
 input.routes[1].points[0][0]=.8;input.notes='changed';
 assert.notDeepEqual(input.routes,saved.routes);assert.equal(saved.notes,'Test');
 assert.deepEqual(boardEvidence(compareGames(data,[],filter),map.zones[0],0,10),initial);
 assert.deepEqual(initial.shown.windows.map(w=>w.count),[5,4]);
});