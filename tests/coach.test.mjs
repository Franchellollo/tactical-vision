import test from 'node:test';
import assert from 'node:assert/strict';
import {validate, scout} from '../app/metrics.mjs';
import {patterns, readout} from '../app/coach.mjs';

const filter = {
  map: 'Field', team: 'Fox', player: 'Ivy', ability: 'Wire',
  side: 'defense', zone: 'A', from: 0, to: 20,
};
const at = (t, x = 20) => ({t, x, y: 30});
function row(round, casts = [], overrides = {}) {
  const {map, team, player, ability, side} = filter;
  return {map, team, player, ability, side, round, casts, valid: true, matchId: 'G1', ...overrides};
}
function sample(rounds) {
  const zones = [{name: 'A', x: 20, y: 30, r: 10}, {name: 'B', x: 60, y: 30, r: 10}];
  return validate({version: 1, maps: [{name: 'Field', bounds: [0, 0, 100, 100], zones}], rounds});
}
function series(player, count, ability = 'Wire') {
  return Array.from({length: 10}, (_, i) =>
    row(1 + Math.floor(i / 2), i < count ? [at(i)] : [], {player, ability, matchId: 'G' + (i % 2 + 1)}));
}

test('median uses the first in-zone cast per matching round and separates the two exceptions', () => {
  const result = scout(sample([
    row(1, [at(-8), at(0, 60), at(19), at(2, 30)]), row(2, [at(7)]),
    row(3, [at(5, 65)]), row(4, [at(3, 60)]), row(5, [at(20)]),
  ]), filter);
  const en = readout(result, filter, false), lv = readout(result, filter, true);
  assert.match(en.timing, /4\.5 s/);
  assert.match(lv.timing, /4,5 s/);
  assert.match(en.evidence, /2.*1/);
  assert.match(lv.evidence, /2.*1/);
  assert.match(en.note, /2\/5.*another match/);
  assert.match(lv.note, /2\/5.*vēl vienu spēli/);
});

test('one game stays tentative even at 100%, with negative pre-round timing preserved', () => {
  const early = {...filter, from: -600, to: 0};
  const data = sample(Array.from({length: 11}, (_, i) => row(i + 1, [at(-4), at(1)])));
  const text = readout(scout(data, early), early, false);
  assert.match(text.note, /Small sample/);
  assert.match(text.timing, /-4 s/);
});

test('distinguishes no valid rounds, no casts and casts elsewhere', () => {
  const describe = row => readout(scout(sample([row]), filter), filter, false);
  const excluded = describe(row(1, [at(2)], {valid: false}));
  assert.match(excluded.note, /No valid/);
  assert.match(excluded.evidence, /1/);
  assert.match(describe(row(1, [at(20)])).note, /another time/);
  assert.match(describe(row(1, [at(1, 60)])).note, /other origins/);
});

test('only consistent match samples trigger the position check, otherwise review a specific exception', () => {
  const read = rounds => readout(scout(sample(rounds), filter), filter, false);
  assert.match(read(series('Ivy', 6)).note, /6\/10.*check that position/);
  assert.match(read(series('Ivy', 7).map(r =>
    r.matchId === 'G1' ? {...r, casts: [at(2)]} : r.round > 1 ? {...r, casts: []} : r
  )).note, /6\/10.*G2 \/ R2/);
});

test('early patterns count distinct valid rounds, restrict the window and agree with scout', () => {
  const data = sample([
    row(1, [at(-1), at(0, 60), at(2, 60), at(20)]),
    row(2, [at(19.99, 70), at(20)]), row(3), row(4, [at(8)], {valid: false}),
    row(1, [at(4)], {matchId: 'G2'}), row(5, [at(4)], {team: 'Other'}),
    row(6, [at(4)], {side: 'attack'}), row(7, [at(4)], {ability: 'Wall'}),
  ]);
  assert.deepEqual(patterns(data), [{filter: {...filter, zone: 'B'}, count: 2, total: 4, percent: 50}]);
  for (const entry of patterns(data)) {
    const {count, total, percent} = scout(data, entry.filter);
    assert.deepEqual(entry, {filter: entry.filter, count, total, percent});
  }
});

test('prioritizes repeated match evidence, consolidates abilities, and breaks ties deterministically', () => {
  const rounds = [
    ...series('Echo', 6), ...series('Echo', 8, 'Flash'), ...series('Moss', 5),
    ...series('Ash', 6), row(1, [at(0)]), row(2, [at(4)]),
  ];
  const entries = patterns(sample(rounds));
  assert.deepEqual(entries.map(e => e.filter.player), ['Echo', 'Ash', 'Moss', 'Ivy']);
  assert.equal(entries[0].filter.ability, 'Flash');
  assert.deepEqual(patterns(sample(rounds.reverse()), 2), entries.slice(0, 2));
  assert.deepEqual(patterns(sample(rounds), 0), []);
  assert.deepEqual(patterns(sample([])), []);
});

test('zone ties use map order and the list defaults to five positions', () => {
  const data = sample(Array.from({length: 6}, (_, i) =>
    [1, 2].map(n => row(n, [at(0, 60), at(1)], {player: 'P' + i}))).flat());
  assert.equal(patterns(data).length, 5);
  assert.ok(patterns(data, 6).every(e => e.filter.zone === 'A'));
});
