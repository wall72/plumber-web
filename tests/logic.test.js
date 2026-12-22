const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

// Build a state by hand: normal 7x9, source at (4,3)=31 heading east.
function handState() {
    const state = L.newGame('normal', L.mulberry32(1));
    state.grid = new Array(63).fill(null);
    state.source = 31;
    state.sourceDir = 1;
    state.queue = ['straight-h', 'elbow-sw', 'straight-v', 'cross', 'elbow-ne'];
    state.score = 0;
    state.pipes = 0;
    state.phase = 'countdown';
    state.head = null;
    return state;
}
const pipe = (type, filled = false, passes = 0, firstEntryDir) =>
    ({ type, filled, passes, ...(filled ? { firstEntryDir } : {}) });

test('openings and exit directions for every piece', () => {
    assert.deepEqual(L.openingsOf('straight-v'), [0, 2]);
    assert.deepEqual(L.openingsOf('straight-h'), [1, 3]);
    assert.deepEqual(L.openingsOf('elbow-ne'), [0, 1]);
    assert.deepEqual(L.openingsOf('cross'), [0, 1, 2, 3]);
    assert.equal(L.exitDir('straight-h', 3), 1);
    assert.equal(L.exitDir('straight-h', 0), -1, 'no north opening');
    assert.equal(L.exitDir('elbow-es', 3), -1);
    assert.equal(L.exitDir('elbow-es', 1), 2);
    assert.equal(L.exitDir('elbow-es', 2), 1);
    assert.equal(L.exitDir('cross', 3), 1, 'cross goes straight');
    assert.equal(L.exitDir('cross', 0), 2);
    assert.equal(L.exitDir('nope', 0), -1);
});

test('new game: source off border, queue of known pieces', () => {
    for (let seed = 0; seed < 200; seed++) {
        for (const mode of ['normal', 'hard']) {
            const s = L.newGame(mode, L.mulberry32(seed));
            const spec = L.MODES[mode];
            const r = L.rowOf(spec.cols, s.source);
            const c = L.colOf(spec.cols, s.source);
            assert.ok(r > 0 && r < spec.rows - 1 && c > 0 && c < spec.cols - 1);
            assert.equal(s.queue.length, L.QUEUE_SIZE);
            assert.ok(s.queue.every(type => L.PIECES[type]));
            assert.equal(s.phase, 'countdown');
        }
    }
});

test('queue draw distribution roughly matches weights', () => {
    const rng2 = L.mulberry32(42);
    const counts2 = {};
    for (let i = 0; i < 20000; i++) {
        const type = L.drawPiece(rng2);
        counts2[type] = (counts2[type] || 0) + 1;
    }
    for (const [type, weight] of L.QUEUE_WEIGHTS) {
        const share = counts2[type] / 20000;
        assert.ok(Math.abs(share - weight / 100) < 0.02, `${type} share ${share}`);
    }
});

test('placement consumes queue head; overwrite costs 5, floor 0', () => {
    let s = handState();
    let r = L.placePiece(s, 32, L.mulberry32(5));
    assert.equal(r.event, 'placed');
    s = r.state;
    assert.equal(s.grid[32].type, 'straight-h');
    assert.equal(s.queue[0], 'elbow-sw');
    assert.equal(s.placed, 1);
    // Overwrite with score 0: penalty floors at 0.
    r = L.placePiece(s, 32, L.mulberry32(5));
    assert.equal(r.event, 'overwritten');
    assert.equal(r.state.score, 0);
    assert.equal(r.state.overwrites, 1);
    assert.equal(r.state.grid[32].type, 'elbow-sw');
    // Overwrite with score to lose.
    s = { ...r.state, score: 30 };
    r = L.placePiece(s, 32, L.mulberry32(5));
    assert.equal(r.state.score, 25);
    // Source and filled cells ignore taps.
    assert.equal(L.placePiece(s, 31).event, 'ignored');
    s.grid[33] = pipe('cross', true, 1, 3);
    assert.equal(L.placePiece(s, 33).event, 'ignored');
    assert.equal(L.placePiece(s, -1).event, 'ignored');
    assert.equal(L.placePiece({ ...s, phase: 'over' }, 40).event, 'ignored');
});

test('early start bonus is +2 per whole second left', () => {
    const s = handState();
    const r = L.startFlow(s, 7.9);
    assert.equal(r.event, 'started');
    assert.equal(r.bonus, 14);
    assert.equal(r.state.score, 14);
    assert.equal(r.state.phase, 'flowing');
    assert.deepEqual(r.state.head, { cell: 31, entryDir: -1 });
    assert.equal(L.startFlow(r.state, 5).event, 'ignored');
});

test('flow fills pipes for +10 and leaks on empty cell', () => {
    let s = handState();
    s.grid[32] = pipe('straight-h');
    s.grid[33] = pipe('elbow-sw'); // enters from west, exits south to 40
    s = L.startFlow(s, 0).state;
    let r = L.flowStep(s);
    assert.equal(r.event, 'filled');
    assert.equal(r.state.score, 10);
    assert.equal(r.state.pipes, 1);
    r = L.flowStep(r.state);
    assert.equal(r.event, 'filled');
    assert.equal(r.state.score, 20);
    r = L.flowStep(r.state); // 40 is empty
    assert.equal(r.event, 'leak');
    assert.equal(r.state.phase, 'over');
    assert.equal(r.state.leakCell, 40);
    assert.equal(r.state.leakDir, 2);
});

test('flow leaks on wrong opening and on board edge', () => {
    let s = handState();
    s.grid[32] = pipe('straight-v'); // no west opening
    s = L.startFlow(s, 0).state;
    let r = L.flowStep(s);
    assert.equal(r.event, 'leak');
    assert.equal(r.state.leakCell, 32);

    s = handState();
    s.source = 34; // (4,6) east edge column, heading east
    s = L.startFlow(s, 0).state;
    r = L.flowStep(s);
    assert.equal(r.event, 'leak');
    assert.equal(r.state.leakCell, -1, 'leaked off the edge');
});

