import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, mkdtemp, writeFile, readFile, unlink, rmdir} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {zstdCompressSync} from 'node:zlib';
import {convert, readPilot} from '../tools/grid.mjs';
import {scout} from '../app/metrics.mjs';

// Entirely synthetic. Each array describes one round, in milliseconds from live play.
function fixture(rounds = [[1000]], {swapAt = Infinity, games = 1} = {}) {
  const events = [], links = [];
  const stamp = ms => new Date(Date.UTC(2025, 0, 1) + ms).toISOString();
  function emit(ms, type, fields = {}) {
    events.push({seriesId: 'S', sequenceNumber: events.length + 1,
      occurredAt: stamp(ms), events: [{type, ...fields}]});
  }
  emit(0, 'grid-started-feed');
  let base = 1000;
  for (let g = 1; g <= games; g++) {
    const id = 'game' + g;
    const map = {name: 'test-map', bounds: {min: {x: 0, y: 0}, max: {x: 100, y: 100}}};
    emit(base, 'series-started-game', {target: {id, state: {id, map}}});
    for (const [i, uses] of rounds.entries()) {
      const n = i + 1, rid = id + '-r' + n, live = base + 5000;
      const teams = ['A', 'B'].map((team, index) => ({
        id: team, name: team, side: Boolean(index) === (n >= swapAt) ? 'defender' : 'attacker',
        players: Array.from({length: 5}, (_, j) => ({
          id: team + j, name: team + j, participationStatus: 'active',
          abilities: [{name: 'trip-wire'}, {name: 'pulse', charges: 0}],
        })),
      }));
      emit(base, 'game-started-round', {
        actor: {id, state: {id, teams: structuredClone(teams)}},
        target: {id: rid, state: {id: rid, sequenceNumber: n, teams}},
      });
      const cast = ({ms, player = 'A0', ability = 'trip-wire', x = 25, y = 30}) => {
        const eventId = 'cast' + links.length;
        emit(live + ms, 'player-used-ability', {
          id: eventId, actor: {id: player}, target: {state: {name: ability}},
        });
        links.push({series_id: 'S', game_id: id, player_id: player, ability, quality: 'ok',
          grid_event_id: eventId, in_grid: true, occurred_at: stamp(live + ms),
          interpolated: {position: {x, y}}});
      };
      const entries = uses.map(use => typeof use === 'number' ? {ms: use} : use);
      entries.filter(c => c.ms < 0).forEach(cast);
      emit(live, 'round-ended-freezetime', {actor: {id: rid}});
      entries.filter(c => c.ms >= 0).forEach(cast);
      emit(live + 40000, 'game-ended-round', {actor: {id}, target: {id: rid, state: {finished: true}}});
      base += 50000;
    }
    emit(base, 'series-ended-game', {target: {id, state: {finished: true}}});
    base += 1000;
  }
  emit(base, 'grid-ended-feed');
  return {events, links};
}

const find = (events, type) => events.flatMap(p => p.events).find(e => e.type === type);
const filter = {map: 'Test Map', team: 'A', player: 'A0', side: 'defense',
  ability: 'Trip Wire', zone: 'Z1', from: 0, to: 20};
const scan = ({events, links}) => convert(events, links);

test('a complete roster supplies zeros even for empty rounds and uncharged abilities', () => {
  const {data, audit} = scan(fixture([[0, 500], []]));
  assert.deepEqual(audit, {
    games: 1, rounds: 2, observations: 40, zero: 39, excluded: 0, uses: 2, located: 2,
    plotted: 2, missing: 0, unreliable: 0, supplementalOnly: 0, extraInRound: 0,
  });
  const result = scout(data, filter);
  assert.deepEqual([result.count, result.total, result.percent], [1, 2, 50]);
  const unused = scout(data, {...filter, ability: 'Pulse'});
  assert.deepEqual([unused.count, unused.total, unused.excluded], [0, 2, 0]);
  assert.throws(() => scan(fixture([[]])), /no verified casts/);
  assert.throws(() => convert([], []), /input limits/);
});

