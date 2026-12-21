// Build a standalone file using only our local modules, demo, style and logo.
// User imports, local reports, and dependency caches are never part of this build.
import fs from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const read=name=>fs.readFile(new URL('app/'+name,root),'utf8');
const parts=await Promise.all(['metrics.mjs','demo.mjs','map.mjs','coach.mjs','compare.mjs','scouting.mjs','insights.mjs','replay.mjs','review.mjs','rehearsal.mjs','playbook.mjs','board.mjs','pregame.mjs','main.mjs'].map(read));
const outputs=['{validate,scout,contains}','{example}','{draw}','{readout,patterns}','{compareGames,comparisonNote,gameCards,suggestZone,openingTiming}','{loadLocal,localInfo,rankingBlock,preparation,eventFeed,inspectRound}','{lateEvidence,teamHabits,demoOpposition}','{mountReplay,replayOptions}','{latePanel,selfPanel,coachSheet}','{mountRehearsal,rehearsalExample}','{mountPlaybook}','{mountBoard}','{pregameProfiles,prepPanel}',''];
const js=parts.map((code,i)=>{
 const body=code.replace(/^import [^\n]+;\s*$/gm,'').replace(/^export (async )?function /gm,'$1function ');
 const symbols=outputs[i];
 return (symbols?'const '+symbols+'=':'')+'(()=>{\n'+body+'\n'+(symbols?'return '+symbols+';':'')+'})();';
}).join('\n');
if(/<\/script/i.test(js))throw Error('Inline code contains script close tag');
const icon='data:image/svg+xml;base64,'+Buffer.from(await read('mark.svg')).toString('base64');
const css=(await Promise.all(['main.css','review.css','replay.css','board.css','pregame.css','rehearsal.css','playbook.css'].map(read))).join('\n');
const pagetext=(await read('index.html')).replace('<link rel="stylesheet" href="/playbook.css">','').replace('<link rel="stylesheet" href="/rehearsal.css">','').replace('<link rel="stylesheet" href="/board.css">','').replace('<link rel="stylesheet" href="/pregame.css">','').replace('<link rel="stylesheet" href="/replay.css">','').replace('<link rel="stylesheet" href="/review.css">','').replace('<link rel="stylesheet" href="/main.css">',()=>'<style>'+css+'</style>');
const output=pagetext.replace('<script type="module" src="/main.mjs"></script>','')
 .replace('<meta charset="UTF-8">',`<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">`)
 .replace('</body>',()=>'<script>\n"use strict";\n'+js+'\n</script>\n</body>').replaceAll('/mark.svg',icon);
await fs.mkdir(new URL('docs/',root),{recursive:true});
const file=new URL('docs/index.html',root);
try{const st=await fs.lstat(file);if(!st.isFile()||st.nlink!==1)throw Error('Expected regular file')}catch(err){if(err.code!=='ENOENT')throw err}
await fs.writeFile(file,output,'utf8');
console.log('Standalone document built',Buffer.byteLength(output),'bytes');