test('cross second perpendicular pass scores +50; other re-entry leaks', () => {
    // Source 31 -> cross 32 (west to east) -> elbow-sw 33 (west to south)
    // -> elbow-wn 40 (north to west) -> elbow-ne 39 (east to north)
    // -> cross 32 again from the south: perpendicular bonus.
    let s = handState();
    s.grid[32] = pipe('cross');
    s.grid[33] = pipe('elbow-sw');
    s.grid[40] = pipe('elbow-wn');
    s.grid[39] = pipe('elbow-ne');
    s = L.startFlow(s, 0).state;
    const events = [];
    for (let i = 0; i < 5; i++) {
        const r = L.flowStep(s);
        events.push(r.event);
        s = r.state;
    }
    assert.deepEqual(events, ['filled', 'filled', 'filled', 'filled', 'cross']);
    assert.equal(s.score, 4 * 10 + 50);
    assert.equal(s.crossBonuses, 1);
    assert.equal(s.pipes, 4, 'second pass does not recount the pipe');
    // Next step exits north from the cross into empty 25 and leaks.
    const r = L.flowStep(s);
    assert.equal(r.event, 'leak');
    assert.equal(r.state.leakCell, 25);

    // Re-entering a filled non-cross pipe leaks.
    s = handState();
    s.grid[32] = pipe('elbow-sw'); // west to south
    s.grid[39] = pipe('elbow-ne'); // north to east
    s.grid[40] = pipe('elbow-wn'); // west to north, back into 33
    s.grid[33] = pipe('elbow-sw'); // north... entry from south? no south opening on elbow-sw? openings [2,3] yes south
    s = L.startFlow(s, 0).state;
    const evts = [];
    for (let i = 0; i < 5 && s.phase === 'flowing'; i++) {
        const step = L.flowStep(s);
        evts.push(step.event);
        s = step.state;
    }
    assert.equal(evts[evts.length - 1], 'leak', 'loop into filled pipe leaks');
});

test('leaderboard ranks by score desc, pipes desc, newest first, per mode', () => {
    const entry = (name, mode, score, pipes, timestamp) =>
        ({ name, mode, score, pipes, timestamp, date: new Date(timestamp).toISOString() });
    const entries = L.normalizeEntries([
        entry('a', 'normal', 100, 10, 1),
        entry('b', 'normal', 120, 9, 2),
        entry('c', 'normal', 120, 12, 3),
        entry('d', 'normal', 120, 12, 4),
        entry('h', 'hard', 50, 5, 5),
        entry('x', 'easy', 999, 9, 6),
        entry('y', 'normal', -1, 9, 7),
        null, 'junk'
    ]);
    assert.deepEqual(L.entriesForMode(entries, 'normal').map(e => e.name), ['d', 'c', 'b', 'a']);
    assert.deepEqual(L.entriesForMode(entries, 'hard').map(e => e.name), ['h']);
    const many = Array.from({ length: 30 }, (_, i) => entry(`p${i}`, 'normal', i, i, i + 1));
    const top = L.entriesForMode(many, 'normal');
    assert.equal(top.length, 20);
    assert.equal(top[0].name, 'p29');
});

test('saved game validation accepts real states, rejects tampering', () => {
    let s = L.newGame('normal', L.mulberry32(9));
    s = L.placePiece(s, s.source + 1, L.mulberry32(3)).state;
    const save = { ...s, countdownLeftSec: 10 };
    assert.ok(L.isValidSavedGame(save));
    const flowing = { ...L.startFlow(s, 0).state, countdownLeftSec: 0 };
    assert.ok(L.isValidSavedGame(flowing));
    assert.ok(!L.isValidSavedGame({ ...save, mode: 'easy' }));
    assert.ok(!L.isValidSavedGame({ ...save, queue: ['cross'] }));
    assert.ok(!L.isValidSavedGame({ ...save, pipes: 3 }));
    assert.ok(!L.isValidSavedGame({ ...save, score: -5 }));
    assert.ok(!L.isValidSavedGame({ ...save, countdownLeftSec: 999 }));
    const badGrid = save.grid.slice();
    badGrid[0] = { type: 'tee', filled: false, passes: 0 };
    assert.ok(!L.isValidSavedGame({ ...save, grid: badGrid }));
    assert.ok(!L.isValidSavedGame(null));
});

test('bot simulation: 1000 games per mode, meaningful spread', () => {
    const expected = {
        normal: { medianMin: 100, medianMax: 400 },
        hard: { medianMin: 40, medianMax: 300 }
    };
    for (const mode of ['normal', 'hard']) {
        const scores = [];
        const pipes = [];
        for (let i = 0; i < 1000; i++) {
            const s = L.simulateBot(mode, L.mulberry32(i * 7 + 1));
            assert.equal(s.phase, 'over');
            scores.push(s.score);
            pipes.push(s.pipes);
        }
        scores.sort((a, b) => a - b);
        pipes.sort((a, b) => a - b);
        const median = scores[500];
        assert.ok(median >= expected[mode].medianMin && median <= expected[mode].medianMax,
            `${mode} median score ${median}`);
        assert.ok(scores[750] > scores[250], `${mode} score spread`);
        assert.ok(pipes[500] >= 3, `${mode} median pipes ${pipes[500]}`);
        console.log(`${mode}: score min ${scores[0]} p25 ${scores[250]} median ${median} `
            + `p75 ${scores[750]} max ${scores[999]}; pipes median ${pipes[500]}`);
    }
});
