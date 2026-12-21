// Offline release audit. Emit only booleans and counts. Keep source records
// and private keys for the comparison in memory. Never print a failing value.
import fs from 'node:fs/promises';
import {readSeries} from '../tools/series.mjs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {example} from '../app/demo.mjs';
import {validate} from '../app/metrics.mjs';
const root=new URL('../',import.meta.url);
const sha=b=>createHash('sha256').update(b).digest('hex');
const guard=ok=>{if(!ok)throw Error('Release check failed')};
async function run(){
 const html=await fs.readFile(new URL('docs/index.html',root),'utf8');
 guard(html.includes("connect-src 'none'")&&html.includes('data-release="0.6.0"'));
 guard(!/<meta\s+name=["']local-pilot/i.test(html));
 guard(!/(Tactical-Vision-private|provenance\.json|events\.jsonl|abilities\.jsonl|[a-z]:[\\/](?:Users|ChatGPT)|https?:\/\/(?!www\.w3\.org))/i.test(html));
 const files=['coach.mjs','board.mjs','board.css','rehearsal.mjs','rehearsal.css','playbook.mjs','playbook.css','pregame.mjs','pregame.css','review.mjs','review.css','replay.mjs','replay.css','insights.mjs','main.css','index.html','main.mjs','scouting.mjs','compare.mjs','metrics.mjs','demo.mjs','map.mjs','mark.svg'];
 const app=await fs.readdir(new URL('app/',root));
 guard(app.length===files.length&&app.every(f=>files.includes(f)));
 const demo=validate(example());
 guard(demo.rounds.length>0&&demo.rounds.every(r=>['Northstar','Vertex'].includes(r.team)));
 const publicSource=html+'\n'+(await Promise.all(files.map(f=>fs.readFile(new URL('app/'+f,root),'utf8')))).join('\n');
 const folders=process.argv.slice(2);
 if(folders.length){
  const report=await readSeries(folders);
  guard(report.comparisons.length===folders.length-1);
  const local=new Set();
  for(const sample of [report,...report.comparisons]){
   const json=JSON.stringify(sample.data);
   guard(!html.includes(json)&&!/(seriesId|player_id|grid_event_id|team_id|playerId|series_id|ability_id|gridEventId|revision|titleVersion|provenance|\.zst)/.test(json));
   for(const r of sample.data.rounds){
    local.add(JSON.stringify(r));
    if(r.team.length>=5)local.add(JSON.stringify(r.team));
    if(r.player.length>=5)local.add(JSON.stringify(r.player));
    for(const c of r.casts)if(Math.abs(c.x)>1&&Math.abs(c.y)>1)local.add(JSON.stringify(c));
   }
  }
  for(const folder of folders){
   const manifest=JSON.parse(await fs.readFile(join(folder,'provenance.json'),'utf8'));
   for(const entry of manifest.files.filter(f=>f.local.endsWith('.zst'))){
    local.add(entry.sha256);
    if(entry.source)local.add(entry.source);
   }
  }
  for(const marker of local)guard(!publicSource.includes(marker));
  console.log('PASS | no matching serialized private observations, origin objects, quoted long labels or source URLs and checksums.');
 }
 for(const file of await fs.readdir(root,{recursive:true})){
  guard(!/(\.zst|\.jsonl|\.ndjson|\.csv|provenance\.json|\.zip|\.v03-next)$/i.test(file));
 }
 console.log('PASS | public allowlist, synthetic teams, offline network policy and file types. Build SHA-256',sha(html));
}
run().catch(()=>{console.error('Release audit failed. Inspect locally.');process.exitCode=1});
