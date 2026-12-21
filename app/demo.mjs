// Purpose-built, deterministic examples. No game assets or match data are included.
export function example(){
  const maps=[{name:'Foundry',bounds:[0,0,840,440],zones:[
    {name:'A Gate',x:219,y:270,r:48},{name:'Mid',x:420,y:185,r:48},{name:'B Hall',x:625,y:259,r:48}
  ]},{name:'Relay',bounds:[0,0,840,440],zones:[
    {name:'West',x:208,y:205,r:50},{name:'Core',x:426,y:285,r:58},{name:'East',x:643,y:198,r:52}
  ]}];
  const rounds=[];
  let seed=91041;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const [mi,map] of maps.entries())for(const [ti,team] of ['Northstar','Vertex'].entries())
  for(const [pi,player] of (ti?['Bolt','Cove']:['Vesper','Rune']).entries())
  for(const [ai,ability] of (pi?['Recon pulse','Flash']:['Tripwire','Sensor']).entries())
  for(const [si,side] of ['defense','attack'].entries()){
    const main=(mi+pi+ti*2+ai+si)%3;
    for(let g=0;g<3;g++){
      const n=(g+1)+mi*3+ti*6;
      const matchId='S'+String(n).padStart(2,'0');
      for(let j=1;j<=12;j++){
        const round=si*12+j;
        const casts=[];
        function cast(i,t){
          const z=map.zones[i%3],a=rand()*Math.PI*2,r=Math.sqrt(rand())*37;
          casts.push({x:Math.round(z.x+r*Math.cos(a)),y:Math.round(z.y+r*Math.sin(a)),t:Math.round(t*10)/10});
        }
        // Deliberate 10/12, 8/12 and 9/12 under the initial filters.
        const smallSample=j===12&&pi===1&&g===1;
        const preferred=(j*5+g*3)%12<[10,8,9][g]-(si+ai+pi+mi+ti)%5;
        if(preferred)cast(main,0.6+rand()*17);
        else if(j%4!==0)cast(main+1+(j%2),1+rand()*18);
        if(preferred&&j%7===0)cast(main,19);
        if(j%3===0)cast(main+1,20+rand()*19);
        if(j%4===0)cast(main+2,43+rand()*20);
        if(j%2===0&&ai===0)cast(main+1+g,-1-rand()*12);
        rounds.push({matchId,map:map.name,round,team,player,side,ability,valid:!smallSample,casts});
      }
    }
  }
  return {version:1,maps,rounds};
}
