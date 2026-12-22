// Plumber logic: pure functions shared by the browser game and the node tests.
// Pipe Dream style: place the next queued pipe on the grid; after a countdown
// water flows from the source cell to cell. The game ends when the water leaks
// (empty cell, wrong opening, board edge, or an already-filled pipe).
// Directions: 0 = north, 1 = east, 2 = south, 3 = west. Cells are flat
// indices (row * cols + col). One move = placing one queued piece.
// Scoring: +10 per pipe the water fills, +50 bonus when water passes through
// a cross pipe a second time (perpendicular), -5 for overwriting a placed but
// not yet filled pipe, +2 per whole countdown second left when the player
// starts the flow early. Score never drops below 0.
(function (root, factory) {
    const api = factory();
    root.PlumberLogic = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
    const MODES = {
        normal: { cols: 7, rows: 9, countdownSec: 18, flowMs: 1300 },
        hard: { cols: 8, rows: 10, countdownSec: 12, flowMs: 900 }
    };
    // Openings per piece type, as direction lists.
    const PIECES = {
        'straight-v': [0, 2],
        'straight-h': [1, 3],
        'elbow-ne': [0, 1],
        'elbow-es': [1, 2],
        'elbow-sw': [2, 3],
        'elbow-wn': [3, 0],
        'cross': [0, 1, 2, 3]
    };
    // Queue draw weights (percent): straights 30, elbows 40, cross 10, and the
    // remaining 20 spread over elbows again so turns stay plentiful.
    const QUEUE_WEIGHTS = [
        ['straight-v', 15], ['straight-h', 15],
        ['elbow-ne', 15], ['elbow-es', 15], ['elbow-sw', 15], ['elbow-wn', 15],
        ['cross', 10]
    ];
    const QUEUE_SIZE = 5;
    const POINTS_PER_PIPE = 10;
    const CROSS_BONUS = 50;
    const OVERWRITE_PENALTY = 5;
    const EARLY_START_PER_SEC = 2;
    const DEFAULT_PLAYER_NAME = '익명';
    const NAME_MAX = 12;
    const LEADERBOARD_LIMIT = 20;
    const MAX_SCORE = 100000;
    const MAX_PIPES = 200;
    const DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]]; // [dRow, dCol] per direction
    const opposite = dir => (dir + 2) % 4;
    const rowOf = (cols, i) => Math.floor(i / cols);
    const colOf = (cols, i) => i % cols;

    function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
            a |= 0; a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function drawPiece(rng = Math.random) {
        const total = QUEUE_WEIGHTS.reduce((sum, [, w]) => sum + w, 0);
        let roll = rng() * total;
        for (const [type, weight] of QUEUE_WEIGHTS) {
            roll -= weight;
            if (roll < 0) return type;
        }
        return 'cross';
    }

    function openingsOf(type) {
        return PIECES[type] ? PIECES[type].slice() : [];
    }

    // Exit direction when water enters a piece from `entryDir` (the side the
    // water comes through), or -1 when the piece has no such opening.
    function exitDir(type, entryDir) {
        const openings = PIECES[type];
        if (!openings || !openings.includes(entryDir)) return -1;
        if (type === 'cross') return opposite(entryDir);
        return openings.find(dir => dir !== entryDir);
    }

    function neighbor(spec, cell, dir) {
        const r = rowOf(spec.cols, cell) + DIRS[dir][0];
        const c = colOf(spec.cols, cell) + DIRS[dir][1];
        return r >= 0 && r < spec.rows && c >= 0 && c < spec.cols ? r * spec.cols + c : -1;
    }

    // Source sits off the border so its exit always lands on the board.
    function newGame(mode, rng = Math.random) {
        const spec = MODES[mode];
        if (!spec) throw new Error(`unknown mode: ${mode}`);
        const source = (1 + Math.floor(rng() * (spec.rows - 2))) * spec.cols
            + 1 + Math.floor(rng() * (spec.cols - 2));
        const sourceDir = Math.floor(rng() * 4);
        const queue = Array.from({ length: QUEUE_SIZE }, () => drawPiece(rng));
        return {
            mode,
            grid: new Array(spec.cols * spec.rows).fill(null),
            source, sourceDir, queue,
            score: 0, pipes: 0, placed: 0, overwrites: 0, crossBonuses: 0,
            phase: 'countdown', // 'countdown' | 'flowing' | 'over'
            head: null, // { cell, entryDir } last filled cell; entryDir = side water entered through (-1 at source)
            leakCell: -1, leakDir: -1
        };
    }

    function cloneState(state) {
        return {
            ...state,
            grid: state.grid.map(cell => (cell ? { ...cell } : null)),
            queue: state.queue.slice(),
            head: state.head ? { ...state.head } : null
        };
    }

    // Place queue[0] on a cell. Empty cell: free. Placed but unfilled pipe:
    // overwrite at OVERWRITE_PENALTY. Source/filled cells and a finished game
    // ignore the tap. Returns { state, event } with event one of
    // 'placed' | 'overwritten' | 'ignored'.
    function placePiece(state, cell, rng = Math.random) {
        const spec = MODES[state.mode];
        if (state.phase === 'over'
            || !Number.isInteger(cell) || cell < 0 || cell >= spec.cols * spec.rows
            || cell === state.source
            || (state.grid[cell] && state.grid[cell].filled)) {
            return { state, event: 'ignored' };
        }
        const next = cloneState(state);
        const overwritten = Boolean(next.grid[cell]);
        next.grid[cell] = { type: next.queue[0], filled: false, passes: 0 };
        next.queue = [...next.queue.slice(1), drawPiece(rng)];
        next.placed += 1;
        if (overwritten) {
            next.overwrites += 1;
            next.score = Math.max(0, next.score - OVERWRITE_PENALTY);
        }
        return { state: next, event: overwritten ? 'overwritten' : 'placed' };
    }

    // Start the flow now; whole countdown seconds left become bonus points.
    function startFlow(state, countdownLeftSec = 0) {
        if (state.phase !== 'countdown') return { state, event: 'ignored' };
        const next = cloneState(state);
        next.phase = 'flowing';
        next.head = { cell: next.source, entryDir: -1 };
        const bonus = Math.max(0, Math.floor(countdownLeftSec)) * EARLY_START_PER_SEC;
        next.score += bonus;
        return { state: next, event: 'started', bonus };
    }

    // Advance the water one cell. Events: 'filled' (new pipe filled, +10),
    // 'cross' (second perpendicular pass through a cross, +50), 'leak' (game
    // over; leakCell/leakDir say where the water escaped, leakCell -1 = edge).
    function flowStep(state) {
        if (state.phase !== 'flowing' || !state.head) return { state, event: 'ignored' };
        const spec = MODES[state.mode];
        const next = cloneState(state);
        const { cell, entryDir } = next.head;
        const exit = cell === next.source
            ? next.sourceDir
            : exitDir(next.grid[cell].type, entryDir);
        const target = neighbor(spec, cell, exit);
        const leak = () => {
            next.phase = 'over';
            next.leakCell = target;
            next.leakDir = exit;
            return { state: next, event: 'leak' };
        };
        if (target === -1 || target === next.source) return leak();
        const pipe = next.grid[target];
        if (!pipe) return leak();
        const targetEntry = opposite(exit);
        if (exitDir(pipe.type, targetEntry) === -1) return leak();
        if (pipe.filled) {
            // Only a cross may be passed twice, and only perpendicular to the
            // first pass; anything else is blocked and leaks.
            const firstAxis = pipe.firstEntryDir % 2;
            if (pipe.type === 'cross' && pipe.passes === 1 && targetEntry % 2 !== firstAxis) {
                pipe.passes = 2;
                next.score += CROSS_BONUS;
                next.crossBonuses += 1;
                next.head = { cell: target, entryDir: targetEntry };
                return { state: next, event: 'cross' };
            }
            return leak();
        }
        pipe.filled = true;
        pipe.passes = 1;
        pipe.firstEntryDir = targetEntry;
        next.pipes += 1;
        next.score += POINTS_PER_PIPE;
        next.head = { cell: target, entryDir: targetEntry };
        return { state: next, event: 'filled' };
    }

    // Greedy bot for fairness simulation: plans a random-walk route from the
    // source, places queued pieces wherever they satisfy a route cell's needed
    // openings (earliest cell first), dumps the rest off-route. Places one
    // piece per placeIntervalSec; flow advances every flowMs. Returns the
    // finished state.
    function simulateBot(mode, rng = Math.random, placeIntervalSec = 0.75) {
        const spec = MODES[mode];
        let state = newGame(mode, rng);
        // Plan the route: cells in flow order with needed entry/exit dirs.
        const route = [];
        const onRoute = new Set([state.source]);
        // Extend the planned route from its current end (or the source),
        // preferring exits that keep onward options open, like a player
        // building ahead and re-planning as the water advances.
        const extendRoute = () => {
            let cell;
            let entry;
            if (route.length) {
                const last = route[route.length - 1];
                cell = neighbor(spec, last.cell, last.exit);
                entry = opposite(last.exit);
            } else {
                cell = neighbor(spec, state.source, state.sourceDir);
                entry = opposite(state.sourceDir);
            }
            while (cell !== -1 && !onRoute.has(cell)
                && !(state.grid[cell] && state.grid[cell].filled)) {
                const exits = [0, 1, 2, 3].filter(dir => dir !== entry
                    && neighbor(spec, cell, dir) !== -1
                    && !onRoute.has(neighbor(spec, cell, dir))
                    && !(state.grid[neighbor(spec, cell, dir)]
                        && state.grid[neighbor(spec, cell, dir)].filled));
                if (!exits.length) break;
                const room = dir => {
                    const next = neighbor(spec, cell, dir);
                    return [0, 1, 2, 3].filter(d => neighbor(spec, next, d) !== -1
                        && !onRoute.has(neighbor(spec, next, d))).length;
                };
                // Warnsdorff-style: head for the cell with the fewest onward
                // moves so the route snakes instead of trapping itself, with
                // a small straight bonus and randomness.
                const straight = opposite(entry);
                const scored = exits.map(dir => ({
                    dir, score: -room(dir) + (dir === straight ? 0.5 : 0) + rng() * 1.5
                })).sort((a, b) => b.score - a.score);
                const exit = scored[0].dir;
                route.push({ cell, entry, exit });
                onRoute.add(cell);
                entry = opposite(exit);
                cell = neighbor(spec, cell, exit);
            }
        };
        extendRoute();
        // A piece fits only if water entering by need.entry actually exits by
        // need.exit (a cross always goes straight, so it fits straight needs).
        const fits = (type, need) => exitDir(type, need.entry) === need.exit;
        const botPlace = () => {
            extendRoute();
            const type = state.queue[0];
            const need = route.find(n => !state.grid[n.cell] && fits(type, n));
            if (need) {
                state = placePiece(state, need.cell, rng).state;
                return;
            }
            // Dump off-route on an empty cell, else overwrite a dumped pipe.
            const dumps = [];
            const overwrites = [];
            for (let i = 0; i < state.grid.length; i++) {
                if (i === state.source || onRoute.has(i)) continue;
                if (!state.grid[i]) dumps.push(i);
                else if (!state.grid[i].filled) overwrites.push(i);
            }
            if (dumps.length) {
                state = placePiece(state, dumps[Math.floor(rng() * dumps.length)], rng).state;
            } else if (overwrites.length) {
                state = placePiece(state, overwrites[Math.floor(rng() * overwrites.length)], rng).state;
            }
        };
        let clock = 0;
        let nextPlace = 0;
        let nextFlow = spec.countdownSec;
        let guard = 0;
        while (state.phase !== 'over' && guard++ < 100000) {
            if (state.phase === 'countdown' && clock >= spec.countdownSec) {
                state = startFlow(state, 0).state;
            }
            if (clock >= nextPlace) {
                botPlace();
                nextPlace = clock + placeIntervalSec;
            }
            if (state.phase === 'flowing' && clock >= nextFlow) {
                state = flowStep(state).state;
                nextFlow = clock + spec.flowMs / 1000;
            }
            clock += 0.05;
        }
        return state;
    }

    function sanitizePlayerName(raw) {
        if (typeof raw !== 'string') return '';
        return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
    }
    function isValidEntry(entry) {
        return Boolean(entry) && typeof entry === 'object'
            && Object.prototype.hasOwnProperty.call(MODES, entry.mode)
            && Number.isInteger(entry.score) && entry.score >= 0 && entry.score <= MAX_SCORE
            && Number.isInteger(entry.pipes) && entry.pipes >= 0 && entry.pipes <= MAX_PIPES
            && Number.isFinite(entry.timestamp) && entry.timestamp > 0;
    }
    function compareEntries(a, b) {
        return (b.score - a.score) || (b.pipes - a.pipes) || (b.timestamp - a.timestamp);
    }
    function normalizeEntries(entries) {
        const clean = (Array.isArray(entries) ? entries : []).filter(isValidEntry)
            .map(entry => ({ name: sanitizePlayerName(entry.name) || DEFAULT_PLAYER_NAME,
                mode: entry.mode, score: entry.score, pipes: entry.pipes,
                date: typeof entry.date === 'string' ? entry.date : new Date(entry.timestamp).toISOString(),
                timestamp: entry.timestamp })).sort(compareEntries);
        const result = [];
        for (const mode of Object.keys(MODES)) {
            result.push(...clean.filter(entry => entry.mode === mode).slice(0, LEADERBOARD_LIMIT));
        }
        return result;
    }
    function entriesForMode(entries, mode) {
        return normalizeEntries(entries).filter(entry => entry.mode === mode);
    }
    function addLeaderboardEntry(entries, entry) {
        return normalizeEntries([...(Array.isArray(entries) ? entries : []), entry]);
    }

    // Saved game: the full state plus countdownLeftSec at save time. A flowing
    // game restores with its head and resumes stepping.
    function isValidSavedGame(save) {
        if (!save || typeof save !== 'object') return false;
        const spec = MODES[save.mode];
        if (!spec) return false;
        const size = spec.cols * spec.rows;
        if (!Array.isArray(save.grid) || save.grid.length !== size) return false;
        let filledCount = 0;
        for (const cell of save.grid) {
            if (cell === null) continue;
            if (!cell || typeof cell !== 'object' || !PIECES[cell.type]
                || typeof cell.filled !== 'boolean'
                || !Number.isInteger(cell.passes) || cell.passes < 0 || cell.passes > 2
                || (cell.filled !== (cell.passes >= 1))) return false;
            if (cell.filled) {
                filledCount += 1;
                if (!Number.isInteger(cell.firstEntryDir) || cell.firstEntryDir < 0 || cell.firstEntryDir > 3) return false;
            }
        }
        if (!Number.isInteger(save.source) || save.source < 0 || save.source >= size
            || save.grid[save.source] !== null
            || !Number.isInteger(save.sourceDir) || save.sourceDir < 0 || save.sourceDir > 3) return false;
        if (!Array.isArray(save.queue) || save.queue.length !== QUEUE_SIZE
            || !save.queue.every(type => PIECES[type])) return false;
        if (!['countdown', 'flowing', 'over'].includes(save.phase)) return false;
        if (save.phase === 'countdown' && save.head !== null) return false;
        if (save.phase !== 'countdown') {
            const head = save.head;
            if (!head || !Number.isInteger(head.cell) || head.cell < 0 || head.cell >= size
                || !Number.isInteger(head.entryDir) || head.entryDir < -1 || head.entryDir > 3) return false;
            if (head.cell === save.source && head.entryDir !== -1) return false;
            if (head.cell !== save.source
                && (!save.grid[head.cell] || !save.grid[head.cell].filled)) return false;
        }
        if (!Number.isInteger(save.score) || save.score < 0 || save.score > MAX_SCORE) return false;
        if (save.pipes !== filledCount) return false;
        if (!Number.isInteger(save.placed) || save.placed < 0 || save.placed > 100000) return false;
        if (!Number.isInteger(save.overwrites) || save.overwrites < 0 || save.overwrites > save.placed) return false;
        if (!Number.isInteger(save.crossBonuses) || save.crossBonuses < 0 || save.crossBonuses > size) return false;
        if (!Number.isInteger(save.leakCell) || save.leakCell < -1 || save.leakCell >= size) return false;
        if (!Number.isInteger(save.leakDir) || save.leakDir < -1 || save.leakDir > 3) return false;
        return Number.isFinite(save.countdownLeftSec)
            && save.countdownLeftSec >= 0 && save.countdownLeftSec <= spec.countdownSec;
    }
    function formatSeconds(totalSeconds) {
        const sec = Math.max(0, Math.floor(totalSeconds));
        return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    }
    return { MODES, PIECES, QUEUE_WEIGHTS, QUEUE_SIZE, POINTS_PER_PIPE, CROSS_BONUS,
        OVERWRITE_PENALTY, EARLY_START_PER_SEC, DEFAULT_PLAYER_NAME, NAME_MAX,
        LEADERBOARD_LIMIT, MAX_SCORE, MAX_PIPES, DIRS, opposite, rowOf, colOf,
        mulberry32, drawPiece, openingsOf, exitDir, neighbor, newGame, placePiece,
        startFlow, flowStep, simulateBot, sanitizePlayerName, isValidEntry,
        compareEntries, normalizeEntries, entriesForMode, addLeaderboardEntry,
        isValidSavedGame, formatSeconds };
});
