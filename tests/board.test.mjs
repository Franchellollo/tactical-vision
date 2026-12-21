import test from 'node:test';
import assert from 'node:assert/strict';
import {validate} from '../app/metrics.mjs';
import {compareGames} from '../app/compare.mjs';
import {boardEvidence} from '../app/board.mjs';
import {example} from '../app/demo.mjs';

const gate={name:'Gate',x:10,y:15,r:5},mid={name:'Mid',x:50,y:35,r:10};
const map={name:'Range',bounds:[0,0,100,100],zones:[gate,mid]};
const scope={map:map.name,team:'West',player:'Sage',ability:'Wire',side:'defense'};
const select={...scope,zone:mid.name,from:20,to:40};
const cast=(t,x=10,y=15)=>({t,x,y});
const row=(matchId,round,casts=[],rest={})=>({...scope,matchId,round,casts,valid:true,...rest});
const source=(...rounds)=>validate({version:1,maps:[map],rounds});

test('plan uses a local zone and opening windows independent of the Scout filter',()=>{
 const data=source(row('A',1,[cast(2)]),
  row('B',1,[cast(-.1),cast(0),cast(4.99),cast(5),cast(9.99),cast(10)]),
  row('B',2,[cast(5,15),cast(15),cast(20)]),
  row('B',3,[cast(1,15.001),cast(5,50,35),cast(20)]),row('B',4),
  row('B',5,[cast(3)],{valid:false}),row('B',6,[cast(1)],{side:'attack'}));
 const study=compareGames(data,[],select);
 const {reference,comparison,shown}=boardEvidence(study,gate,0,5);
 assert.equal(shown,comparison);
 assert.deepEqual(reference.windows.map(w=>w.count),[1,0]);
 assert.deepEqual(comparison.windows.map(w=>w.count),[1,2]);
 assert.deepEqual(comparison.windows.map(w=>w.origins.length),[2,3]);
 assert.equal(comparison.total,4);
 assert.equal(comparison.excluded,1);
 assert.equal(comparison.both,1);
 assert.equal(comparison.windows[0].example.zone,'Gate');
 assert.deepEqual(comparison.windows[0].example.hits.map(c=>c.t),[0,4.99]);
 assert.deepEqual(boardEvidence(study,gate,15,10).shown.windows.map(w=>w.count),[1,1]);
 assert.equal(study.entries[1].sample.rounds[0].hits.length,0);
 assert.equal(boardEvidence(study,mid,0,5).shown.windows[1].count,1);
});

test('private comparison excludes invalid and incompatible rows and keeps the reference separate',()=>{
 const ref=source(row('A',1,[cast(1)]),row('B',1,[cast(2)]));
 const held=source(row('C',1,[cast(6)]),row('D',1,[]));
 const incompatible=source(row('E',1,[cast(2)]));
 incompatible.maps[0].bounds[2]=101;
 const study=compareGames(ref,[held,incompatible],select,true);
 const evidence=boardEvidence(study,gate,0,5);
 assert.equal(evidence.reference.total,2);
 assert.equal(evidence.shown.total,2);
 assert.equal(evidence.shown.sets.size,1);
 assert.equal(evidence.limited,true);
 assert.deepEqual(evidence.shown.windows.map(w=>w.count),[0,1]);
 assert.equal(evidence.shown.windows[1].example.matchId,'C');
});

test('single-game fallback, empty data and unsupported timing stay explicit',()=>{
 const ref=source(row('A',1,[cast(5)]));
 const study=compareGames(ref,[],select);
 const evidence=boardEvidence(study,gate,0,5);
 assert.equal(evidence.reference,evidence.shown);
 assert.equal(evidence.comparison.total,0);
 assert.equal(evidence.limited,true);
 assert.equal(boardEvidence({entries:[]},gate,0,5).shown.total,0);
 for(const [a,b] of [[5,5],[0,20],[-5,10],[2,5]]){
  assert.throws(()=>boardEvidence(study,gate,a,b),RangeError);
 }
});

test('fictional opening counts eligible comparison rounds with either selected timing',()=>{
 const data=validate(example());
 const filter={...data.rounds[0],zone:'A Gate',from:0,to:20};
 const group=boardEvidence(compareGames(data,[],filter),data.maps[0].zones[0],0,10);
 assert.equal(group.shown.total,24);
 assert.equal(group.reference.total,12);
 assert.equal(group.limited,false);
 const [first,second]=group.shown.windows;
 assert.ok(first.count>0&&second.count>0);
 assert.equal(first.example.from,0);
 assert.equal(second.example.to,15);
});

// DOM harness for board actions. The release smoke check covers real layout.
import {mountBoard} from '../app/board.mjs';
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.classList={toggle(){}}}
 setAttribute(k,v){this.attrs[k]=String(v)}
 getAttribute(k){return this.attrs[k]}
 get viewBox(){return {baseVal:{height:Number(this.attrs.viewBox.split(' ')[3])}}}
 set innerHTML(_){this.children=[]}
 addEventListener(){}
 append(...nodes){this.children.push(...nodes)}
 appendChild(n){this.append(n)}
 replaceChildren(...nodes){this.children=nodes}
 all(){return [this,...this.children.flatMap(n=>n.all())]}
 querySelectorAll(){return []}
 querySelector(key){if(key==='clipPath rect')return this.all().find(n=>n.tag==='clipPath').children[0]}
 click(){if(!this.disabled)this.onclick()}
}

