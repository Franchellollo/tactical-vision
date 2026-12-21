import {contains} from './metrics.mjs';

// The same descriptive rule is used for the note and the early-round list.
function strength(count, total, matches, majorities) {
  if (total < 10 || matches < 2) return 0;
  return Math.round(count * 100 / total) >= 60 && majorities > matches / 2 ? 2 : 1;
}

export function readout(result, filter, lv) {
  const tr = (latvian, english) => lv ? latvian : english;
  const {rounds, count, total, excluded, breakdown, area} = result;
  const zone = filter.zone;
  if (!total) return {
    note: tr('Nav derīgu raundu. Pārbaudi filtrus un datu pilnīgumu.',
             'No valid rounds. Check the filters and data coverage.'),
    timing: tr('Laiks nav pieejams', 'No timing available'),
    evidence: tr(`Izslēgti raundi · ${excluded}`, `Excluded rounds · ${excluded}`),
  };

  // validate() sorts casts by time. scout() retains that order within the window.
  const times = [];
  let outside = 0;
  for (const row of rounds) {
    if (row.match) times.push(row.hits.find(cast => contains(area, cast)).t);
    else if (row.hits.length) outside++;
  }
  const empty = total - count - outside;
  const evidence = tr(`Raundi · ${outside} tikai citviet, ${empty} bez lietojuma`,
                      `Rounds · ${outside} elsewhere only, ${empty} without casts`);
  if (!count) return {
    note: outside
      ? tr(`Zonā “${zone}” lietojumu nebija. Pirms pozīciju sadales pārbaudi citas zonas.`,
           `No casts from ${zone}. Check other origins before assigning positions.`)
      : tr('Šajā laikā spēju nelietoja. Pārbaudi citu laika posmu.',
           'No casts in this window. Check another time window.'),
    timing: tr('Zonā lietojumu nav', 'No in-zone casts'),
    evidence,
  };

  times.sort((a, b) => a - b);
  const mid = Math.floor(times.length / 2);
  const median = times.length % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2;
  const seconds = median.toLocaleString(lv ? 'lv-LV' : 'en-US', {maximumFractionDigits: 2});
  const timing = tr(`Pirmā lietojuma laika mediāna zonā · ${seconds} s`,
                    `Median first cast from zone · ${seconds} s`);
  const majorities = breakdown.filter(g => g.count > g.total / 2).length;
  const level = strength(count, total, breakdown.length, majorities);
  const rate = `${count}/${total}`;
  let note;
  if (level === 2) {
    note = tr(`${rate} raundos spēlētājs lietoja spēju no zonas “${zone}”. Pirms virzības pārbaudi šo pozīciju.`,
              `The player cast from ${zone} in ${rate} rounds. Have one player check that position before the team commits.`);
  } else if (level === 0) {
    note = tr(`Maza izlase · ${rate} raundos spēju lietoja no zonas “${zone}”. Pirms taktikas maiņas pārbaudi vēl vienu spēli.`,
              `Small sample · casts from ${zone} in ${rate} rounds. Check another match before changing tactics.`);
  } else {
    const other = rounds.find(row => !row.match);
    const ref = `${other.matchId} / R${other.round}`;
    note = tr(`${rate} raundos spēju lietoja no zonas “${zone}”. Izpēti izņēmumu ${ref} un sagatavo alternatīvu pieeju.`,
              `Casts came from ${zone} in ${rate} rounds. Review the exception in ${ref} and plan a second approach.`);
  }
  return {note, timing, evidence};
}

export function patterns(data, limit = 5) {
  if (!(limit >= 1)) return [];
  const zonesByMap = new Map(data.maps.map(map => [map.name, map.zones]));
  const groups = new Map();
  // Validated observations are unique by game, round and ability. Retain the
  // zero-cast rows, and give each zone at most one vote per observation.
  for (const row of data.rounds) {
    if (!row.valid) continue;
    const {map, team, player, ability, side, matchId} = row;
    const key = JSON.stringify([map, team, player, ability, side]);
    let group = groups.get(key);
    if (!group) {
      const zones = zonesByMap.get(map);
      group = {
        filter: {map, team, player, ability, side, from: 0, to: 20},
        zones, total: 0, counts: new Uint32Array(zones.length), games: new Map(),
      };
      groups.set(key, group);
    }
    let game = group.games.get(matchId);
    if (!game) {
      game = {total: 0, counts: new Uint32Array(group.zones.length)};
      group.games.set(matchId, game);
    }
    group.total++;
    game.total++;
    const early = row.casts.filter(c => c.t >= 0 && c.t < 20);
    if (!early.length) continue;
    group.zones.forEach((zone, i) => {
      if (early.some(c => contains(zone, c))) {
        group.counts[i]++;
        game.counts[i]++;
      }
    });
  }

  const candidates = [];
  for (const [key, {filter, zones, total, counts, games}] of groups) {
    const count = Math.max(...counts);
    if (count < 2) continue;
    const best = counts.indexOf(count); // Same zone order as the map selector on ties.
    let majorities = 0;
    for (const game of games.values()) {
      if (game.counts[best] > game.total / 2) majorities++;
    }
    const level = strength(count, total, games.size, majorities);
    const percent = Math.round(count * 100 / total);
    filter.zone = zones[best].name;
    candidates.push({level, key, filter, count, total, percent});
  }
  candidates.sort((a, b) => b.level - a.level ||
    b.count * a.total - a.count * b.total || b.count - a.count ||
    (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

  // If several abilities share the same player's position, show the strongest.
  const seen = new Set(), selected = [];
  for (const {filter, count, total, percent} of candidates) {
    const {map, team, player, side, zone} = filter;
    const position = JSON.stringify([map, team, player, side, zone]);
    if (seen.has(position)) continue;
    seen.add(position);
    selected.push({filter, count, total, percent});
    if (selected.length >= Math.floor(limit)) break;
  }
  return selected;
}
