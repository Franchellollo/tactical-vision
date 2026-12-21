import test from 'node:test';
import assert from 'node:assert/strict';
import {strategySnapshot,strategyCatalog,mountPlaybook} from '../app/playbook.mjs';

const map={name:'Foundry',zones:[{name:'A Gate'},{name:'Mid'}]};
const filter={team:'Northstar',side:'defense',player:'Vesper',ability:'Tripwire'};
function plan(){
 return {zone:'A Gate',start:0,alternative:10,notes:'Hold mid',
  lines:[{a:[0,1],b:[.38,.26],kind:'arrow'}],
  routes:[{id:1,points:[[.1,.7,0],[.1,.7,1.5],[1,0,20]]}]};
}
class Store{
 entries=new Map();
 get length(){return this.entries.size}
 key(i){return [...this.entries.keys()][i]}
 getItem(k){return this.entries.get(k)??null}
 setItem(k,v){this.entries.set(k,v)}
 removeItem(k){this.entries.delete(k)}
}

test('snapshot copies only coach-authored data and preserves timing and holds',()=>{
 const state=plan();
 state.participant='not part of sketch';
 state.lines[0].action='not part of sketch';
 state.routes[0].extra=state;
 const result=strategySnapshot(state,map);
 assert.deepEqual(result,plan());
 result.routes[0].points[0][0]=.5;
 state.lines[0].b[0]=1;
 assert.equal(state.routes[0].points[0][0],.1);
 assert.equal(result.lines[0].b[0],.38);
});

test('reject invalid zones, intervals, coordinates and malformed routes',()=>{
 for(const mutate of [
  s=>s.zone='Other',s=>s.start=10,s=>s.alternative=20,s=>s.start='0',
  s=>s.lines[0].kind='script',s=>s.lines[0].a=[.5,NaN],s=>s.lines[0].b=[1,1,1],
  s=>s.notes='a'.repeat(6001),s=>s.notes={},s=>s.lines=Array(241).fill(s.lines[0]),
  s=>s.routes[0].points[2][2]=20.1,s=>s.routes[0].points[1][2]=0,s=>s.routes[0].points[1][2]=-.1,
  s=>s.routes[0].points[0][0]=-.01,s=>s.routes[0].points[1][1]=1.01,s=>s.routes[0].points[1][2]=NaN,
  s=>s.routes.push(s.routes[0]),s=>s.routes[0].id=0,s=>s.routes[0].id=6,s=>s.routes[0].id=.1,
  s=>s.routes[0].points=[],s=>s.routes[0].points=Array.from({length:25},(_,i)=>[1,1,i/2])
 ]){
  const state=plan();mutate(state);assert.throws(()=>strategySnapshot(state,map),String(mutate));
 }
 const full=plan();
 full.routes=Array.from({length:5},(_,i)=>({id:i+1,points:Array.from({length:24},(_,j)=>[0,.4,j/2])}));
 assert.deepEqual(strategySnapshot(full,map),full);
});

test('read valid plans while preserving damaged and unrelated records',()=>{
 const store=new Store();
 const catalog=strategyCatalog(store,'test:',map);
 store.setItem('test:broken','{');
 store.setItem('test:tampered',JSON.stringify({name:'X',saved:1,plan:{...plan(),zone:'Other'}}));
 store.setItem('other','unrelated value');
 assert.throws(()=>catalog.save('  ',plan()),/name/);
 assert.throws(()=>catalog.save('a'.repeat(65),plan()),/name/);
 const saved=catalog.save('  Alpha  ',plan());
 const {rows,damaged}=catalog.read();
 assert.equal(damaged,2);
 assert.equal(rows.length,1);
 assert.equal(rows[0].name,'Alpha');
 catalog.remove(saved);
 assert.equal(store.length,3);
 assert.equal(store.getItem('test:broken'),'{');
 assert.equal(store.getItem('other'),'unrelated value');
});

test('tabs adding distinct plans never replace each other, stale edits and deletions fail',()=>{
 const store=new Store();
 const a=strategyCatalog(store,'A:',map),b=strategyCatalog(store,'A:',map);
 const other=strategyCatalog(store,'B:',map);
 const original=a.save('Alpha',plan());
 const second=b.save('Beta',plan());
 assert.equal(a.read().rows.length,2);
 assert.equal(other.read().rows.length,0);
 assert.throws(()=>other.remove(original),/conflict/);
 const edited=b.save('Alpha 2',{...plan(),notes:'Updated'},original);
 assert.throws(()=>a.save('Conflict',plan(),original),/conflict/);
 assert.throws(()=>a.remove(original),/conflict/);
 assert.throws(()=>a.open(original),/conflict/);
 const opened=a.open(edited);
 assert.equal(opened.notes,'Updated');opened.notes='Edit';
 assert.equal(b.open(edited).notes,'Updated');
 b.remove(second);
 assert.throws(()=>a.save('Restore',plan(),second),/conflict/);
 assert.equal(a.read().rows.length,1);
});

