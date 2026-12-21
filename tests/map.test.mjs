import test from 'node:test';
import assert from 'node:assert/strict';
import { draw } from '../app/map.mjs';

// Minimal SVG recording surface for the renderer. Browser smoke tests separately
// exercise actual fonts, controls, layouts and keyboard input.
class Node {
 constructor(tag){this.tag=tag;this.attrs={};this.children=[]}
 setAttribute(k,v){this.attrs[k]=String(v)}
 appendChild(n){this.children=this.children.filter(x=>x!==n);this.children.push(n)}
 addEventListener(){}
 all(){return [this,...this.children.flatMap(n=>n.all())]}
}
function render(width,options={}){
 const svg=new Node('svg');
 svg.clientWidth=width;
 const old=globalThis.document;
 globalThis.document={createElementNS:(_,tag)=>new Node(tag)};
 try {
  draw(svg,{
   map:{bounds:[-500,-400,500,400],zones:[{name:'T',x:0,y:0,r:40}]},
   active:'T',demo:false,chosen:0,density:true,lv:false,
   rows:[{matchId:'Sim',round:1,hits:[{x:0,y:0,t:0},{x:20,y:10,t:2}]}],
   ...options
  });
 }finally{
  if(old===undefined)delete globalThis.document;
  else globalThis.document=old;
 }
 return svg;
}
function byClass(svg,name){return svg.all().filter(n=>n.attrs.class===name)}
function near(a,b){assert(Math.abs(a-b)<1e-8, a+' vs '+b)}

test('XY scale bar agrees with two independent origin offsets at both sizes and zoom levels',()=>{
 for(const width of [860,320])for(const zoom of [true,false]){
  const svg=render(width,{zoom});
  assert.equal(svg.attrs.viewBox,width===320?'0 0 840 744':'0 0 840 440');
  const [a,b]=byClass(svg,'event-point').map(n=>n.attrs);
  const bar=byClass(svg,'map-scale')[0].children.find(n=>n.tag==='line').attrs;
  const scale=+bar.x2/+bar['data-units'];
  assert(scale>0&&Number.isFinite(scale));
  near((b.cx-a.cx)/20,scale);
  near((a.cy-b.cy)/10,scale);
  assert.equal(byClass(svg,'axis').length,10);
  assert.equal(byClass(svg,'reference-points').length,0);
  assert.equal(svg.innerHTML.includes('DEF'),false);
 }
});
test('reference symbols align with selected origins, respect crop and never create selectable casts',()=>{
 for(const zoom of [false,true]){
  const svg=render(360,{zoom,referencePoints:[{x:20,y:10},{x:400,y:-350},{x:NaN,y:0},{x:'<script>',y:0}]});
  const [layer]=byClass(svg,'reference-points');
  assert.equal(layer.attrs['pointer-events'],'none');
  const path=layer.children.find(n=>n.attrs.stroke==='#c6acff').attrs.d;
  assert.equal(path.split('M').length-1,zoom?1:2);
  assert.doesNotMatch(path,/NaN|script|Infinity/);
  const [,x,y,r]=path.match(/^M([-\d.]+) ([-\d.]+)l(\d+)/);
  const dots=byClass(svg,'event-point');
  assert.equal(dots.length,2);
  near(+x,+dots[1].attrs.cx);
  near(Number(y)+Number(r),+dots[1].attrs.cy);
 }
});
test('no visible references in the crop gives no comparison layer or false cast',()=>{
 const svg=render(700,{rows:[{round:2,hits:[]}],zoom:true,referencePoints:[{x:400,y:310}]});
 assert.equal(byClass(svg,'reference-points').length,0);
 assert.equal(byClass(svg,'event-point').length,0);
});
test('fictional mode retains its original plan and matching scale',()=>{
 const svg=render(360,{demo:true,rows:[],map:{name:'Foundry',bounds:[0,0,840,440],zones:[{name:'A',x:200,y:200,r:25}]},referencePoints:[{x:200,y:200}]});
 assert(svg.innerHTML.includes('DEF'));
 const bar=byClass(svg,'map-scale')[0].children.find(n=>n.tag==='line').attrs;
 near(+bar.x2,+bar['data-units']);
 assert.equal(byClass(svg,'reference-points').length,1);
 assert.equal(byClass(svg,'event-point').length,0);
});
