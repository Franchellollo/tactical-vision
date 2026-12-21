import test from 'node:test';
import assert from 'node:assert/strict';
import {latePanel,selfPanel,coachSheet} from '../app/review.mjs';
import {example} from '../app/demo.mjs';
import {validate} from '../app/metrics.mjs';
import {suggestZone,compareGames} from '../app/compare.mjs';
import {lateEvidence,teamHabits,demoOpposition} from '../app/insights.mjs';
const demo=validate(example());
const f={map:'Foundry',team:'Northstar',player:'Vesper',ability:'Tripwire',side:'defense',from:0,to:20,zone:'A Gate'};
function row(id,x=219,player='Vesper',t=[8],round=1){
 return {...f,matchId:id,player,round,valid:true,casts:t.map(t=>({x,y:265,t}))};
}
const sample=rounds=>validate({version:1,maps:demo.maps.slice(0,1),rounds});
test('other players cannot change the reference, zone or held-out group on import',()=>{
 const a=row('S01',420,'Rune'),b=row('S02',625),c=row('S01');
 for(const rows of [[a,b,c],[b,a,c],[b,c,a]]){
   const d=sample(rows);
   const zone=suggestZone(d,f,true);
   const work=compareGames(d,[],{...f,zone});
   assert.deepEqual([zone,work.baselineGame.id,work.baselineGame.sample.count,work.count,work.total],['B Hall','S02',1,0,1]);
 }
});
test('private series missing a player remain visible in coverage',()=>{
 const d=compareGames(sample([row('A')]),[sample([row('B',420,'Rune')])],f,true);
 assert.equal(d.entries[1].reason,'missing');
});
test('quiet denominator uses only held-out rounds and deduplicates opening hits',()=>{
 const x=lateEvidence(compareGames(demo,[],f),f);
 assert.deepEqual([x.total,x.early.length,x.quiet,x.late,x.rate,x.supported],[24,5,19,12,63,true]);
 assert.equal(x.examples.filter(r=>r.matchId==='S02'&&r.round===12).length,1);
 assert.ok(x.others.some(r=>r.matchId==='S02'&&r.round===11));
 assert.equal(x.unused.length,2);
});
test('5 inclusive, 20 excluded, early repeat, outside origin, exclusion and other windows',()=>{
 const d=sample([row('A'),row('B',219,'Vesper',[0,6]),row('C',219,'Vesper',[5,8,19.99]),row('D',219,'Vesper',[20]),row('E',625,'Vesper',[1]),{...row('F'),valid:false}]);
 const s=compareGames(d,[],f),x=lateEvidence(s,f);
 assert.deepEqual([x.total,x.quiet,x.late,x.others.length,x.unused.length,x.excluded,x.rate,x.supported],[4,3,1,1,1,1,33,false]);
 assert.equal(lateEvidence(s,{...f,from:20,to:40}).rate,null);
 assert.equal(lateEvidence(compareGames(sample([row('A'),row('B',219,'Vesper',[0])]),[],f),f).rate,null);
});
test('self-scout fixes each player / ability zone in the discovery game only',()=>{
 const h=teamHabits(demo,f).find(x=>x.player===f.player&&x.ability===f.ability);
 assert.deepEqual([h.zone,h.base,h.baseTotal,h.count,h.total,h.games,h.recurrent],['A Gate',10,12,17,24,2,true]);
 const d=sample([row('A'),row('B',625),row('C',625)]);
 assert.deepEqual(teamHabits(d,f).map(x=>[x.zone,x.count,x.recurrent]),[['A Gate',0,false]]);
 assert.deepEqual(teamHabits(sample([row('A')]),f),[]);
});
test('replay-only fictional team aligns with opposite halves without affecting counts',()=>{
 const side=demoOpposition(demo);
 assert.equal(side.length,demo.rounds.length);
 assert.ok(side.filter(r=>r.matchId==='S02'&&r.round===12).every(r=>r.side==='attack'&&r.team==='Vertex'));
 assert.equal(compareGames(demo,[],f).count,17);
});