class Element{
 children=[];attrs={};classList={toggle(){}};
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(k,v){this.attrs[k]=String(v)}
 all(){return [this,...this.children.flatMap(n=>n.all())]}
 get(cls){return this.all().find(n=>n.className.split(' ').includes('pb-'+cls))}
 click(){this.onclick()}
 focus(){}
 typeName(value){this.value=value;this.oninput()}
}
function setup(ctx,storage=new Store()){
 const listeners=new Set();
 const window={get localStorage(){return typeof storage==='function'?storage():storage},
  addEventListener(type,fn){assert.equal(type,'storage');listeners.add(fn)},
  removeEventListener(type,fn){assert.equal(type,'storage');listeners.delete(fn)}};
 const oldDoc=globalThis.document,oldWin=globalThis.window;
 globalThis.document={createElement:()=>new Element()};globalThis.window=window;
 ctx.after(()=>{
  if(oldDoc===undefined)delete globalThis.document;else globalThis.document=oldDoc;
  if(oldWin===undefined)delete globalThis.window;else globalThis.window=oldWin;
 });
 function mount(state,props={}){
  const host=new Element();host.className='';
  const player=mountPlaybook(host,{map,state,filter,t:(lv,en)=>en,demo:true,privateView:false,
   onLoad:result=>Object.assign(state,result),...props});
  const get=cls=>host.get(cls),click=cls=>get(cls).click();
  return {...player,get,click};
 }
 return {listeners,mount};
}

test('a saved demo plan survives reload, warns before replacing edits and supports explicit update and delete',ctx=>{
 const {mount,listeners}=setup(ctx);
 const source=plan(),a=mount(source);
 a.click('save');
 assert.match(a.get('feedback').textContent,/Enter/);
 a.get('name').typeName('<b>Gate</b>');
 a.click('save');
 assert.match(a.get('status').textContent,/Saved/);
 a.dispose();
 assert.equal(listeners.size,0);
 const state={...plan(),notes:''},b=mount(state);
 b.click('toggle');
 assert.equal(b.get('meta').children[0].textContent,'<b>Gate</b>');
 state.zone='Mid';b.refresh();b.click('open');
 assert.equal(state.zone,'Mid');
 b.get('confirm').onkeydown({key:'Escape'});
 assert.equal(b.get('confirm').hidden,true);
 b.click('open');b.click('confirm-yes');
 assert.deepEqual(state,source);
 state.notes='Alternate';b.refresh();b.click('toggle');
 b.get('name').typeName('Revised');b.click('update');b.click('confirm-yes');
 b.dispose();
 const loaded=plan(),c=mount(loaded);
 c.click('toggle');c.click('open');
 assert.equal(loaded.notes,'Alternate');
 assert.equal(c.get('name').value,'Revised');
 c.click('toggle');c.click('delete');
 assert.ok(c.get('open'));
 c.click('confirm-yes');
 assert.ok(c.get('empty'));
 assert.equal(loaded.notes,'Alternate');
 c.dispose();assert.equal(listeners.size,0);
});

test('storage access denied falls back to tab memory without promising persistence',ctx=>{
 const {mount,listeners}=setup(ctx,()=>{throw Error('disabled')});
 const state=plan(),a=mount(state);
 a.get('name').typeName('Tab');a.click('save');
 assert.match(a.get('feedback').textContent,/tab only/);
 assert.equal(listeners.size,0);a.dispose();
 const b=mount(state);
 assert.match(b.get('toggle').textContent,/1/);b.dispose();
 const c=mount(plan());
 assert.match(c.get('toggle').textContent,/0/);c.dispose();
});

test('private and imported libraries never touch browser storage, never cross contexts or survive dataset replacement',ctx=>{
 let accesses=0;
 const {mount,listeners}=setup(ctx,()=>{accesses++;return new Store()});
 for(const props of [{privateView:true,demo:true},{privateView:false,demo:false}]){
  const state=plan(),a=mount(state,props);
  a.get('name').typeName('Local sketch');a.click('save');
  assert.match(a.get('feedback').textContent,/This tab only/);a.dispose();
  for(const key of ['side','team','player','ability']){
   const other=mount(state,{...props,filter:{...filter,[key]:'new'}});
   assert.match(other.get('toggle').textContent,/0/);other.dispose();
  }
  const b=mount(state,props);assert.match(b.get('toggle').textContent,/1/);b.dispose();
  const c=mount(plan(),props);assert.match(c.get('toggle').textContent,/0/);c.dispose();
 }
 assert.equal(accesses,0);assert.equal(listeners.size,0);
});

test('failed write retains draft and last saved revision, cross-tab change keeps the working copy',ctx=>{
 const store=new Store(),{mount,listeners}=setup(ctx,store);
 const state=plan(),a=mount(state);
 a.get('name').typeName('Original');a.click('save');
 const [key,raw]=[...store.entries][0];
 store.setItem=()=>{throw Error('quota')};
 state.notes='Uncommitted';
 a.refresh();a.click('toggle');a.click('update');a.click('confirm-yes');
 assert.match(a.get('feedback').textContent,/failed/);
 assert.equal(store.getItem(key),raw);
 store.removeItem(key);for(const listener of listeners)listener({key});
 assert.match(a.get('status').textContent,/Changed/);
 assert.equal(state.notes,'Uncommitted');
 assert.equal(a.get('update'),undefined);
 a.dispose();
});