test('round rosters drive side changes and fresh game identities on a repeated map', () => {
  const {data, audit} = scan(fixture([[], [0]], {swapAt: 2, games: 2}));
  assert.equal(audit.games, 2);
  assert.equal(data.maps.length, 1);
  assert.equal(scout(data, filter).count, 0);
  const attack = scout(data, {...filter, side: 'attack'});
  assert.deepEqual(attack.rounds.map(r => [r.matchId, r.round, r.match]), [['G01', 2, true], ['G02', 2, true]]);
  assert.equal(scout(data, {...filter, player: 'B0', team: 'B'}).rounds[0].round, 2);
});

test('freeze time sets zero, the early interval excludes 20 s and zones fall back to later casts', () => {
  const {data} = scan(fixture([[-1, 0, 19999, {ms: 20000, x: 90}]]));
  assert.deepEqual(scout(data, filter).rounds[0].hits.map(c => c.t), [0, 19.999]);
  assert.deepEqual(data.rounds[0].casts.map(c => c.t), [-0.001, 0, 19.999, 20]);
  assert.deepEqual(data.maps[0].zones.map(z => z.x), [25]);
  const later = scan(fixture([[{ms: 20000, x: 90}]]));
  assert.equal(later.data.maps[0].zones[0].x, 90);
});

test('zones rank distinct player rounds above repeated uses by one player in a single round', () => {
  const {data} = scan(fixture([[0, 1, 2, 3], [{ms: 1, x: 90}], [{ms: 1, x: 90}]]));
  assert.deepEqual(data.maps[0].zones.map(z => z.x), [90, 25]);
  assert.equal(scout(data, filter).count, 2);
});

test('a missing link excludes the entire affected slot, leaving other slots and rounds intact', () => {
  const source = fixture([[0, 1, {ms: 2, ability: 'pulse'}], []]);
  source.links.splice(1, 1);
  const {data, audit} = scan(source);
  const r = scout(data, filter);
  assert.deepEqual([audit.missing, audit.excluded, audit.located, audit.plotted], [1, 1, 2, 1]);
  assert.deepEqual([r.total, r.excluded, r.count], [1, 1, 0]);
  assert.deepEqual(data.rounds.find(o => !o.valid).casts, []);
  assert.equal(scout(data, {...filter, ability: 'Pulse'}).count, 1);
});

test('a supplement-only record disqualifies a matching in-round zero, never invents a cast', () => {
  const source = fixture([[0], []]);
  const extra = {...source.links[0], in_grid: false, grid_event_id: null, ability: 'pulse'};
  source.links.push(extra, {...extra, occurred_at: source.events.at(-1).occurredAt});
  const {data, audit} = scan(source);
  assert.deepEqual([audit.supplementalOnly, audit.extraInRound, audit.excluded, audit.plotted], [2, 1, 1, 1]);
  const pulse = scout(data, {...filter, ability: 'Pulse'});
  assert.deepEqual(pulse.rounds.map(r => r.round), [2]);
  assert.equal(pulse.count, 0);
});

test('unreliable, missing or out-of-map positions invalidate observations, edges are valid', () => {
  const source = fixture([[{ms: 0, x: 0, y: 100}], [{ms: 0, x: -1}], [{ms: 0, y: 101}],
    [0], [0], [41000], [-5100]]);
  source.links[3].quality = 'bad';
  source.links[4].interpolated = null;
  const {data, audit} = scan(source);
  assert.deepEqual([audit.unreliable, audit.excluded, audit.zero, audit.plotted], [6, 6, 133, 1]);
  assert.deepEqual(scout(data, filter).rounds[0].casts, [{t: 0, x: 0, y: 100}]);
});

test('rejects gaps, replays, mixed series, broken boundaries and incomplete lineups', () => {
  for (const [corrupt, reason] of [
    [e => e.pop(), /incomplete feed/],
    [e => e.splice(2, 1), /gap or replay/],
    [e => e.splice(2, 0, e[2]), /gap or replay/],
    [e => { e[2].seriesId = 'foreign'; }, /gap or replay/],
    [e => { find(e, 'game-started-round').target.state.sequenceNumber++; }, /round identity/],
    [e => { find(e, 'game-started-round').target.state.teams[0].players.pop(); }, /team or side/],
    [e => { find(e, 'game-started-round').target.state.teams[1].side = 'defender'; }, /team or side/],
    [e => { find(e, 'round-ended-freezetime').actor.id = 'foreign'; }, /live boundary/],
    [e => { find(e, 'game-ended-round').target.state.finished = false; }, /incomplete round/],
    [e => { find(e, 'series-ended-game').target.state.finished = false; }, /incomplete game/],
  ]) {
    const source = fixture();
    corrupt(source.events);
    assert.throws(() => scan(source), reason);
  }
});

