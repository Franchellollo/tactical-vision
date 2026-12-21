// A strategy is a coach's sketch, deliberately separate from match data.
// Scope in-memory libraries to the board object. Data reset replaces that object.
const sessions=new WeakMap();
const maxLines=240,maxNotes=6000,nameLimit=64;
function ensure(valid,code='invalid'){if(!valid)throw Error(code)}
function coord(n){return Number.isFinite(n)&&n>=0&&n<=1}
function pair(p){
 ensure(Array.isArray(p)&&p.length===2&&p.every(coord));
 return [p[0],p[1]];
}

// Reconstruct the complete allowlist on both save and load. Never serialize
// state wholesale or assign an object received from the browser to the board.
export function strategySnapshot(state,map){
 const {zone,start,alternative,lines,notes,routes=[]}=state;
 ensure(map.zones.some(z=>z.name===zone));
 ensure([start,alternative].every(n=>[0,5,10,15].includes(n))&&start!==alternative);
 ensure(Array.isArray(lines)&&typeof notes==='string');
 ensure(lines.length<=maxLines&&notes.length<=maxNotes,'size');
 ensure(Array.isArray(routes)&&routes.length<=5);
 const seen=new Set();
 return {zone,start,alternative,notes,lines:lines.map(({kind,a,b})=>{
  ensure(kind==='arrow'||kind==='line');
  return {kind,a:pair(a),b:pair(b)};
 }),routes:routes.map(({id,points})=>{
  ensure(Number.isInteger(id)&&id>=1&&id<=5&&!seen.has(id));
  seen.add(id);
  ensure(Array.isArray(points)&&points.length>=1&&points.length<=24);
  let prev=-1;
  return {id,points:points.map(p=>{
   ensure(Array.isArray(p)&&p.length===3);
   const [x,y,t]=p;
   ensure(coord(x)&&coord(y)&&Number.isFinite(t)&&t>=0&&t<=20&&t>prev);
   prev=t;return [x,y,t];
  })};
 })};
}