test('board swaps timing, opens evidence and keeps keyboard drawings and notes in session state',()=>{
 const oldDoc=globalThis.document,oldObserver=globalThis.MutationObserver;
 globalThis.document={addEventListener(){},removeEventListener(){},createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag)};
 globalThis.MutationObserver=class{disconnect(){}observe(){}};
 try{
  const data=validate(example()),filter={...data.rounds[0],zone:'A Gate',from:0,to:20};
  const study=compareGames(data,[],filter);
  const el=new Element('main'),state={};
  let picked;
  const props={data,filter,lv:false,demo:true,privateView:false,study,state,onPick:r=>picked=r};
  const dispose=mountBoard(el,props);
  const first=tag=>el.all().find(n=>n.tag===tag);
  const btn=label=>el.all().find(n=>n.tag==='button'&&n.textContent===label);
  const plan=el.all().filter(n=>n.tag==='select')[1];
  plan.value='10';plan.onchange();
  assert.deepEqual([state.start,state.alternative],[10,0]);
  el.all().find(n=>n.className==='tb-review').click();
  assert.equal(picked.from,10);
  assert.ok(picked.hits.every(c=>c.t>=10&&c.t<15));
  const map=first('svg');
  const press=key=>map.onkeydown({key,target:map,preventDefault(){}});
  btn('Arrow').click();
  press('Enter');press('ArrowUp');press('Enter');
  assert.equal(state.lines.length,1);
  assert.equal(state.lines[0].kind,'arrow');
  assert.ok(state.lines[0].b[1]<state.lines[0].a[1]);
  btn('Line').click();
  press('Enter');press('ArrowLeft');press('Escape');
  assert.equal(state.lines.length,1);
  press(' ');press('ArrowDown');press(' ');
  assert.equal(state.lines[1].kind,'line');
  btn('Undo').click();
  assert.equal(state.lines.length,1);
  const note=first('textarea');note.value='<script>test</script>';note.oninput();
  dispose();
  const close=mountBoard(el,{...props,lv:true,privateView:true,demo:false});
  assert.equal(first('textarea').value,'<script>test</script>');
  assert.ok(!first('svg').all().some(n=>String(n.attrs.d).includes('NaN')));
  btn('Dzēst zīmējumu').click();
  assert.equal(state.lines.length,0);
  assert.ok(state.notes);
  close();
 }finally{
  if(oldDoc===undefined)delete globalThis.document;
  else globalThis.document=oldDoc;
  if(oldObserver===undefined)delete globalThis.MutationObserver;
  else globalThis.MutationObserver=oldObserver;
 }
});

test('team list uses only contributing games, valid observations and the current zone and windows',()=>{
 const oldDoc=globalThis.document,oldObserver=globalThis.MutationObserver;
 globalThis.document={addEventListener(){},removeEventListener(){},createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag)};
 globalThis.MutationObserver=class{disconnect(){}observe(){}};
 try{
  const data=source(row('A',1,[cast(2)]),row('A',1,[cast(1)],{player:'Reference only'}));
  const held=source(row('B',1,[]),row('B',2,[cast(11)]),row('C',1,[],{valid:false}));
  const team=source(
   row('B',1,[cast(0),cast(2),cast(5),cast(10)],{ability:'Pulse'}),
   row('B',2,[],{ability:'Pulse'}),
   row('B',3,[cast(3)],{ability:'Pulse',valid:false}),
   row('B',1,[cast(14.9)],{player:'Ada'}),
   row('B',2,[cast(3)],{player:'Ada',side:'attack'}),
   row('B',3,[cast(2)],{player:'Other team',team:'East'}),
   row('B',4,[cast(15)],{player:'Late'}),
   row('B',5,[cast(3,50,35)],{player:'Elsewhere'}),
   row('C',1,[cast(2)],{player:'Excluded game'}),
   row('D',1,[cast(2)],{player:'Unknown game'}));
  const allData={maps:[map],rounds:[...data.rounds,...held.rounds,...team.rounds]};
  const el=new Element('main'),filter={...select,zone:'Gate'};
  const study=compareGames(data,[held],filter,true);
  function openTeam(){
   const details=el.all().find(n=>n.tag==='details');
   details.open=true;details.ontoggle();
  }
  const lines=()=>el.all().filter(n=>n.tag==='tbody').flatMap(n=>n.children.map(tr=>tr.children.map(c=>c.textContent)));
  const stop=mountBoard(el,{data,allData,filter,study,state:{},privateView:true,demo:false});
  openTeam();
  assert.deepEqual(lines(),[['Sage · Pulse','1 / 2','1 / 2'],['Ada · Wire','0 / 1','1 / 1']]);
  const [zone,plan]=el.all().filter(n=>n.tag==='select');
  plan.value='15';plan.onchange();
  assert.deepEqual(lines(),[['Sage · Pulse','0 / 2','1 / 2'],['Ada · Wire','0 / 1','1 / 1'],['Late · Wire','1 / 1','0 / 1']]);
  plan.value='0';plan.onchange();
  zone.value='Mid';zone.onchange();
  assert.deepEqual(lines(),[['Elsewhere · Wire','1 / 1','0 / 1']]);
  stop();
  const close=mountBoard(el,{data,filter,study:compareGames(data,[],filter),state:{},demo:false});
  openTeam();
  assert.deepEqual(lines(),[['Reference only · Wire','1 / 1','0 / 1']]);
  close();
 }finally{
  if(oldDoc===undefined)delete globalThis.document;
  else globalThis.document=oldDoc;
  if(oldObserver===undefined)delete globalThis.MutationObserver;
  else globalThis.MutationObserver=oldObserver;
 }
});