test('casts join by exact ID and identity, never by order or a nearby timestamp', () => {
  for (const field of ['game_id', 'player_id', 'ability', 'occurred_at', 'series_id', 'grid_event_id']) {
    const source = fixture();
    source.links[0][field] = field === 'occurred_at' ? source.events[0].occurredAt : 'foreign';
    assert.throws(() => scan(source), /conflicting event link|different series|orphan GRID event/);
  }
  const repeated = fixture([[1, 2]]);
  repeated.links.push({...repeated.links[0]});
  assert.throws(() => scan(repeated), /ambiguous cast location/);
  repeated.links.pop();
  find(repeated.events, 'player-used-ability').id = repeated.links[1].grid_event_id;
  assert.throws(() => scan(repeated), /duplicate event/);
  const unknown = fixture();
  find(unknown.events, 'player-used-ability').target.state.name = 'unknown';
  assert.throws(() => scan(unknown), /absent from starting roster/);
});

test('conversion is read-only and retryable after failure, with independent ID tracking per call', () => {
  const source = fixture([[1000, 999, 1000]]);
  source.links.reverse();
  const copy = structuredClone(source);
  assert.throws(() => convert(source.events, [...source.links, source.links[0]]), /ambiguous/);
  const first = scan(source);
  assert.deepEqual(source, copy);
  assert.deepEqual(scan(source), first);
  assert.deepEqual([first.audit.uses, first.audit.plotted], [3, 2]);
  assert.deepEqual(first.data.rounds[0].casts.map(c => c.t), [0.999, 1]);
});

test('readPilot reads synthetic archives without writes and checks each digest before parsing', async t => {
  await mkdir(new URL('../qa/', import.meta.url), {recursive:true});
  const dir = await mkdtemp(fileURLToPath(new URL('../qa/grid-test-', import.meta.url)));
  const created = [];
  t.after(async () => {
    for (const path of created) await unlink(path);
    await rmdir(dir);
  });
  async function save(name, bytes) {
    const path = join(dir, name);
    await writeFile(path, bytes, {flag: 'wx'});
    created.push(path);
  }
  const source = fixture(), files = [];
  for (const [local, rows] of [['events.jsonl.zst', source.events], ['abilities.jsonl.zst', source.links]]) {
    const bytes = zstdCompressSync(Buffer.from(rows.map(row => JSON.stringify(row)).join('\n')));
    await save(local, bytes);
    files.push({local, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex')});
  }
  await save('provenance.json', JSON.stringify({files}));
  const snapshot = () => Promise.all(created.map(path => readFile(path)));
  const before = await snapshot();
  assert.deepEqual(await readPilot(dir), scan(source));
  assert.deepEqual(await snapshot(), before);
  for (const path of created.slice(0, 2)) {
    const original = await readFile(path);
    await writeFile(path, Buffer.alloc(original.length));
    await assert.rejects(readPilot(dir), /checksum mismatch/);
    await writeFile(path, original);
  }
  assert.deepEqual(await readPilot(dir), scan(source));
});

test('rejects repeated feed markers and reused round identifiers',()=>{
  const input=fixture([[1000],[1000]]);
  const rows=input.events.flatMap(p=>p.events).filter(e=>e.type==='game-started-round');
  rows[1].target.state.id=rows[1].target.id=rows[0].target.id;
  assert.throws(()=>scan(input),/repeated round id/);
  for(const type of ['grid-started-feed','grid-ended-feed']){
    const replay=fixture();
    replay.events[2].events.push({type});
    assert.throws(()=>scan(replay),/repeated feed marker/);
  }
});
