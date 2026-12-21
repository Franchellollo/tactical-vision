// Deterministic fixtures only. No imports from a browser or match archive.
import { example } from '../../app/demo.mjs';
import { validate } from '../../app/metrics.mjs';
import { compareGames, openingTiming, suggestZone } from '../../app/compare.mjs';
import { lateEvidence } from '../../app/insights.mjs';

const demo = example();
const sample = validate(demo);
const views = [], studies = [];
const groups = new Map();
for (const row of sample.rounds) {
  const {map, team, player, ability, side} = row;
  const filter = {map, team, player, ability, side, from: 0, to: 20};
  groups.set(JSON.stringify(filter), filter);
}

function evidence(study, filter) {
  const {total, excluded, quiet, late, rate, examples, supported, series, bySeries, seen,
    qualified, concentrated, spread, drift, strength, recommend} = lateEvidence(study, filter);
  return {
    reference: study.baselineGame.id, total, excluded, quiet, late, rate, supported, series,
    bySeries, seen, qualified, concentrated, spread, drift, strength, recommend,
    examples: examples.map(r => [r.matchId, r.round])
  };
}

for (const f of groups.values()) {
  const {map, team, player, ability, side} = f;
  const area = sample.maps.find(m => m.name === map);
  for (const zone of area.zones) {
    const filter = {...f, zone: zone.name};
    const study = compareGames(sample, [], filter);
    studies.push({key: [map, team, player, ability, side, zone.name], result: evidence(study, filter)});
    for (const {id, sample: game} of study.entries) {
      const rounds = game.rounds.map(r => r.round);
      const bands = openingTiming(game).map(indices => indices.map(i => rounds[i]));
      if (rounds.length !== game.total || bands.flat().length !== game.count)
        throw new Error('Chart counts disagree with the game card');
      const key = [map, team, player, ability, side, id, zone.name];
      views.push({key, result: {rounds, bands}});
    }
  }
}

// A different player's row must not choose the reference. The reference
// intentionally occurs second in lexical order to catch accidental sorting.
const base = {map:'Test', team:'T', player:'P', ability:'A', side:'defense'};
const zones = [{name:'West', x:2, y:5, r:2}, {name:'East', x:8, y:5, r:2}];
const maps = [{name:base.map, bounds:[0,0,10,10], zones}];
const row = (matchId, round, ...times) => ({
  ...base, matchId, round, valid:true, casts:times.map(t => ({t,x:8,y:5}))
});
const other = {...row('S01',1,1), player:'Q'};
const rows = [
  row('S02',1,1), row('S01',1,5,5,19), row('S01',2,20), row('S01',3,4,8),
  row('S01',4), {...row('S01',5,9), valid:false}
];
const probes = [[other,...rows], [...rows,other]].map(rounds => {
  const data = validate({version:1, maps, rounds});
  const filter = {...base,from:0,to:20};
  filter.zone = suggestZone(data,filter,true);
  return {zone:filter.zone, ...evidence(compareGames(data,[],filter),filter)};
});

// The first three controls share a six-of-ten result, with different series support.
function control(...pairs) {
  const opening = [row('A',1,1)];
  for (const [i,[late,quiet]] of pairs.entries()) {
    for (let n = 1; n <= quiet; n++) {
      const id = 'G' + (i + 1);
      opening.push(n <= late ? row(id,n,8) : row(id,n));
    }
  }
  const filter = {...base,from:0,to:20,zone:'East'};
  const data = validate({version:1, maps, rounds:opening});
  return {rounds:opening, result:evidence(compareGames(data,[],filter),filter)};
}

const controls = {
  concentrated:control([6,6],[0,4]),
  distributed:control([3,6],[3,4]),
  thin:control([5,8],[1,2]),
  boundary:control([7,10],[4,10]),
  rounded:control([9,20],[2,13]),
  strong:control([4,8],[4,8],[2,4]),
  sparse:control([1,5],[0,5],[1,1])
};

process.stdout.write(JSON.stringify({demo, views, studies, probes, controls}));
