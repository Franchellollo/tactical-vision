// Python receives only deterministic fixtures and the chart's actual round IDs.
// No browser, local server, file import or match archive is consulted.
import { example } from '../../app/demo.mjs';
import { validate } from '../../app/metrics.mjs';
import { compareGames, openingTiming } from '../../app/compare.mjs';

const demo = example();
const sample = validate(demo);
const views = [];
const groups = new Map();
for (const row of sample.rounds) {
  const {map, team, player, ability, side} = row;
  const filter = {map, team, player, ability, side, from: 0, to: 20};
  groups.set(JSON.stringify(filter), filter);
}
for (const f of groups.values()) {
  const {map, team, player, ability, side} = f;
  const area = sample.maps.find(m => m.name === map);
  for (const zone of area.zones) {
    const study = compareGames(sample, [], {...f, zone: zone.name});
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
process.stdout.write(JSON.stringify({demo, views}));