function roundsFor(id,late,n){
 return Array.from({length:n},(_,i)=>row(id,219,'Vesper',i<late?[8]:[],i+1));
}
function comparison(...pairs){
 const data=sample([row('A'),...pairs.flatMap(([late,n],i)=>roundsFor('C'+i,late,n))]);
 return lateEvidence(compareGames(data,[],f),f);
}
test('demo shows both series separately, with discovery removed',()=>{
 const x=lateEvidence(compareGames(demo,[],f),f);
 assert.deepEqual(x.bySeries,[
  {series:1,ids:['S02'],total:12,early:3,quiet:9,late:5,rate:56},
  {series:2,ids:['S03'],total:12,early:2,quiet:10,late:7,rate:70}
 ]);
 assert.deepEqual([x.seen,x.qualified,x.spread,x.drift,x.strength,x.recommend],[2,2,14,false,'moderate',true]);
});
test('a pooled majority from one series does not trigger a tactical recheck',()=>{
 const x=comparison([6,6],[0,4]);
 assert.deepEqual([x.rate,x.seen,x.concentrated,x.spread,x.drift],[60,1,true,100,true]);
 assert.deepEqual([x.strength,x.supported,x.recommend],['mixed',false,false]);
 const y=comparison([1,6],[0,4]);
 assert.deepEqual([y.concentrated,y.drift,y.strength],[true,false,'mixed']);
});
test('range uses exact fractions, independent of series order and rounded percentages',()=>{
 for(const x of [comparison([7,10],[4,10]),comparison([4,10],[7,10])]){
  assert.deepEqual([x.spread,x.drift,x.strength,x.recommend],[30,true,'mixed',false]);
 }
 const y=comparison([7,10],[41,102]);
 assert.deepEqual([y.spread,y.drift,y.strength,y.recommend],[30,false,'moderate',false]);
});
test('evidence requires a valid reference, ten quiet openings and two comparable series',()=>{
 for(const x of [comparison([8,12]),comparison([3,5],[2,4]),comparison([8,8],[2,2])]){
  assert.deepEqual([x.strength,x.supported,x.recommend],['limited',false,false]);
 }
 const d=sample([{...row('A'),valid:false},...roundsFor('B',4,5),...roundsFor('C',4,5)]);
 const x=lateEvidence(compareGames(d,[],f),f);
 assert.deepEqual([x.rate,x.strength,x.recommend],[80,'limited',false]);
 const y=comparison([1,5],[0,5],[1,1]);
 assert.deepEqual([y.seen,y.qualified,y.strength],[2,2,'mixed']);
});
test('strength describes consistency and coverage, not the chance of a late cast',()=>{
 assert.equal(comparison([2,4],[3,6]).recommend,true);
 assert.equal(comparison([2,4],[2,6]).recommend,false);
 const x=comparison([0,5],[0,5],[0,10]);
 assert.deepEqual([x.strength,x.supported,x.recommend,x.rate],['strong',true,false,0]);
 assert.equal(comparison([4,7],[4,7],[3,5]).strength,'moderate');
 assert.equal(comparison([4,7],[4,7],[3,6]).strength,'strong');
});
test('games within a series combine, and missing or early-only series add no quiet observations',()=>{
 const ref=sample([row('A'),row('B')]);
 const other=sample([...roundsFor('C',4,5),...roundsFor('D',4,5)]);
 const early=sample([row('E',219,'Vesper',[1])]);
 const missing=sample([row('F',219,'Rune')]);
 const duplicate=sample([row('A')]);
 const x=lateEvidence(compareGames(ref,[other,early,missing,duplicate],f,true),f);
 assert.deepEqual(x.bySeries.map(g=>[g.ids,g.total,g.quiet,g.rate]),[
  [['C','D'],10,10,80],[['E'],1,0,null],[['F'],0,0,null],[[],0,0,null]
 ]);
 assert.deepEqual([x.total,x.series,x.qualified,x.seen,x.spread,x.strength],[11,1,1,1,null,'limited']);
});

// Record the generated controls and SVG elements without a browser dependency.
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.attrs={}}
 append(...nodes){this.children.push(...nodes)}
 appendChild(node){this.children=this.children.filter(n=>n!==node);this.append(node)}
 replaceChildren(...nodes){this.children=nodes}
 addEventListener(){}
 setAttribute(k,v){this.attrs[k]=String(v)}
 all(){return [this,...this.children.flatMap(n=>n.all())]}
 querySelectorAll(q){return this.all().filter(n=>n.tag===q||'.'+n.className===q)}
 querySelector(q){return this.querySelectorAll(q)[0]}
}
test('both languages warn on concentrated casts, keep the selected round and give three distinct examples',t=>{
 const old=globalThis.document;
 globalThis.document={createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag)};
 t.after(()=>{if(old===undefined)delete globalThis.document;else globalThis.document=old});
 const data=sample([row('A'),...roundsFor('B',6,6),...roundsFor('C',0,4)]);
 const study=compareGames(data,[],f),box=new Element('section');
 for(const lv of [true,false]){
  const opts={data,study,filter:f,lv,demo:false,map:data.maps[0],source:'Test',side:f.side,period:'0–20 s'};
  latePanel(box,opts);
  assert.equal(box.dataset.strength,'mixed');
  assert.equal(box.querySelectorAll('.late-split').length,2);
  assert.match(box.querySelector('.late-text').children[0].textContent,lv?/Saglabā/:/Keep your current plan/);
  const selected={...study.entries[2].sample.rounds[1]};
  coachSheet(box,{...opts,selected});
  assert.equal(box.querySelector('.sheet-call').dataset.strength,'mixed');
  assert.match(box.querySelector('.sheet-split').textContent,/B 6\/6.*C 0\/4/);
  const codes=box.querySelectorAll('.sheet-row').map(n=>n.children[0].textContent);
  assert.equal(codes[0],'C / R02');
  assert.equal(new Set(codes).size,3);
  assert.equal(codes.length,3);
  const habits=teamHabits(data,f);
  habits[0].rounds=study.entries.slice(1).flatMap(e=>e.sample.rounds);
  selfPanel(box,{...opts,habits});
  assert.equal(box.querySelector('.habit-proof').children[0].children[1].textContent,lv?'Pirmā sērija':'First series');
  assert.equal(box.querySelector('.habit-map').all().filter(n=>n.attrs.class==='event-point').length,6);
 }
});