function memoryStore(){
 const data=new Map();
 return {get length(){return data.size},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,
  setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
function title(value){
 ensure(typeof value==='string'&&value.trim()&&value.length<=nameLimit&&!/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(value),'name');
 return value.trim();
}

// Each plan has its own key, so independent new saves never rewrite a shared
// index. Edits and deletions compare the original record before committing.
export function strategyCatalog(store,prefix,map){
 function read(){
  const rows=[];let damaged=0;
  for(let i=0;i<store.length;i++){
   const key=store.key(i);
   if(!key?.startsWith(prefix))continue;
   const raw=store.getItem(key);
   if(raw===null)continue;
   try{
    ensure(raw.length<=120000);
    const {name,saved,plan}=JSON.parse(raw);
    ensure(Number.isSafeInteger(saved)&&saved>0&&saved<8640000000000000);
    rows.push({key,raw,name:title(name),saved,plan:strategySnapshot(plan,map)});
   }catch{damaged++}
  }
  return {rows:rows.sort((a,b)=>b.saved-a.saved),damaged};
 }
 function verify(row){
  ensure(row.key.startsWith(prefix)&&store.getItem(row.key)===row.raw,'conflict');
 }
 function save(value,state,existing){
  const name=title(value),plan=strategySnapshot(state,map),saved=Date.now();
  const key=existing?.key??prefix+crypto.getRandomValues(new Uint32Array(4)).join('-');
  const raw=JSON.stringify({name,saved,plan});
  ensure(raw.length<=120000,'size');
  if(existing)verify(existing);
  else ensure(store.getItem(key)===null,'conflict');
  store.setItem(key,raw);
  const row={key,raw,name,saved,plan};
  verify(row);
  return row;
 }
 return {read,save,open(row){verify(row);return strategySnapshot(row.plan,map)},
  remove(row){verify(row);store.removeItem(row.key)}};
}

function element(tag,cls='',text){
 const el=document.createElement(tag);el.className=cls;
 if(text!==undefined)el.textContent=text;
 return el;
}
function action(cls,label,fn){
 const b=element('button',cls,label);b.type='button';b.onclick=fn;return b;
}

export function mountPlaybook(container,{state,map,filter,t,privateView,demo,onLoad}){
 const persistent=demo===true&&!privateView;
 const scope=JSON.stringify([map.name,filter.team,filter.side,filter.player,filter.ability]);
 const prefix='tactical-vision:playbook:1:'+scope+':';
 const id=(persistent?'demo':privateView?'private':'import')+scope;
 if(!sessions.has(state))sessions.set(state,new Map());
 const session=sessions.get(state);
 function signature(){
  try{return JSON.stringify(strategySnapshot(state,map))}catch{return null}
 }
 if(!session.has(id))session.set(id,{name:'',selected:null,baseline:signature(),baseName:'',open:false});
 const draft=session.get(id);
 let store;
 if(persistent&&!draft.volatile){
  try{store=window.localStorage;void store.length}catch{store=null}
 }
 const local=!!store;
 if(!store)store=draft.volatile??=memoryStore();
 const catalog=strategyCatalog(store,prefix,map);
 const root=element('section','pb card'),bar=element('div','pb-bar');
 root.setAttribute('aria-label',t('Stratēģiju bibliotēka','Strategy library'));
 const name=element('input','pb-name');
 name.value=draft.name;name.maxLength=nameLimit;name.autocomplete='off';name.spellcheck=false;
 name.placeholder=t('Plāna nosaukums','Plan name');
 name.setAttribute('aria-label',name.placeholder);
 const status=element('span','pb-status'),feedback=element('div','pb-feedback');
 feedback.setAttribute('role','status');
 const panel=element('div','pb-panel'),list=element('div','pb-list'),prompt=element('div','pb-confirm');
 panel.id='pb-library';prompt.hidden=true;
 const heading=element('div','pb-info');
 const storageText=local?t('Šajā pārlūkā','This browser'):persistent?
  t('Krātuve bloķēta · tikai cilnē','Storage unavailable · tab only'):t('Tikai šajā cilnē','This tab only');
 const detail=local?t('Plāni saglabājas šajā pārlūkā, līdz izdzēsīsi tos vai pārlūka datus.',
   'Plans stay in this browser until you delete them or clear site data.'):
  t('Plāni ir tikai atmiņā. Pārlādējot lapu vai atiestatot datus, tie pazudīs.',
   'Plans stay in memory only. Reloading or replacing the data clears them.');
 const hint=element('p','',detail);status.title=detail;
 const toggle=action('pb-toggle outline','',()=>{
  draft.open=!draft.open;cancel();render();
 });
 toggle.setAttribute('aria-controls',panel.id);
 const add=action('pb-save accent',t('Saglabāt jaunu','Save new'),()=>save());
 bar.append(name,add,toggle,status);
 heading.append(element('strong','',[map.name,filter.team,filter.side==='defense'?t('Aizsardzība','Defense'):t('Uzbrukums','Attack'),filter.player,filter.ability].join(' · ')),hint);
 panel.append(heading,list);
 root.append(bar,feedback,prompt,panel);
 container.replaceChildren(root);

 let disposed=false,dirty=false,stale=false,pending;
 function message(text='',problem=false){
  feedback.textContent=text;feedback.hidden=!text;
  feedback.classList.toggle('pb-warning',problem);
 }
 function refresh(){
  const sig=signature();
  if(!prompt.hidden&&pending!==sig)cancel();
  dirty=sig===null||sig!==draft.baseline||name.value!==draft.baseName;
  const label=stale?t('Mainīts citā cilnē','Changed elsewhere'):dirty?t('Nesaglabāts','Unsaved'):draft.selected?t('Saglabāts','Saved'):'';
  const text=[label,storageText].filter(Boolean).join(' · ');
  if(status.textContent!==text){
   status.textContent=text;status.classList.toggle('pb-warning',dirty||stale||!local);
   if(dirty)message();
  }
 }
 function cancel(){pending=undefined;prompt.hidden=true;prompt.onkeydown=null;prompt.replaceChildren()}
 function confirmAction(question,accept,back,fn){
  const reject=action('outline',t('Atcelt','Cancel'),()=>{cancel();back.focus()});
  const yes=action('pb-confirm-yes outline',accept,()=>{cancel();fn()});
  prompt.replaceChildren(element('strong','',question),yes,reject);
  pending=signature();prompt.hidden=false;
  prompt.onkeydown=e=>{if(e.key==='Escape')reject.click()};
  reject.focus();
 }
 function report(e){
  const messages={
   name:t('Ievadi plāna nosaukumu.','Enter a plan name.'),
   size:t('Vienā plānā var glabāt līdz 240 līnijām un 6000 piezīmju rakstzīmēm.','Limit each plan to 240 lines and 6,000 note characters.'),
   conflict:t('Plāns ir mainīts citā cilnē. Saglabā savu versiju kā jaunu plānu.','Another tab changed this plan. Save your version as a new plan.'),
   invalid:t('Pārbaudi maršruta punktus un intervālus.','Check route points and time windows.')
  };
  message(Object.hasOwn(messages,e?.message)?messages[e.message]:t('Neizdevās piekļūt krātuvei. Pārbaudi pārlūka atļaujas un brīvo vietu.',
   'Storage action failed. Check browser permissions and space.'),true);
 }
 function remember(row){
  draft.name=draft.baseName=name.value=row.name;
  draft.selected=row;draft.baseline=JSON.stringify(row.plan);
  stale=false;cancel();render();
 }
 // Web Locks serialize simultaneous edits to the same plan across tabs.
 function edit(row,fn){
  const run=()=>{
   if(disposed)return;
   try{fn()}catch(e){render();report(e)}
  };
  if(row&&local&&window.navigator?.locks)return window.navigator.locks.request(row.key,run).catch(report);
  run();
 }
 function save(row){
  edit(row,()=>{
   const value=name.value.trim();
   if(!value){name.focus();report(Error('name'));return}
   const saved=catalog.save(value,state,row);
   remember(saved);name.focus();
   message(t('Saglabāts','Saved')+' · '+saved.name+' · '+storageText);
  });
 }
 function createRow(row){
  const current=draft.selected?.key===row.key;
  const line=element('div','pb-row'+(current?' pb-current':''));
  const info=element('div','pb-meta'),p=row.plan;
  const stamp=new Date(row.saved).toLocaleString(t('lv-LV','en-GB'),{dateStyle:'short',timeStyle:'short'});
  info.append(element('strong','',row.name),element('small','',[
   p.zone,p.start+'–'+(p.start+5)+' s / '+p.alternative+'–'+(p.alternative+5)+' s',
   t('Maršruti ','Routes ')+p.routes.length,stamp].join(' · ')));
  function load(){
   try{
    const snapshot=catalog.open(row);
    draft.open=false;remember(row);onLoad(snapshot);
    if(!disposed){refresh();toggle.focus();message(t('Atvērts','Opened')+' · '+row.name)}
   }catch(e){render();report(e)}
  }
  const open=action('pb-open outline',t('Atvērt','Open'),()=>{
   refresh();
   if(dirty||stale)confirmAction(t('Aizstāt nesaglabātās izmaiņas ar plānu “','Replace unsaved changes with “')+row.name+'”?',open.textContent,open,load);
   else load();
  });
  const remove=action('pb-delete',t('Dzēst','Delete'),()=>{
   confirmAction(t('Dzēst plānu “','Delete plan “')+row.name+'”?',remove.textContent,remove,()=>edit(row,()=>{
    catalog.remove(row);
    if(current){draft.selected=null;draft.baseName='';draft.baseline=null}
    render();toggle.focus();message(t('Dzēsts','Deleted')+' · '+row.name);
   }));
  });
  line.append(info,open);
  if(current&&!stale){
   const update=action('pb-update outline',t('Atjaunināt','Update'),()=>{
    confirmAction(t('Pārrakstīt “','Overwrite “')+row.name+t('” ar pašreizējo plānu?','” with the current plan?'),update.textContent,update,()=>save(row));
   });
   line.append(update);
  }
  line.append(remove);return line;
 }
 function render(){
  cancel();
  let data;
  try{data=catalog.read()}catch(e){report(e)}
  const rows=data?.rows||[];
  stale=!!draft.selected&&!rows.some(r=>r.key===draft.selected.key&&r.raw===draft.selected.raw);
  refresh();
  toggle.textContent=t('Bibliotēka','Library')+' · '+(data?rows.length:'—')+(draft.open?'  ⌃':'  ⌄');
  toggle.setAttribute('aria-expanded',String(draft.open));
  panel.hidden=!draft.open;
  if(!draft.open)return;
  list.replaceChildren();
  if(data?.damaged)list.append(element('p','pb-warning',t('Bojāti plāni atstāti neskarti. Skaits ','Damaged plans left untouched · ')+data.damaged));
  if(!rows.length&&data)list.append(element('p','pb-empty',t('Šai atlasei vēl nav saglabātu plānu.','No saved plans for this selection yet.')));
  for(const row of rows)list.append(createRow(row));
 }
 name.oninput=()=>{draft.name=name.value;message();cancel();refresh()};
 name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();save()}};
 const sync=e=>{
  if(e.storageArea&&e.storageArea!==store)return;
  if(e.key===null||e.key?.startsWith(prefix)){render();message(t('Bibliotēka mainīta citā cilnē.','Library changed in another tab.'),stale)}
 };
 if(local)window.addEventListener('storage',sync);
 message();render();
 return {refresh,dispose(){disposed=true;if(local)window.removeEventListener('storage',sync)}};
}
