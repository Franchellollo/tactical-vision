import test from 'node:test';
import assert from 'node:assert/strict';
import { scout, validate } from '../app/metrics.mjs';

const filter = {
  map: 'Field', team: 'Fox', player: 'Ivy', side: 'defense',
  ability: 'Wire', zone: 'A', from: 0, to: 20,
};

function cast(t = 0, x = 20, y = 25) {
  return { t, x, y };
}

function round(number, casts = [], overrides = {}) {
  return {
    matchId: 'M1', map: 'Field', round: number, team: 'Fox', player: 'Ivy',
    side: 'defense', ability: 'Wire', valid: true, casts, ...overrides,
  };
}

function fixture(rounds) {
  return {
    version: 1,
    maps: [{
      name: 'Field', bounds: [0, 0, 100, 100],
      zones: [
        { name: 'A', x: 20, y: 25, r: 12 },
        { name: 'B', x: 80, y: 75, r: 10 },
      ],
    }],
    rounds,
  };
}

function report(rounds, options = {}) {
  return scout(validate(fixture(rounds)), { ...filter, ...options });
}

test('round prevalence counts a round once and includes valid rounds with no cast', () => {
  const result = report([
    round(1, [cast(1), cast(2)]),
    round(2),
    round(1, [cast(3)], { matchId: 'M2' }),
    round(3, [cast(4)], { valid: false }),
  ]);
  assert.equal(result.zone, 'A');
  assert.equal(result.total, 3);
  assert.equal(result.count, 2);
  assert.equal(result.percent, 67);
  assert.equal(result.excluded, 1);
  assert.equal(result.rounds.length, 3);
  const empty = result.rounds.find(row => row.round === 2);
  assert.equal(empty.match, false);
  assert.deepEqual(empty.hits, []);
  assert.deepEqual([...result.breakdown].sort((a, b) => a.matchId.localeCompare(b.matchId)), [
    { matchId: 'M1', total: 2, count: 1 },
    { matchId: 'M2', total: 1, count: 1 },
  ]);
});

test('both the denominator and exclusions respect every dimension of the filter', () => {
  const other = [
    { team: 'Owl' }, { player: 'Ash' }, { side: 'attack' },
    { ability: 'Smoke' }, { map: 'Hill' },
  ];
  const input = fixture([
    round(1), round(2, [], { valid: false }),
    ...other.flatMap((fields, i) => [
      round(3 + 2 * i, [cast()], fields),
      round(4 + 2 * i, [], { ...fields, valid: false }),
    ]),
  ]);
  input.maps.push({ ...structuredClone(input.maps[0]), name: 'Hill' });
  const result = scout(validate(input), filter);
  assert.equal(result.total, 1);
  assert.equal(result.excluded, 1);
  assert.equal(result.count, 0);
  assert.equal(result.percent, 0);
  assert.deepEqual(result.breakdown, [{ matchId: 'M1', total: 1, count: 0 }]);
});

test('time range includes its start and excludes its end, including pre-round casts', () => {
  const data = validate(fixture([
    round(1, [cast(-3), cast(-2), cast(0, 80, 75), cast(19, 70, 60), cast(20)]),
  ]));
  const live = scout(data, filter).rounds[0];
  assert.deepEqual(live.hits.map(hit => hit.t), [0, 19]);
  assert.equal(live.match, false);
  const early = scout(data, { ...filter, from: -2, to: 0 }).rounds[0];
  assert.deepEqual(early.hits.map(hit => hit.t), [-2]);
  assert.equal(early.match, true);
});

test('exact duplicate casts collapse within one round only', () => {
  const result = report([
    round(1, [cast(1), cast(1, 21), cast(1), cast(2)]),
    round(2, [cast(1)]),
  ]);
  const first = result.rounds.find(row => row.round === 1);
  const second = result.rounds.find(row => row.round === 2);
  assert.deepEqual(first.hits.map(({ t, x, y }) => [t, x, y]).sort(), [
    [1, 20, 25], [1, 21, 25], [2, 20, 25],
  ]);
  assert.equal(second.hits.length, 1);
  assert.equal(result.count, 2);
});

test('each zone includes its radius in both directions and excludes corners of its bounding box', () => {
  for (const { name, x, y, r } of fixture([]).maps[0].zones) {
    const points = [
      [x - r, y], [x + r, y], [x, y - r], [x, y + r],
      [x - r - 1, y], [x + r + 1, y], [x + r, y + r],
    ];
    const result = report(points.map(([px, py], i) => round(i + 1, [cast(0, px, py)])), { zone: name });
    assert.equal(result.zone, name);
    assert.equal(result.count, 4);
    for (const row of result.rounds) {
      assert.equal(row.hits.length, 1);
      assert.equal(row.match, row.round <= 4);
    }
  }
});

test('a selection without eligible rounds has no percentage', () => {
  for (const rows of [[], [round(1, [], { valid: false })]]) {
    const result = report(rows);
    assert.equal(result.total, 0);
    assert.equal(result.count, 0);
    assert.equal(result.percent, null);
    assert.equal(result.excluded, rows.length);
    assert.deepEqual(result.rounds, []);
    assert.deepEqual(result.breakdown, []);
  }
});

test('duplicate round identity is rejected even when the casts differ', () => {
  assert.throws(() => validate(fixture([round(1), round(1, [cast()])])));
});

test('bounds must have positive width and height', () => {
  for (const bounds of [[0, 0, 0, 100], [0, 100, 100, 0]]) {
    const input = fixture([round(1)]);
    input.maps[0].bounds = bounds;
    assert.throws(() => validate(input));
  }
});

test('unknown maps, nonfinite cast values and out-of-map coordinates are rejected', () => {
  assert.throws(() => validate(fixture([round(1, [], { map: 'Missing' })])));
  for (const invalid of [
    cast(NaN), cast(0, Infinity), cast(0, 20, -Infinity),
    cast(0, -1), cast(0, 101), cast(0, 20, -1), cast(0, 20, 101),
  ]) {
    assert.throws(() => validate(fixture([round(1, [invalid])])));
  }
});
