// Private server adapter. Source identities stay in this call and never become
// display fields, even when two rosters share a player or team display name.
import { readPilot } from './grid.mjs';

class Skip extends Error {
  constructor(reason) {super(reason); this.reason=reason;}
}
// Where a map was played on multiple patches, or the feed did not report
// one, the client must show uncertainty. Never serialize the version itself.
function recordPatch(patches,name,version){
  const value=typeof version==='object' ? version?.name : version;
  const patch=Number.isFinite(value) ? String(value) :
    typeof value==='string' && value.trim() ? value.trim() : null;
  if(!patches.has(name)) patches.set(name,patch);
  else if(patches.get(name)!==patch) patches.set(name,null);
}
function patchDifference(name,baseline,holdout){
  const before=baseline.get(name), after=holdout.get(name);
  return {name,changed:before==null || after==null ? null : before!==after};
}
function identity(value) {
  if(typeof value==='string' && value.trim() || Number.isSafeInteger(value)) return value;
  throw Error('GRID: missing identity');
}

// A holdout may rename an existing participant, or reuse a display name for
// someone different. Only a source key may inherit a baseline display label.
function labels(reference) {
  const values=new Map(reference);
  const taken=new Set(values.values());
  return {
    values,
    name(id,label) {
      identity(id);
      if(values.has(id)){
        if(!reference && values.get(id)!==label) throw Error('GRID: inconsistent baseline label');
        return values.get(id);
      }
      if(taken.has(label)){
        if(!reference) throw Error('GRID: ambiguous baseline label');
        let n=2;
        const prefix=label.slice(0,48).trimEnd();
        do { label=prefix+' ('+(n++)+')'; } while(taken.has(label));
      }
      values.set(id,label);
      taken.add(label);
      return label;
    }
  };
}
const slot = row => JSON.stringify([row.map,row.team,row.player,row.ability,row.side]);

// folders[0] alone defines the spatial frame and every comparison filter.
// Reject a complete candidate on replay of even one source game. Commit IDs
// only after all checks, so a failed import cannot poison another candidate.
export async function readSeries(folders) {
  if(!Array.isArray(folders) || !folders.length) throw Error('GRID: baseline required');
  const screening={requested:folders.length-1,duplicates:0,revisionMismatch:0,incompatible:0,invalid:0};
  const seenSeries=new Set(), seenGames=new Set(), comparisons=[];
  const rawMaps=new Map();
  let revision, baseline, reference, slots;
  for(const [index,folder] of folders.entries()){
    const teams=labels(reference?.teams), players=labels(reference?.players), abilities=labels(reference?.abilities);
    let series;
    const games=new Set(), patches=new Map();
    const view={
      checkRevision(value){
        if(!index) revision=value;
        else if(typeof value!=='string' || !value.trim() || value!==revision) throw new Skip('revisionMismatch');
      },
      start(id){
        series=identity(id);
        if(seenSeries.has(series)) throw new Skip('duplicates');
      },
      align(id,raw,map,version){
        if(seenGames.has(identity(id))) throw new Skip('duplicates');
        games.add(id);
        if(!index){
          if(rawMaps.has(map.name) && rawMaps.get(map.name)!==raw) throw Error('GRID: ambiguous baseline map');
          rawMaps.set(map.name,raw);
          recordPatch(patches,map.name,version);
          return map;
        }
        if(rawMaps.get(map.name)!==raw) return null;
        const result=baseline.data.maps.find(m=>m.name===map.name &&
          m.bounds.every((v,i)=>v===map.bounds[i]));
        if(result) recordPatch(patches,map.name,version);
        return result;
      },
      noMaps(){ throw new Skip('incompatible'); },
      identify(names,teamId,playerId,abilityKey){
        names.team=teams.name(teamId,names.team);
        names.player=players.name(playerId,names.player);
        // This feed joins ability slots by the exact unformatted ability name.
        names.ability=abilities.name(abilityKey,names.ability);
      }
    };
    try {
      const result=await readPilot(folder,{view});
      if(!index){
        baseline=result;
        reference={teams:teams.values,players:players.values,abilities:abilities.values,patches};
        slots=new Set(result.data.rounds.map(slot));
      }else{
        // Include uncharged, zero-cast and even wholly excluded observations.
        // Match eligibility is determined by the opening roster, never by hits.
        if(!result.data.rounds.some(row=>slots.has(slot(row)))) throw new Skip('incompatible');
        const prefix='S'+String(index+1).padStart(2,'0')+'-';
        for(const row of result.data.rounds) row.matchId=prefix+row.matchId;
        result.patchByMap=result.data.maps.map(m=>patchDifference(m.name,reference.patches,patches));
        comparisons.push(result);
      }
      seenSeries.add(series);
      for(const id of games) seenGames.add(id);
    } catch (error) {
      if(!index) throw Error('GRID: baseline unavailable or ambiguous');
      screening[error instanceof Skip ? error.reason : 'invalid']++;
    }
  }
  return {...baseline,comparisons,screening};
}
